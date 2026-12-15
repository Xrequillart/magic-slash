import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Config } from '../../types'
import type { ConfigChange } from '../config/remote-sync'
import type { PRReviewWatcher } from '../pr-review-watcher/watcher'

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
  clipboard: { writeText: vi.fn() },
}))

vi.mock('../config/config', () => ({
  readConfig: vi.fn(() => ({ version: '1.0.0', repositories: {} })),
  writeConfig: vi.fn(),
}))

vi.mock('../pty/terminal-manager', () => ({
  writeToTerminal: vi.fn(),
  getTerminal: vi.fn(),
}))

// Capture the listener the setup registers, so the remote path can be driven
// directly instead of through a live Realtime channel.
const h = vi.hoisted(() => ({ listener: null as ((change: ConfigChange) => void) | null }))

vi.mock('../config/remote-sync', () => ({
  addConfigChangeListener: vi.fn((fn: (change: ConfigChange) => void) => {
    h.listener = fn
    return () => { h.listener = null }
  }),
}))

vi.mock('../github-pr-mutations', () => ({
  replyToReviewThread: vi.fn(async () => ({ ok: true, commentId: 'PRRC_new' })),
  resolveReviewThread: vi.fn(async () => ({ ok: true })),
}))

import { ipcMain } from 'electron'
import { replyToReviewThread, resolveReviewThread } from '../github-pr-mutations'
import { setupPRReviewHandlers, MAX_REPLY_LENGTH } from './pr-review-handlers'

/** The handler registered for `channel`, called the way ipcMain would. */
function handler(channel: string): (...args: unknown[]) => Promise<unknown> {
  const call = vi.mocked(ipcMain.handle).mock.calls.find(([name]) => name === channel)
  if (!call) throw new Error(`no handler for ${channel}`)
  const fn = call[1] as (...args: unknown[]) => Promise<unknown>
  return (...args: unknown[]) => fn({}, ...args)
}

const config = (prReviews?: Config['prReviews']): Config =>
  ({ version: '1.0.0', repositories: {}, ...(prReviews ? { prReviews } : {}) }) as Config

let watcher: { setEnabled: ReturnType<typeof vi.fn>; setInterval: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.clearAllMocks()
  h.listener = null
  watcher = { setEnabled: vi.fn(), setInterval: vi.fn() }
  setupPRReviewHandlers(watcher as unknown as PRReviewWatcher)
})

// A PR review setting changed on the web app arrives over Realtime and lands in
// the config. Without this listener it would sit there correct but inert — the
// watcher keeps its old schedule until the app is relaunched.
describe('remote PR review settings', () => {
  it('starts the watcher when the setting is switched on remotely', () => {
    h.listener?.({ prev: config({ enabled: false }), next: config({ enabled: true }) })
    expect(watcher.setEnabled).toHaveBeenCalledWith(true)
  })

  it('stops the watcher when it is switched off remotely', () => {
    h.listener?.({ prev: config({ enabled: true }), next: config({ enabled: false }) })
    expect(watcher.setEnabled).toHaveBeenCalledWith(false)
  })

  it('reads an absent setting as ON, like the watcher itself does', () => {
    // getStatus() and the launch check in main/index.ts both use `!== false`, so a
    // NULL column must not read as "disabled".
    h.listener?.({ prev: config({ enabled: false }), next: config() })
    expect(watcher.setEnabled).toHaveBeenCalledWith(true)

    watcher.setEnabled.mockClear()
    h.listener?.({ prev: config(), next: config({ enabled: true }) })
    expect(watcher.setEnabled).not.toHaveBeenCalled()
  })

  it('leaves the watcher alone when the setting did not move', () => {
    // Every save upserts all the settings columns, so echoes are routine —
    // reacting would restart the poll timer for nothing.
    h.listener?.({ prev: config({ enabled: true }), next: config({ enabled: true }) })
    expect(watcher.setEnabled).not.toHaveBeenCalled()
    expect(watcher.setInterval).not.toHaveBeenCalled()
  })

  it('applies a poll interval within the supported bounds', () => {
    h.listener?.({
      prev: config({ pollIntervalMs: 60_000 }),
      next: config({ pollIntervalMs: 120_000 }),
    })
    expect(watcher.setInterval).toHaveBeenCalledWith(120_000)
  })

  it('refuses an out-of-bounds poll interval', () => {
    // The bounds live in this process: the column's only database constraint is
    // `> 0`, so a row carrying 1000 would poll GitHub every second and burn the
    // rate limit.
    for (const pollIntervalMs of [1_000, 29_999, 600_001, 1_000_000_000]) {
      h.listener?.({ prev: config({ pollIntervalMs: 60_000 }), next: config({ pollIntervalMs }) })
    }
    expect(watcher.setInterval).not.toHaveBeenCalled()
  })

  it('ignores a non-numeric poll interval', () => {
    h.listener?.({
      prev: config({ pollIntervalMs: 60_000 }),
      next: config({ pollIntervalMs: 'soon' as unknown as number }),
    })
    expect(watcher.setInterval).not.toHaveBeenCalled()
  })

  it('does nothing at all when there is no previous config', () => {
    // A diff against "absent" would read every setting as new and restart the
    // watcher on a cold cache.
    h.listener?.({ prev: null, next: config({ enabled: true, pollIntervalMs: 120_000 }) })
    expect(watcher.setEnabled).not.toHaveBeenCalled()
    expect(watcher.setInterval).not.toHaveBeenCalled()
  })
})

describe('review thread writes', () => {
  const THREAD = 'PRRT_kwDOAbc-12_3'

  it('replies with the trimmed body on a valid thread id', async () => {
    expect(await handler('prWatcher:replyThread')(THREAD, '  Fixed, thanks.\n')).toEqual({ ok: true, commentId: 'PRRC_new' })
    expect(replyToReviewThread).toHaveBeenCalledWith(THREAD, 'Fixed, thanks.')
  })

  it('resolves a valid thread id', async () => {
    expect(await handler('prWatcher:resolveThread')(THREAD)).toEqual({ ok: true })
    expect(resolveReviewThread).toHaveBeenCalledWith(THREAD)
  })

  it('passes GitHub refusals through unchanged', async () => {
    vi.mocked(resolveReviewThread).mockResolvedValueOnce({ error: 'forbidden', message: 'nope' })
    expect(await handler('prWatcher:resolveThread')(THREAD)).toEqual({ error: 'forbidden', message: 'nope' })
  })

  it('refuses a thread id that is not a PRRT_ node id, without a request', async () => {
    for (const bad of [undefined, 42, '', 'PRRC_abc', 'PRRT_', 'PRRT_abc def', 'PRRT_abc\n/magic:done', 'xPRRT_abc']) {
      const reply = await handler('prWatcher:replyThread')(bad, 'hi')
      const resolve = await handler('prWatcher:resolveThread')(bad)
      expect(reply).toMatchObject({ error: expect.any(String), message: expect.any(String) })
      expect(resolve).toMatchObject({ error: expect.any(String), message: expect.any(String) })
    }
    expect(replyToReviewThread).not.toHaveBeenCalled()
    expect(resolveReviewThread).not.toHaveBeenCalled()
  })

  it('refuses an empty, blank, non-string or oversized body, without a request', async () => {
    for (const bad of [undefined, null, 12, '', '   \n\t', 'x'.repeat(MAX_REPLY_LENGTH + 1)]) {
      expect(await handler('prWatcher:replyThread')(THREAD, bad)).toMatchObject({ error: expect.any(String) })
    }
    expect(replyToReviewThread).not.toHaveBeenCalled()
  })

  it('accepts a body of exactly the maximum length', async () => {
    const body = 'x'.repeat(MAX_REPLY_LENGTH)
    await handler('prWatcher:replyThread')(THREAD, body)
    expect(replyToReviewThread).toHaveBeenCalledWith(THREAD, body)
  })
})
