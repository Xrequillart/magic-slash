import os from 'os'
import path from 'path'
import { ipcMain, BrowserWindow, dialog, nativeImage, powerMonitor } from 'electron'
// Aliased: `t` is already the local name for a terminal throughout this file.
import { t as translate } from '../i18n'
import {
  createTerminal,
  launchClaude,
  writeToTerminal,
  resizeTerminal,
  killTerminal,
  getTerminal,
  getTerminalCwd,
  getTerminalBuffer,
  getAllTerminals,
  cleanupAllTerminals,
  updateTerminalMetadataFromHook,
  updateTerminalRepositoriesFromHook,
  noteTerminalUserInput,
  settleInterruptedTurn,
  syncTerminalCwd,
  relaunchTerminalInResolvedCwd,
  listTerminalSessions,
  resumeTerminalSession,
  newTerminalSession,
  countContextSessions,
  writeContextDigest,
  setTerminalVisible,
  wakeTerminal,
  setSleepChangeListener,
  type TerminalMetadata,
} from '../pty/terminal-manager'
import { readEmojiCompletion } from '../claude-emoji-completion'
import { noteTerminalInput, isUserInput, releaseHeld, clearPendingQuestion } from '../questions/pending-questions'
import { agentNotification, subjectOf } from '../notifications/agent-message'
import { clearRemotePushCooldown, sendRemotePush } from '../remote/push'
import { resolveAgentCwd } from '../pty/agent-cwd'
import { isFolderTrusted } from '../pty/folder-trust'
import { resumableSession } from '../pty/resume-session'
import {
  saveAgent,
  archiveAgent,
  readAgents,
  updateAgentInfoSidebar,
  updateAgentDisplayMode,
  updateAgentSplitPane,
} from '../config/agents'
import { addHistoryEntry } from '../config/activity-history'
import { recordUsageSnapshot } from '../usage/usage-events'
import { readConfig } from '../config/config'
import { expandPath } from '../config/validation'
import { isValidAgentType, isValidLaunchMode, DEFAULT_AGENT_TYPE } from '../config/defaults'
import { checkRepoPath } from '../config/repo-validation'
import { ensureHydrated } from '../store/hydrate'
import { getChatSnapshot, hasUnansweredPrompt, dropUnansweredPrompt, watchTranscript } from '../chat/transcript-watcher'
import { numberedSnapshot } from '../chat/chat-push'
import { savePastedImage } from '../chat/attachments'
import { flushPlanSpec } from '../store/plan-sync'
import { clearTerminalOwners, forgetTerminalOwner, recordTerminalOwner } from '../remote/terminal-owners'
import type { HistoryAction, LaunchMetadata } from '../../types'
import { submitDelay } from '../../prompt-submit'

/**
 * Strict repo-path guard used on agent creation (⌘N). When the launch cwd maps
 * to a configured repository, that repository must be a valid git repo (folder
 * exists AND has .git). Throws a descriptive error otherwise so the renderer can
 * prompt the user to re-point the folder instead of creating a broken agent.
 */
/**
 * How long after Escape the transcript is read for what it did. Claude Code writes its
 * "[Request interrupted…]" line within milliseconds; this is room for a busy disk.
 */
const INTERRUPT_GRACE_MS = 500

/**
 * The files a thumbnail is asked for. Quick Look never refuses the others: it answers with a
 * generic icon, and takes a TypeScript `.ts` for a video.
 */
const HAS_PICTURE = /\.(png|jpe?g|gif|webp|heic|avif|bmp|tiff?|svg|pdf|mp4|mov|m4v)$/i

/** The submission in flight on each terminal, which the next one waits for. */
const submissions = new Map<string, Promise<void>>()

/**
 * Submit a prompt to an agent: `bytes`, then the Return that sends it once the TUI has taken
 * them in. THE ONE SEQUENCE for it — the desktop chat calls it over `terminal:submit`, a
 * paired iPhone's `prompt` through main/index.ts — so the two cannot drift apart in timing.
 * `bytes` are formatted by the caller (`promptBytes`, plus the chat's attachment paths), and
 * never formatted again here.
 *
 * Reported to the question store and marked as talked to, as a write from the terminal view
 * is (see `terminal:write` below): it is someone typing at the agent, wherever they sit.
 *
 * Resolves with whether the text reached a pty: false is a dead session, and no Return is
 * written then. Submissions to one terminal run in turn, each text with its own Return.
 *
 * `stillWanted`, when given, is asked again as the submission starts, after any wait in line:
 * a paired phone revoked while its prompt queued gets nothing typed (false, nothing written).
 */
export function submitToTerminal(id: string, bytes: string, stillWanted?: () => boolean): Promise<boolean> {
  // One submission at a time per terminal: a second text typed during the first one's delay
  // would land before its Return, and Claude would read the two as one prompt.
  const previous = submissions.get(id)
  const start = () => (stillWanted && !stillWanted() ? Promise.resolve(false) : submitNow(id, bytes))
  const run = previous ? previous.then(start) : start()
  const settled = run.then(() => undefined, () => undefined)
  submissions.set(id, settled)
  void settled.then(() => {
    if (submissions.get(id) === settled) submissions.delete(id)
  })
  return run
}

async function submitNow(id: string, bytes: string): Promise<boolean> {
  noteTerminalInput(id, bytes)
  if (isUserInput(bytes)) noteTerminalUserInput(id)
  if (!writeToTerminal(id, bytes)) return false
  await new Promise((resolve) => setTimeout(resolve, submitDelay(bytes)))
  noteTerminalInput(id, '\r')
  noteTerminalUserInput(id)
  return writeToTerminal(id, '\r')
}

/**
 * Escape, and what it did. Answers null when no pty took the Escape, so nothing was stopped;
 * otherwise the prompt it took back, if any.
 *
 * Escape after Claude has started answering writes an "[Request interrupted…]" line,
 * which the transcript watcher turns into a settled turn (see settleInterruptedTurn).
 * Escape BEFORE anything came back leaves no line at all: Claude Code takes the prompt
 * back into its input box, as if it had never been sent, and fires no hook either. So
 * a transcript still ending on that prompt, once Escape has had time to land, is the
 * sign: the turn is settled here, the prompt leaves the chat, and the input box it
 * went back to is emptied (Ctrl+C, which clears it whole, however many lines it has)
 * so that it is the chat's composer that holds it, not text the next send would be
 * typed after.
 *
 * The chat's Stop button (`terminal:interrupt`) and a paired iPhone's `stop` share it.
 */
export async function interruptTerminal(id: string): Promise<{ draft: string | null } | null> {
  if (!writeToTerminal(id, '\x1b')) return null
  await new Promise((resolve) => setTimeout(resolve, INTERRUPT_GRACE_MS))
  if (!hasUnansweredPrompt(id) || !settleInterruptedTurn(id, Date.now())) return { draft: null }
  clearPendingQuestion(id)
  writeToTerminal(id, '\x03')
  return { draft: dropUnansweredPrompt(id) }
}

function assertLaunchTargetValid(cwd: unknown): void {
  if (typeof cwd !== 'string' || cwd.length === 0) return
  const expanded = expandPath(cwd)
  const config = readConfig()
  const match = Object.entries(config.repositories ?? {}).find(
    ([, repo]) => expandPath(repo.path) === expanded,
  )
  if (!match) return
  const [name, repo] = match
  const { valid, reason } = checkRepoPath(repo.path)
  if (!valid) {
    const detail = reason === 'missing' ? 'the folder no longer exists' : 'it is not a git repository'
    throw new Error(`Repository "${name}" is invalid: ${detail}. Re-point the folder in Settings before launching an agent.`)
  }
}

/**
 * The identity a renderer may set on an agent at creation, taken apart and checked
 * one field at a time.
 *
 * NOT `metadata as TerminalMetadata`. This crosses the IPC boundary and lands in the
 * record the whole product reads afterwards, so a spread would let a caller preset a
 * status it never earned, a branch it is not on, or a spec path pointing anywhere on
 * disk. Two fields are allowed through, both plain strings — see `LaunchMetadata`.
 *
 * Control characters are stripped rather than the whole value rejected: a ticket id
 * carrying a newline is meaningless as an identifier, but it arrives from tracker
 * data, and losing the launch over it would be worse than losing the character. The
 * cap is the same reasoning — a title is a row in a sidebar.
 */
const LAUNCH_FIELD_MAX = 200

function launchMetadataFrom(value: unknown): LaunchMetadata {
  if (typeof value !== 'object' || value === null) return {}
  const raw = value as Record<string, unknown>
  const clean = (field: unknown): string | undefined => {
    if (typeof field !== 'string') return undefined
    const text = field.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, LAUNCH_FIELD_MAX)
    return text.length > 0 ? text : undefined
  }
  const title = clean(raw.title)
  const ticketId = clean(raw.ticketId)
  return {
    ...(title ? { title } : {}),
    ...(ticketId ? { ticketId } : {}),
  }
}

let getMainWindow: () => BrowserWindow | null
let showNotification: (title: string, body: string) => void
let onAgentChange: (() => void) | null = null
/**
 * Every runtime state change of an agent, whatever caused it: a hook, but also the PTY
 * exiting or failing, which no hook reports. The remote relay (#352) owes the phones such a
 * change within 2 s, and the tray's 3 s poll is too slow to be what tells it.
 */
let onAgentStateChange: (() => void) | null = null

// Track last notification time per terminal to avoid spam
const lastNotificationTime = new Map<string, number>()
// Track previous metadata status per terminal for history entries. SEEDED from the
// persisted agents.status in restoreAgents — see seedStatusBaseline.
const previousStatus = new Map<string, string>()

/**
 * The activity event each workflow status produces, or null for statuses that record
 * nothing.
 *
 * EXHAUSTIVE BY TYPE, and that is the point. Keying on
 * `NonNullable<TerminalMetadata['status']>` makes tsc reject a new status that has no
 * entry here. `CI green` had none for months — magic-pr sent it, it was stored as an
 * off-enum value in agents.status, and it produced no event, so a fact the product
 * knew was never recorded. The map cannot fall out of step with the union again; a
 * test covers the other direction, that no SKILL.md sends a status outside it.
 *
 * `in review` and `Review addressed` stay separate actions: they are opposite
 * meanings — a reviewer picking the PR up versus the author re-pushing fixes — and
 * the flow metrics need them apart to measure time-to-first-review honestly.
 */
export const STATUS_TO_ACTION: Record<NonNullable<TerminalMetadata['status']>, HistoryAction | null> = {
  '': null, // cleared status: an absence, not an event
  // The pair, not just the end: `planned` alone says a spec exists, the two together
  // say how long the idea took to become one.
  //
  // SPEC_PANEL_MODE in renderer/components/agent-info-sidebar/utils.ts keys off the
  // same two names to place the live spec panel; it is exhaustive by type too, so a
  // rename fails to compile there rather than silently hiding the panel.
  'planning': 'planning',
  'planned': 'planned',
  'in progress': 'started',
  'committed': 'committed',
  'ready for PR': 'ready_for_pr',
  'PR created': 'pr_created',
  'CI green': 'ci_green',
  'in review': 'review',
  'changes requested': 'review_changes_requested',
  'Review addressed': 'review_addressed',
  'PR merged': 'merged',
  // What magic-done sends now. Same event as `PR merged`, which older sessions still
  // carry: one merge, whichever status recorded it.
  'done': 'merged',
  // A reviewer's pair. Not `review`: see HistoryAction.
  'reviewing': 'reviewing',
  'reviewed': 'reviewed',
}

/**
 * Prime the status baseline from what the database already holds.
 *
 * Without this the map starts empty on every launch, so the first status a restored
 * agent reported was compared against "" and logged again — a duplicate `committed`
 * every time the app restarted mid-task. The persisted status is exactly the last
 * value that WAS logged, so seeding from it makes the dedupe survive a restart.
 */
function seedStatusBaseline(agents: { id: string; metadata?: TerminalMetadata; name?: string }[]): void {
  for (const agent of agents) {
    previousStatus.set(agent.id, agent.metadata?.status || '')
    previousTitle.set(agent.id, agent.metadata?.title || agent.name || '')
  }
}

// Track the previous title per terminal, for the rename event. Seeded from the
// persisted metadata for the same reason as previousStatus: a cold map would report
// every restored agent as renamed on the first metadata push after a launch.
const previousTitle = new Map<string, string>()
// Terminals whose end-of-session usage snapshot has already been flushed, so the
// kill path and the natural-exit path never write two rows for one session.
const usageFlushed = new Set<string>()
const NOTIFICATION_COOLDOWN = 30000 // 30 seconds between notifications per terminal

/**
 * Flush ONE aggregated usage snapshot for a terminal at session end. Reads the
 * in-memory usage gauge (populated by the statusLine hook) and appends a single
 * usage_events row via recordUsageSnapshot (itself a GDPR-gated, fire-and-forget
 * no-op when the opt-in is off). Deduped per terminal id so it can be called from
 * both the explicit-kill path and the natural-exit path without double-writing.
 *
 * MUST be called BEFORE archiveAgent(id) so the store's agentIdMap can still map
 * the app id → agents.id uuid (mirrors how addHistoryEntry resolves the agent).
 * tokens is intentionally not derived from contextTokens (a point-in-time context
 * gauge, not cumulative session tokens) — see recordUsageSnapshot/appendUsage.
 */
function flushUsageSnapshot(id: string): void {
  if (usageFlushed.has(id)) return
  const terminal = getTerminal(id)
  const usage = terminal?.metadata?.usage
  if (!usage) return
  usageFlushed.add(id)
  // Materialise the model-id set as an array HERE: on a failed write the payload
  // goes to the on-disk outbox as JSON, and JSON.stringify(new Set()) is `{}` —
  // an offline session would replay an empty object into a text[] column. Null
  // rather than [] when nothing was seen, to match array_length(model_ids, 1),
  // which is NULL for an empty array anyway.
  const modelIds = terminal?.modelIds?.size ? Array.from(terminal.modelIds) : undefined
  void recordUsageSnapshot({
    agentId: id,
    model: usage.model,
    modelId: usage.modelId,
    contextWindowSize: usage.contextWindowSize,
    modelIds,
    costUsd: usage.costUsd,
    linesAdded: usage.linesAdded,
    linesRemoved: usage.linesRemoved,
    durationMs: usage.durationMs,
    occurredAt: Date.now(),
  })
}

/**
 * Upload the agent's `/magic:plan` spec one last time, if it has one.
 *
 * Next to flushUsageSnapshot at BOTH session-end sites, and for two reasons that
 * each cover a different half of the problem. `archiveAgent` releases
 * `app_agent_id`, so once it has run the app id no longer resolves to the agent
 * row — the same ordering the usage flush needs. And the natural-exit path never
 * reaches `archiveAgent` at all, so an agent that ended on its own would otherwise
 * never upload the last state of its spec.
 *
 * Not guarded like the usage snapshot: this is an upsert of a document, so sending
 * it twice writes the same row twice rather than double-counting anything.
 */
function flushPlanSpecSnapshot(id: string): void {
  const specPath = getTerminal(id)?.metadata?.specPath
  if (!specPath) return
  flushPlanSpec(id, specPath)
}

/** How recently the keyboard or the mouse must have moved for the person to count as at the Mac. */
const AT_DESKTOP_IDLE_S = 60

/**
 * The person is at this Mac, Magic Slash in front: the window has the focus and the Mac was
 * used within the last minute. They see the agent change there, so the phones stay quiet. A
 * window left focused on a Mac nobody sits at (idle, or locked) does not count: the phone is
 * then how they hear of it.
 */
function personAtDesktop(): boolean {
  if (!getMainWindow()?.isFocused()) return false
  return powerMonitor.getSystemIdleState(AT_DESKTOP_IDLE_S) === 'active'
}

// Helper to show notification with cooldown, focus check and per-kind opt-out
function maybeShowNotification(
  id: string,
  title: string,
  body: string,
  kind: 'agentWaiting' | 'agentCompleted',
) {
  // Read per notification rather than captured: Settings → Notifications takes
  // effect on the next agent state change, with no restart and no re-wiring.
  // Absent means never chosen, which is ON — only an explicit false silences it.
  if (readConfig().notifications?.[kind] === false) {
    return
  }

  const mainWindow = getMainWindow()

  // Don't notify if window is focused
  if (mainWindow && mainWindow.isFocused()) {
    return
  }

  // Check cooldown
  const now = Date.now()
  const lastTime = lastNotificationTime.get(id) || 0
  if (now - lastTime < NOTIFICATION_COOLDOWN) {
    return
  }

  // Show notification and update last time
  lastNotificationTime.set(id, now)
  showNotification(title, body)
}

/**
 * Creates the base IPC-forwarding callbacks for a terminal.
 */
export function createBaseCallbacks(id: string, windowGetter: () => BrowserWindow | null) {
  return {
    onData: (data: string) => {
      const win = windowGetter()
      if (win) win.webContents.send('terminal:data', { id, data })
    },
    onStateChange: (state: string, previousState: string) => {
      const win = windowGetter()
      if (win) win.webContents.send('terminal:state', { id, state, previousState })
    },
    onExit: (exitCode: number) => {
      const win = windowGetter()
      if (win) win.webContents.send('terminal:exit', { id, exitCode })
    },
    onBranchChange: (branchName: string | null) => {
      const win = windowGetter()
      if (win) win.webContents.send('terminal:branch', { id, branchName })
    },
    onMetadataChange: (metadata: TerminalMetadata) => {
      const win = windowGetter()
      if (win) win.webContents.send('terminal:metadata', { id, metadata })
    },
    onRepositoriesChange: (repositories: string[]) => {
      const win = windowGetter()
      if (win) win.webContents.send('terminal:repositories', { id, repositories })
    },
  }
}

function createTerminalCallbacks(id: string, name: string) {
  const base = createBaseCallbacks(id, getMainWindow)
  return {
    onData: base.onData,
    onStateChange: (state: string, previousState: string) => {
      base.onStateChange(state, previousState)
      onAgentStateChange?.()

      const t = getTerminal(id)
      const displayName = t?.metadata?.title || name

      // Answered: the next question is a new one, and must ring the phone even within 30 s.
      if (previousState === 'waiting' && state !== 'waiting') clearRemotePushCooldown(id, 'waiting')

      if (state === 'waiting' && previousState !== 'waiting') {
        const waiting = agentNotification(translate, 'waiting', subjectOf(t, name))
        maybeShowNotification(id, waiting.title, waiting.body, 'agentWaiting')
        // The paired phones, whatever the desktop's own settings, unless the person is at
        // this Mac with the app in front: they are watching it happen (push.ts).
        if (!personAtDesktop()) void sendRemotePush(id, 'waiting')
        addHistoryEntry({
          agentId: id,
          agentName: displayName,
          action: 'waiting',
          ticketId: t?.metadata?.ticketId,
          description: t?.metadata?.description,
          repositories: t?.repositories || [],
        })
      }

      // An agent that died is a fact the activity feed never carried: the terminal
      // painted a red banner and the row went quiet, which reads exactly like an
      // agent nobody touched again. Both error paths in terminal-manager (a failed
      // spawn and exhausted restarts) funnel through this transition, so recording
      // it here covers them without duplicating the call at each site.
      if (state === 'error' && previousState !== 'error') {
        addHistoryEntry({
          agentId: id,
          agentName: displayName,
          action: 'agent_errored',
          ticketId: t?.metadata?.ticketId,
          description: t?.metadata?.description,
          repositories: t?.repositories || [],
        })
      }

      if (state === 'completed' && previousState !== 'completed') {
        const finished = agentNotification(translate, 'completed', subjectOf(t, name))
        maybeShowNotification(id, finished.title, finished.body, 'agentCompleted')
        if (!personAtDesktop()) void sendRemotePush(id, 'completed')
        addHistoryEntry({
          agentId: id,
          agentName: displayName,
          action: 'completed',
          ticketId: t?.metadata?.ticketId,
          description: t?.metadata?.description,
          repositories: t?.repositories || [],
        })
      }
    },
    onExit: (exitCode: number) => {
      // Best-effort flush for a session that ends WITHOUT an explicit kill (e.g.
      // Claude Code exited on its own and exhausted its auto-restarts). This
      // callback is not invoked during auto-restart (terminal-manager only calls
      // it once restarts are given up), and killTerminal disposes this listener
      // before pty.kill so an intentional kill never double-fires here; the
      // usageFlushed guard defends against any overlap regardless.
      flushUsageSnapshot(id)
      flushPlanSpecSnapshot(id)
      base.onExit(exitCode)
      previousStatus.delete(id)
      previousTitle.delete(id)
    },
    onBranchChange: base.onBranchChange,
    onMetadataChange: (metadata: TerminalMetadata) => {
      base.onMetadataChange(metadata)

      // A rename is how an agent stops being "Agent 3" and becomes the ticket it is
      // working on, which is the moment its whole history becomes attributable to a
      // piece of work. Guarded on a non-empty previous title so the first naming of a
      // brand-new agent reads as its creation, not as a rename.
      const newTitle = metadata.title
      if (newTitle !== undefined) {
        const oldTitle = previousTitle.get(id) ?? ''
        if (oldTitle && newTitle && newTitle !== oldTitle) {
          const t = getTerminal(id)
          addHistoryEntry({
            agentId: id,
            agentName: newTitle,
            action: 'agent_renamed',
            ticketId: t?.metadata?.ticketId,
            description: t?.metadata?.description,
            repositories: t?.repositories || [],
          })
        }
        previousTitle.set(id, newTitle)
      }

      // Track status changes and create history entries
      const newStatus = metadata.status || ''
      const oldStatus = previousStatus.get(id) || ''
      if (newStatus && newStatus !== oldStatus) {
        const action = STATUS_TO_ACTION[newStatus as NonNullable<TerminalMetadata['status']>]
        if (action) {
          const t = getTerminal(id)
          addHistoryEntry({
            agentId: id,
            agentName: t?.metadata?.title || t?.name || name,
            action,
            ticketId: t?.metadata?.ticketId,
            description: t?.metadata?.description,
            repositories: t?.repositories || [],
          })
        }
        previousStatus.set(id, newStatus)
      }
    },
    onRepositoriesChange: base.onRepositoriesChange,
  }
}

export function restoreAgents() {
  try {
    // Filter out sidebar agents (VS Code extension) and any legacy enabled
    // scheduled-only records. The cleanup migration normally drops the latter,
    // but it logs-and-continues if agents.json is unwritable (read-only fs,
    // full disk, permissions) — so guard here too, mirroring the pre-removal
    // restore behavior, to never launch such a record as an interactive terminal.
    const agents = readAgents().filter(a => {
      if (a.id.startsWith('sidebar-')) return false
      const legacySchedule = (a as { schedule?: { enabled?: boolean } }).schedule
      return !legacySchedule?.enabled
    })

    // Before the early returns below: the baseline must be primed even when nothing
    // is relaunched, because a status can still arrive for an agent from a Claude
    // Code the app did not spawn.
    seedStatusBaseline(agents as { id: string; metadata?: TerminalMetadata }[])

    // Only restore if there are no running terminals yet
    const existingTerminals = getAllTerminals()
    if (existingTerminals.length > 0) {
      // Already have running terminals, no need to restore
      return
    }

    // No agents to restore
    if (agents.length === 0) {
      return
    }

    for (const agent of agents) {
      // The conversation the app was quit on, when this machine still has it, in the
      // directory it runs in: the agent's own, or the one the session started in when the
      // agent moved to a worktree in the middle of it (see `transcriptCwd`).
      const agentCwd = resolveAgentCwd(agent.repositories, os.homedir())
      const resume = resumableSession(agent.metadata?.claudeTranscriptPath, agentCwd)
      const cwd = resume?.cwd ?? agentCwd
      const resumeId = resume?.id

      const callbacks = createTerminalCallbacks(agent.id, agent.name)
      const terminal = launchClaude(
        agent.id,
        agent.name,
        cwd,
        callbacks.onData,
        callbacks.onStateChange,
        callbacks.onExit,
        callbacks.onBranchChange,
        callbacks.onMetadataChange,
        agent.metadata as TerminalMetadata | undefined,
        callbacks.onRepositoriesChange,
        agent.repositories,
        undefined,
        undefined,
        undefined,
        resumeId ?? undefined
      )
      // Restored under the account that just signed in: only its phones may see it (#352).
      recordTerminalOwner(agent.id)
      // The chat reads that conversation NOW, from the file the agent recorded, rather
      // than when the resumed Claude Code's statusLine first names it, seconds later:
      // until then the chat stood empty, then filled at once. `--resume` goes on writing
      // to the same file, so the statusLine's report is a no-op when it comes.
      if (resumeId && agent.metadata?.claudeTranscriptPath) watchTranscript(agent.id, agent.metadata.claudeTranscriptPath)

      // Save the TERMINAL's metadata, not the agent's. launchClaude folds the
      // branch it just detected into the metadata it returns (initialMetadataFor),
      // and writing `agent.metadata` back here would persist the stale copy the
      // agent was loaded with — undoing the detection on every restore. This is
      // also what backfills the branch of agents created before it was captured at
      // all: they pick it up the next time the app restores them.
      saveAgent(agent.id, agent.name, agent.repositories, terminal.metadata, agent.tsCreate)
    }
  } catch (error) {
    console.error('Error restoring agents:', error)
  }
}

/**
 * Kill every running agent PTY, keeping the agent records themselves untouched.
 * Called on sign-out: a session belongs to the account that started it, so it
 * must not outlive that account's session and leak into the next one (the
 * renderer rebuilds its list from getAllTerminals() whenever the app remounts).
 *
 * The agents stay in the store — scoped to their owner — so the next sign-in
 * relaunches that user's own agents through restoreAgents(), which deliberately
 * no-ops while any terminal is still alive and needs this clean slate to run.
 */
export function teardownAgentSessions(): void {
  cleanupAllTerminals()
  clearTerminalOwners()
}

export function setupTerminalHandlers(
  mainWindowGetter: () => BrowserWindow | null,
  notificationCallback: (title: string, body: string) => void,
  agentChangeCallback?: () => void,
  agentStateCallback?: () => void,
) {
  getMainWindow = mainWindowGetter
  // The sidebar's `zZ`: an agent's Claude Code put to sleep, or woken.
  setSleepChangeListener((id, asleep) => {
    const win = getMainWindow?.()
    if (win && !win.isDestroyed()) win.webContents.send('terminal:asleep', { id, asleep })
  })
  showNotification = notificationCallback
  onAgentChange = agentChangeCallback || null
  onAgentStateChange = agentStateCallback || null

  // Create a new terminal
  ipcMain.handle('terminal:create', async (_event, { id, name, cwd }) => {
    if (typeof id !== 'string' || typeof name !== 'string') {
      throw new Error('terminal:create requires id (string) and name (string)')
    }
    const callbacks = createTerminalCallbacks(id, name)
    const terminal = createTerminal(
      id,
      name,
      cwd,
      callbacks.onData,
      callbacks.onStateChange,
      callbacks.onExit,
      callbacks.onBranchChange,
      callbacks.onMetadataChange
    )
    // The account it was opened under: the relay sends it to that account's phones only.
    recordTerminalOwner(terminal.id)

    return {
      id: terminal.id,
      name: terminal.name,
      state: terminal.state,
      repositories: terminal.repositories,
      branchName: terminal.branchName
    }
  })

  // Launch Claude in a new terminal
  ipcMain.handle('terminal:launchClaude', async (_event, { id, name, cwd, initialPrompt, promptMode, agentType, metadata, launchMode }) => {
    if (typeof id !== 'string' || typeof name !== 'string') {
      throw new Error('terminal:launchClaude requires id (string) and name (string)')
    }
    // The DB is the source of truth; make sure agents/config are loaded before we
    // save a new agent (so we never clobber the hydrated cache).
    await ensureHydrated()
    // Strict repo-path validation on ⌘N.
    assertLaunchTargetValid(cwd)
    const callbacks = createTerminalCallbacks(id, name)
    const terminal = launchClaude(
      id,
      name,
      cwd,
      callbacks.onData,
      callbacks.onStateChange,
      callbacks.onExit,
      callbacks.onBranchChange,
      callbacks.onMetadataChange,
      // The agent's kind, decided before it exists rather than inferred later. The
      // caller may name one; otherwise the user's configured default applies, and
      // `coder` backs that up. Written at creation, so an agent has a kind from its
      // very first render — the gap that made status-based inference unworkable.
      //
      // Alongside it, whatever identity the caller already knew: the Tasks page's
      // "Discuss" button opens an agent about a ticket it can name, so the agent is
      // attached to that ticket and titled after it from its first render rather than
      // being a nameless "Claude 3" somebody has to fill in by hand. Everything else
      // in the record stays at its default — including the status, which is empty
      // because nothing has happened yet.
      {
        type: isValidAgentType(agentType) ? agentType : (readConfig().defaultAgentType ?? DEFAULT_AGENT_TYPE),
        ...launchMetadataFrom(metadata),
      },
      callbacks.onRepositoriesChange,
      undefined,
      typeof initialPrompt === 'string' ? initialPrompt : undefined,
      // A caller's own launch mode (Quick Launch's, when one is set there), validated
      // like everything crossing IPC. Absent, the configured one applies at spawn.
      isValidLaunchMode(launchMode) ? launchMode : undefined,
      // Validated rather than forwarded: this crosses the IPC boundary, and `run` is
      // the mode that must survive any junk arriving here — it is what every caller
      // but the Tasks page's "Discuss" button wants.
      promptMode === 'draft' ? 'draft' : 'run'
    )

    // The account it was launched under: the relay sends it to that account's phones only.
    recordTerminalOwner(terminal.id)

    // Save agent to disk immediately
    const tsCreate = Date.now()
    saveAgent(terminal.id, terminal.name, terminal.repositories, terminal.metadata, tsCreate)

    addHistoryEntry({
      agentId: terminal.id,
      agentName: terminal.metadata?.title || terminal.name,
      action: 'agent_created',
      ticketId: terminal.metadata?.ticketId,
      description: terminal.metadata?.description,
      repositories: terminal.repositories,
    })

    return {
      id: terminal.id,
      name: terminal.name,
      state: terminal.state,
      repositories: terminal.repositories,
      branchName: terminal.branchName,
      metadata: terminal.metadata,
      tsCreate
    }
  })

  // Write to terminal
  // Returns whether the bytes reached a pty, which the app's own writes need and the
  // terminal view ignores. A write the RENDERER cannot verify is a write it has to
  // assume succeeded, and one caller cannot afford that: `ReviewCommentsButton` clears
  // the reader's comments once they have been handed over. The store is no help there —
  // `terminal:exited` sets `state` to `completed`/`error` rather than removing the entry,
  // and those are the very two values Claude Code's hooks use for an agent that merely
  // finished its turn with its pty alive and at a prompt. So a dead session and an idle
  // one are indistinguishable from the renderer, and only `writeToTerminal`'s own answer
  // separates them.
  ipcMain.handle('terminal:write', async (_event, { id, data }) => {
    if (typeof id !== 'string' || typeof data !== 'string') return false
    // Someone may be answering this agent's question right here, in the terminal —
    // which changes what the menu bar panel is still allowed to do with it (AC4).
    // What exactly, and why it is not a plain clear, is in noteTerminalInput: this
    // channel also carries xterm's own focus reports, and treating those as an answer
    // is what used to make the panel show nothing at all.
    //
    // ⚠️ THIS BELONGS IN THIS HANDLER, NOT IN writeToTerminal(). That function is
    // shared: pr-review-handlers.ts and script-handlers.ts call it for writes the APP
    // makes on its own, which say nothing about the user having answered anything —
    // moving this down there would silently wipe legitimate pending questions.
    // Only this handler carries what came out of the terminal view.
    noteTerminalInput(id, data)
    // Same channel, same reason for living here rather than in writeToTerminal, and
    // the same filter: a focus report is not somebody typing. What it guards is the
    // silent relaunch in syncTerminalCwd — once a session has been talked to, its
    // conversation is worth more than its working directory being right.
    if (isUserInput(data)) noteTerminalUserInput(id)
    return writeToTerminal(id, data)
  })

  // A chat message, submitted (see submitToTerminal): the text, then its Return.
  ipcMain.handle('terminal:submit', async (_event, { id, data }) => {
    if (typeof id !== 'string' || typeof data !== 'string' || !data) return false
    return submitToTerminal(id, data)
  })

  // An agent shown in a pane, or no longer: a shown one is never put to sleep (idle-sleep.ts).
  ipcMain.handle('terminal:setVisible', async (_event, { id, visible }) => {
    if (typeof id !== 'string' || typeof visible !== 'boolean') return
    setTerminalVisible(id, visible)
  })

  // Opened: wakes an agent put to sleep. Resolves once it can be typed into.
  ipcMain.handle('terminal:wake', async (_event, { id }) => {
    if (typeof id !== 'string') return false
    return wakeTerminal(id)
  })

  // Resize terminal
  ipcMain.handle('terminal:resize', async (_event, { id, cols, rows }) => {
    if (typeof id !== 'string' || typeof cols !== 'number' || typeof rows !== 'number') return
    if (cols <= 0 || rows <= 0) return
    resizeTerminal(id, cols, rows)
  })

  // Kill terminal
  ipcMain.handle('terminal:kill', async (_event, { id }) => {
    if (typeof id !== 'string') return
    const t = getTerminal(id)
    if (t) {
      addHistoryEntry({
        agentId: id,
        agentName: t.metadata?.title || t.name,
        action: 'agent_closed',
        ticketId: t.metadata?.ticketId,
        description: t.metadata?.description,
        repositories: t.repositories || [],
      })
    }
    // Flush the aggregated usage snapshot BEFORE archiveAgent so the store can still
    // resolve this agent's uuid (one write per session; GDPR-gated inside).
    flushUsageSnapshot(id)
    // Same window, same reason: after archiveAgent the app id resolves to nothing.
    flushPlanSpecSnapshot(id)
    killTerminal(id)
    forgetTerminalOwner(id)
    // Archive, never delete: the row is kept so the events above keep their link.
    archiveAgent(id)
    usageFlushed.delete(id)
  })

  // Get terminal info
  ipcMain.handle('terminal:get', async (_event, { id }) => {
    const terminal = getTerminal(id)
    if (!terminal) return null

    const savedAgents = readAgents()
    const savedAgent = savedAgents.find(a => a.id === id)

    return {
      id: terminal.id,
      name: terminal.name,
      state: terminal.state,
      repositories: terminal.repositories,
      branchName: terminal.branchName,
      createdAt: terminal.createdAt,
      tsCreate: savedAgent?.tsCreate,
      metadata: terminal.metadata
    }
  })

  // Get all terminals
  ipcMain.handle('terminal:getAll', async () => {
    await ensureHydrated()
    const savedAgents = readAgents()
    const agentMap = new Map(savedAgents.map(a => [a.id, a]))
    return getAllTerminals().map(t => ({
      id: t.id,
      name: t.name,
      state: t.state,
      repositories: t.repositories,
      branchName: t.branchName,
      createdAt: t.createdAt,
      tsCreate: agentMap.get(t.id)?.tsCreate,
      metadata: t.metadata,
      splitPane: agentMap.get(t.id)?.splitPane,
      // Undefined is meaningful here — see Agent.infoSidebarOpen — so it is passed
      // through rather than defaulted on the way out.
      infoSidebarOpen: agentMap.get(t.id)?.infoSidebarOpen,
      displayMode: agentMap.get(t.id)?.displayMode,
      asleep: Boolean(t.asleep),
    }))
  })

  // Get current working directory of a terminal (queries the PTY process)
  ipcMain.handle('terminal:getCwd', async (_event, { id }) => {
    if (typeof id !== 'string') return null
    return getTerminalCwd(id)
  })

  const handleGetAgents = async () => {
    await ensureHydrated()
    return readAgents()
  }
  ipcMain.handle('terminal:getSessions', handleGetAgents) // legacy alias
  ipcMain.handle('terminal:getAgents', handleGetAgents)

  // Update agent split pane assignment
  ipcMain.handle('terminal:updateSplitPane', async (_event, { id, pane }) => {
    return updateAgentSplitPane(id, pane)
  })

  // Remember whether this agent shows the info panel
  ipcMain.handle('terminal:updateInfoSidebar', async (_event, { id, open }) => {
    if (typeof id !== 'string' || typeof open !== 'boolean') return
    return updateAgentInfoSidebar(id, open)
  })

  ipcMain.handle('terminal:updateDisplayMode', async (_event, { id, mode }) => {
    if (typeof id !== 'string' || (mode !== 'terminal' && mode !== 'chat')) return
    // Back to the terminal: a question the chat was holding is the TUI's to ask now.
    if (mode === 'terminal') releaseHeld(id)
    return updateAgentDisplayMode(id, mode)
  })

  // Files to attach to a chat message: any kind, several at once. [] when dismissed.
  ipcMain.handle('chat:pickFiles', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return []
    const result = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] })
    return result.canceled ? [] : result.filePaths
  })

  // A small picture of an attached file, drawn by macOS's Quick Look. null for one it has no
  // picture of, and the chat shows the file's type instead.
  ipcMain.handle('chat:fileThumbnail', async (_event, { path: file }) => {
    if (typeof file !== 'string' || !path.isAbsolute(file) || !HAS_PICTURE.test(file)) return null
    try {
      const image = await nativeImage.createThumbnailFromPath(file, { width: 256, height: 256 })
      // `toPNG` and not `toDataURL`, which squashes the picture into the 256px square: the
      // size asked for is a box to fit in, and only the pixels know the real proportions.
      return image.isEmpty() ? null : `data:image/png;base64,${image.toPNG().toString('base64')}`
    } catch {
      return null
    }
  })

  // An image pasted into the chat's box, which has no path until it is written down.
  ipcMain.handle('chat:savePastedImage', async (_event, { bytes, mime }) => savePastedImage(bytes, mime))

  // The chat view's entries and queue so far; later ones arrive as `terminal:chat` events.
  ipcMain.handle('terminal:getChat', async (_event, { id }) => {
    if (typeof id !== 'string') return { entries: [], queue: [], background: [], seq: 0 }
    return numberedSnapshot(id, getChatSnapshot(id))
  })

  // Escape from the chat view, and what it did: see interruptTerminal.
  ipcMain.handle('terminal:interrupt', async (_event, { id }) => {
    if (typeof id !== 'string') return null
    return (await interruptTerminal(id))?.draft ?? null
  })

  // Claude Code's `:emoji:` typeahead as this agent's session merges it, from its cwd (see
  // claude-emoji-completion.ts); without an id, the user's own value. Written from Settings
  // by `claude:setEmojiCompletion` in config-handlers.
  ipcMain.handle('claude:getEmojiCompletion', (_event, { terminalId }: { terminalId?: unknown } = {}) =>
    readEmojiCompletion(typeof terminalId === 'string' ? getTerminalCwd(terminalId) : null))

  // Get terminal display buffer (for reconnection after refresh)
  ipcMain.handle('terminal:getBuffer', async (_event, { id }) => {
    if (typeof id !== 'string') return null
    return getTerminalBuffer(id)
  })

  // Update terminal metadata
  ipcMain.handle('terminal:updateMetadata', async (_event, { id, metadata }) => {
    if (typeof id !== 'string' || typeof metadata !== 'object' || metadata === null) return
    updateTerminalMetadataFromHook(id, metadata)
    onAgentChange?.()
  })

  // Update terminal repositories
  ipcMain.handle('terminal:updateRepositories', async (_event, { id, repositories }) => {
    if (typeof id !== 'string' || !Array.isArray(repositories)) return
    updateTerminalRepositoriesFromHook(id, repositories)
    onAgentChange?.()
    // Notify renderer
    const mainWindow = getMainWindow()
    if (mainWindow) {
      mainWindow.webContents.send('terminal:repositories', { id, repositories })
    }

    // Attaching the first repository to an agent leaves Claude Code running in the
    // launch folder, where git and the skills read the wrong project. Reconcile it.
    //
    // Deliberately NOT in updateTerminalRepositoriesFromHook: that function is also
    // how Claude Code itself reports repositories mid-task, and an agent that is
    // working has not asked to be interrupted. This handler is the explicit human
    // action — attaching a repository from the agent info panel.
    const sync = syncTerminalCwd(id)
    if (sync.action !== 'none' && mainWindow) {
      mainWindow.webContents.send('terminal:cwdSync', { id, action: sync.action, cwd: sync.cwd, from: sync.from })
    }
  })

  // Relaunch an agent in the directory its repositories resolve to. The offer the
  // user accepts when syncTerminalCwd declined to do it on its own.
  ipcMain.handle('terminal:relaunchInCwd', async (_event, { id }) => {
    if (typeof id !== 'string') return null
    return relaunchTerminalInResolvedCwd(id)
  })

  // The title bar's session history: every Claude Code session the agent has been on,
  // and resuming one of them in its terminal.
  ipcMain.handle('terminal:listSessions', async (_event, { id }) => {
    if (typeof id !== 'string') return []
    return listTerminalSessions(id)
  })

  ipcMain.handle('terminal:resumeSession', async (_event, { id, transcriptPath }) => {
    if (typeof id !== 'string' || typeof transcriptPath !== 'string') return false
    return resumeTerminalSession(id, transcriptPath)
  })

  ipcMain.handle('terminal:newSession', async (_event, { id }) => {
    if (typeof id !== 'string') return false
    return newTerminalSession(id)
  })

  // Claude Code's folder trust dialog, which the chat cannot see (see folder-trust.ts): the
  // folder's name while the agent's folder is not trusted yet, null otherwise.
  ipcMain.handle('terminal:needsTrust', async (_event, { id }) => {
    if (typeof id !== 'string') return null
    const cwd = getTerminalCwd(id)
    if (!cwd) return null
    return (await isFolderTrusted(cwd)) === false ? path.basename(cwd) : null
  })

  // The chat's "Trust" button: the Enter that picks the dialog's first, highlighted answer
  // ("Yes, I trust this folder"). Sent only while the folder is still untrusted, so a click
  // that lands after the dialog was answered in the terminal types nothing.
  ipcMain.handle('terminal:acceptTrust', async (_event, { id }) => {
    if (typeof id !== 'string') return false
    const cwd = getTerminalCwd(id)
    if (!cwd || (await isFolderTrusted(cwd)) !== false) return false
    return writeToTerminal(id, '\r')
  })

  // A new session's offer to hand Claude the agent's earlier conversations: how many
  // there are, then the digest of them, written to a file the prompt mentions.
  ipcMain.handle('terminal:contextSessions', async (_event, { id }) => {
    if (typeof id !== 'string') return 0
    return countContextSessions(id)
  })

  ipcMain.handle('terminal:writeContextDigest', async (_event, { id }) => {
    if (typeof id !== 'string') return null
    return writeContextDigest(id)
  })
}

export function cleanupTerminals() {
  // Cleanup all PTY processes
  // Note: Agents are already saved individually via saveAgent() when created/updated,
  // so we don't need to save them again here
  cleanupAllTerminals()
}
