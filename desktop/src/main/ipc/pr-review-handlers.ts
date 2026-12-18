import { ipcMain, clipboard } from 'electron'
import { REVIEW_THREAD_ID, type Config, type PRThreadMutationResult } from '../../types'
import { readConfig, writeConfig } from '../config/config'
import { addConfigChangeListener } from '../config/remote-sync'
import { writeToTerminal, getTerminal } from '../pty/terminal-manager'
import type { PRReviewWatcher } from '../pr-review-watcher/watcher'
// The bounds live in `scheduling.ts`, which is deliberately Electron-free so every
// enforcement point can import them instead of restating the numbers.
import { MIN_POLL_INTERVAL_MS, MAX_POLL_INTERVAL_MS } from '../pr-review-watcher/scheduling'
import { parsePRUrl } from '../github'
import { mergePullRequest } from '../prMerge'
import { fetchPRCommentsGraphQL } from '../github-graphql'
import { replyToReviewThread, resolveReviewThread } from '../github-pr-mutations'

/** Whether a poll interval is one the watcher may actually be driven with. */
function isValidPollInterval(ms: unknown): ms is number {
  return typeof ms === 'number' && Number.isFinite(ms) && ms >= MIN_POLL_INTERVAL_MS && ms <= MAX_POLL_INTERVAL_MS
}

/**
 * Mirror a remotely-changed PR review setting onto the live watcher.
 *
 * The IPC handlers below are the LOCAL path only; a change made on the web app
 * arrives through Realtime and would otherwise sit in the config, correct but
 * inert, until the next launch.
 *
 * Each setting is applied only when it actually moved, so an echo of the app's
 * own write (every save upserts all the settings columns) does not restart the
 * poll timer. The interval is re-validated here rather than trusted: the bounds
 * live in this process, and the column's only database constraint is `> 0` — a
 * row carrying 1000 would otherwise poll GitHub every second.
 */
function applyRemotePRReviewSettings(watcher: PRReviewWatcher, prev: Config, next: Config): void {
  // Absent means ON, matching the watcher's own reading of the setting
  // (getStatus, and the launch check in main/index.ts).
  const wasEnabled = prev.prReviews?.enabled !== false
  const isEnabled = next.prReviews?.enabled !== false
  if (wasEnabled !== isEnabled) watcher.setEnabled(isEnabled)

  const interval = next.prReviews?.pollIntervalMs
  if (interval !== prev.prReviews?.pollIntervalMs && isValidPollInterval(interval)) {
    watcher.setInterval(interval)
  }
}

/** GitHub's own ceiling on a comment body, in characters. */
export const MAX_REPLY_LENGTH = 65536

/**
 * The renderer-supplied arguments of a thread write, checked here rather than
 * trusted. A refusal is a `PRStatusError` like GitHub's, not a throw, so the card
 * shows it in the same place as a refused write — and no request is ever made.
 */
function invalidThreadId(threadId: unknown): PRThreadMutationResult | null {
  if (typeof threadId === 'string' && REVIEW_THREAD_ID.test(threadId)) return null
  return { error: 'not-found', message: 'Invalid review thread id.' }
}

function invalidReplyBody(body: unknown): PRThreadMutationResult | null {
  if (typeof body !== 'string' || !body.trim()) {
    return { error: 'network', message: 'A reply cannot be empty.' }
  }
  if (body.length > MAX_REPLY_LENGTH) {
    return { error: 'network', message: `A reply cannot exceed ${MAX_REPLY_LENGTH} characters.` }
  }
  return null
}

export function setupPRReviewHandlers(watcher: PRReviewWatcher) {
  addConfigChangeListener(({ prev, next }) => {
    // No previous config means nothing is known to have changed — a diff against
    // "absent" would read every setting as new and restart the watcher for nothing.
    if (prev) applyRemotePRReviewSettings(watcher, prev, next)
  })

  ipcMain.handle('prWatcher:setEnabled', async (_event, enabled: boolean) => {
    const config = readConfig()
    config.prReviews = { ...(config.prReviews || {}), enabled }
    writeConfig(config)
    watcher.setEnabled(enabled)
    return config
  })

  ipcMain.handle('prWatcher:getStatus', async () => {
    return watcher.getStatus()
  })

  /**
   * Manual refresh from the PR card.
   *
   * Deliberately bypasses the `prReviews.enabled` guard inside the watcher: the
   * card stays visible when the watcher is switched off, so a refresh button
   * that silently did nothing would be a trap. Not throttled either: the 15 s
   * spacing is for window-focus ticks, and an explicit click is exactly the case
   * it must not swallow.
   */
  /**
   * Merges the PR the way its repository merges by default and deletes its remote branch, then
   * re-reads it so the review's last step (merged) shows. See `prMerge.ts`.
   */
  ipcMain.handle('prWatcher:merge', async (_event, prUrl?: unknown) => {
    if (typeof prUrl !== 'string' || parsePRUrl(prUrl) === null) {
      throw new Error(`Invalid pull request URL: ${String(prUrl)}`)
    }
    const result = await mergePullRequest(prUrl)
    if (result.ok) await watcher.refresh(prUrl).catch(() => undefined)
    return result
  })

  ipcMain.handle('prWatcher:refresh', async (_event, prUrl?: unknown) => {
    // Renderer-supplied, so it is validated here rather than trusted: `undefined`
    // legitimately means "refresh everything", but anything present must be a
    // real PR URL. Without this, a malformed value reaches the watcher, matches
    // no target, and comes back as a successful refresh that read nothing.
    if (prUrl === undefined || prUrl === null) return watcher.refresh()
    if (typeof prUrl !== 'string' || parsePRUrl(prUrl) === null) {
      throw new Error(`Invalid pull request URL: ${String(prUrl)}`)
    }
    return watcher.refresh(prUrl)
  })

  /**
   * The comment THREADS of one PR, read on demand when the card's fold is opened.
   *
   * Threads rather than a flat list of comments: the card shows one row per exchange,
   * and the grouping belongs on this side of the bridge so the renderer never has to
   * reconstruct it from `replyTo` ids.
   *
   * Outside the watcher entirely — no tick, no cache, nothing persisted. The watcher
   * exists to keep a snapshot fresh in the jsonb; this exists to answer one question
   * once, for one card, and the answer dies with it. Routed through this file only
   * because that is where the PR handlers live.
   *
   * Never throws on a GitHub failure: the named error goes back to the renderer,
   * which already has labels for every member of `PRWatchError`. Only a malformed
   * URL — a programming error on our side, not a state of the world — throws.
   */
  ipcMain.handle('prWatcher:comments', async (_event, prUrl: unknown) => {
    if (typeof prUrl !== 'string') {
      throw new Error(`prWatcher:comments requires a pull request URL, got ${typeof prUrl}`)
    }
    const parsed = parsePRUrl(prUrl)
    if (!parsed) throw new Error(`Invalid pull request URL: ${prUrl}`)
    return fetchPRCommentsGraphQL(parsed.owner, parsed.repo, parsed.number)
  })

  /**
   * Answer a review thread, from its card, without an agent. The body is sent as
   * typed (trimmed at its ends); GitHub renders it as markdown.
   *
   * Never throws: invalid input and a refused write both come back as a
   * `PRStatusError`, and the renderer leaves the thread as it was.
   */
  ipcMain.handle('prWatcher:replyThread', async (_event, threadId: unknown, body: unknown): Promise<PRThreadMutationResult> => {
    const refused = invalidThreadId(threadId) ?? invalidReplyBody(body)
    if (refused) return refused
    return replyToReviewThread(threadId as string, (body as string).trim())
  })

  /** Resolve a review thread from its card. Same contract as `prWatcher:replyThread`. */
  ipcMain.handle('prWatcher:resolveThread', async (_event, threadId: unknown): Promise<PRThreadMutationResult> => {
    const refused = invalidThreadId(threadId)
    if (refused) return refused
    return resolveReviewThread(threadId as string)
  })

  ipcMain.handle('prWatcher:setInterval', async (_event, ms: number) => {
    if (!isValidPollInterval(ms)) {
      throw new Error(`Invalid poll interval: ${ms} (must be ${MIN_POLL_INTERVAL_MS}..${MAX_POLL_INTERVAL_MS})`)
    }
    const config = readConfig()
    config.prReviews = { ...(config.prReviews || {}), pollIntervalMs: ms }
    writeConfig(config)
    watcher.setInterval(ms)
    return config
  })

  ipcMain.handle('prWatcher:setAutoLaunchSkills', async (_event, enabled: boolean) => {
    const config = readConfig()
    config.prReviews = { ...(config.prReviews || {}), autoLaunchSkills: enabled }
    writeConfig(config)
    return config
  })

  // Sends a slash command to an agent terminal. If autoLaunchSkills is disabled,
  // the command is copied to clipboard instead so the user can paste it manually.
  ipcMain.handle('prWatcher:sendCommand', async (_event, { terminalId, command }: { terminalId: string; command: string }) => {
    if (!command.trim()) {
      throw new Error('prWatcher:sendCommand requires a non-empty command')
    }
    if (!getTerminal(terminalId)) {
      throw new Error(`Terminal ${terminalId} not found`)
    }
    const autoLaunch = readConfig().prReviews?.autoLaunchSkills === true
    if (!autoLaunch) {
      clipboard.writeText(command)
      return { launched: false, copied: true }
    }
    writeToTerminal(terminalId, command + '\n')
    return { launched: true, copied: false }
  })
}
