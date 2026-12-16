import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// terminal-handlers pulls in Electron + node-pty (native) + the config/store
// modules transitively. Mock every dependency so we exercise only the session-end
// dedup logic. Same mock-everything style as config-handlers.test.ts.

// ipcMain.handle registrations are captured so tests can invoke a handler directly.
const handlers = new Map<string, (event: unknown, arg: unknown) => unknown>()
vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn((channel: string, handler: (event: unknown, arg: unknown) => unknown) => {
      handlers.set(channel, handler)
    }),
  },
  BrowserWindow: class {},
  powerMonitor: { getSystemIdleState: vi.fn(() => 'active') },
}))

// terminal-manager is the source of getTerminal (the in-memory usage gauge) and
// createTerminal (whose onExit arg we capture to simulate the natural-exit path).
const term = vi.hoisted(() => ({
  getTerminal: vi.fn(),
  createTerminal: vi.fn(),
  killTerminal: vi.fn(),
  launchClaude: vi.fn(),
  // Routed through `term` rather than mocked inline in the factory below, because one test
  // needs to CONTROL its answer: the handler is supposed to hand that boolean back.
  writeToTerminal: vi.fn((..._args: unknown[]): boolean => true),
  noteTerminalUserInput: vi.fn((_id: string) => {}),
  syncTerminalCwd: vi.fn((_id: string): { action: string; cwd?: string; from?: string } => ({ action: 'none' })),
  relaunchTerminalInResolvedCwd: vi.fn((_id: string): string | null => null),
  settleInterruptedTurn: vi.fn((_id: string, _at: number): boolean => true),
}))
// Captured onExit callback from the most recent createTerminal call.
let capturedOnExit: ((code: number) => void) | undefined
// And its onStateChange, to drive the waiting / completed transitions.
let capturedOnStateChange: ((state: string, previousState: string) => void) | undefined

vi.mock('../pty/terminal-manager', () => ({
  setSleepChangeListener: () => {},
  createTerminal: (...args: unknown[]) => {
    capturedOnExit = args[5] as (code: number) => void
    capturedOnStateChange = args[4] as (state: string, previousState: string) => void
    term.createTerminal(...args)
    return { id: args[0], name: args[1], state: 'idle', repositories: [], branchName: null }
  },
  launchClaude: (...args: unknown[]) => {
    term.launchClaude(...args)
    // Shaped like the real return so the handler can save and report it. `metadata`
    // is echoed back from the initialMetadata argument, which is what the launch
    // metadata cases below read.
    return { id: args[0], name: args[1], state: 'idle', repositories: ['/repo'], metadata: args[8] }
  },
  writeToTerminal: (...args: unknown[]) => term.writeToTerminal(...args),
  resizeTerminal: vi.fn(),
  killTerminal: (...args: unknown[]) => term.killTerminal(...args),
  getTerminal: (...args: unknown[]) => term.getTerminal(...args),
  getTerminalCwd: vi.fn(),
  getTerminalBuffer: vi.fn(),
  getAllTerminals: vi.fn(() => []),
  cleanupAllTerminals: vi.fn(),
  updateTerminalMetadataFromHook: vi.fn(),
  updateTerminalRepositoriesFromHook: vi.fn(),
  noteTerminalUserInput: (id: string) => term.noteTerminalUserInput(id),
  syncTerminalCwd: (id: string) => term.syncTerminalCwd(id),
  relaunchTerminalInResolvedCwd: (id: string) => term.relaunchTerminalInResolvedCwd(id),
  settleInterruptedTurn: (id: string, at: number) => term.settleInterruptedTurn(id, at),
}))

// The transcript's view of an Escape: whether the prompt is still unanswered, and taking it out.
const chat = vi.hoisted(() => ({
  hasUnansweredPrompt: vi.fn((_id: string): boolean => false),
  dropUnansweredPrompt: vi.fn((_id: string): string | null => null),
}))
vi.mock('../chat/transcript-watcher', () => ({
  getChatSnapshot: vi.fn(() => ({ entries: [], queue: [] })),
  hasUnansweredPrompt: (id: string) => chat.hasUnansweredPrompt(id),
  dropUnansweredPrompt: (id: string) => chat.dropUnansweredPrompt(id),
  watchTranscript: vi.fn(),
}))

const archiveAgent = vi.fn()
vi.mock('../config/agents', () => ({
  saveAgent: vi.fn(),
  archiveAgent: (...args: unknown[]) => archiveAgent(...args),
  readAgents: vi.fn(() => []),
  updateAgentSplitPane: vi.fn(),
}))

vi.mock('../config/activity-history', () => ({ addHistoryEntry: vi.fn() }))

const noteTerminalInput = vi.fn()
const clearPendingQuestion = vi.fn()
vi.mock('../questions/pending-questions', () => ({
  noteTerminalInput: (...args: unknown[]) => noteTerminalInput(...args),
  clearPendingQuestion: (...args: unknown[]) => clearPendingQuestion(...args),
  // A stub rather than the real strip-the-terminal-reports implementation (which
  // has its own tests): these cases only need genuine keystrokes to get through.
  isUserInput: (data: string) => data.length > 0,
}))

const recordUsageSnapshot = vi.fn()
vi.mock('../usage/usage-events', () => ({
  recordUsageSnapshot: (...args: unknown[]) => recordUsageSnapshot(...args),
}))

const flushPlanSpec = vi.fn()
vi.mock('../store/plan-sync', () => ({
  flushPlanSpec: (...args: unknown[]) => flushPlanSpec(...args),
}))

const readConfig = vi.hoisted(() => vi.fn((): { repositories: object; notifications?: Record<string, boolean> } => ({ repositories: {} })))
vi.mock('../config/config', () => ({ readConfig: () => readConfig() }))
const sendRemotePush = vi.hoisted(() => vi.fn(async (_id: string, _kind: string) => {}))
vi.mock('../remote/push', () => ({ sendRemotePush: (id: string, kind: string) => sendRemotePush(id, kind), clearRemotePushCooldown: () => {} }))
vi.mock('../config/validation', () => ({ expandPath: (p: string) => p }))
vi.mock('../config/repo-validation', () => ({ checkRepoPath: vi.fn(() => ({ valid: true })) }))
vi.mock('../store/hydrate', () => ({ ensureHydrated: vi.fn(async () => {}) }))
vi.mock('../remote/terminal-owners', () => ({
  recordTerminalOwner: vi.fn(),
  forgetTerminalOwner: vi.fn(),
  clearTerminalOwners: vi.fn(),
}))

import { existsSync, readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { interruptTerminal, setupTerminalHandlers, STATUS_TO_ACTION, submitToTerminal } from './terminal-handlers'
import { submitDelay } from '../../prompt-submit'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function invoke(channel: string, arg: unknown): any {
  const handler = handlers.get(channel)
  if (!handler) throw new Error(`no handler registered for ${channel}`)
  return handler({}, arg)
}

// Register a terminal so its onExit callback is captured (natural-exit path).
async function createTerminal(id: string, name = 'Agent') {
  await invoke('terminal:create', { id, name, cwd: '/repo' })
}

beforeEach(() => {
  vi.clearAllMocks()
  handlers.clear()
  capturedOnExit = undefined
  // getMainWindow returns null so onExit's IPC forwarding is a safe no-op.
  setupTerminalHandlers(() => null, vi.fn(), vi.fn())
})

describe('session-end usage flush (terminal:kill)', () => {
  it('records the in-memory usage snapshot exactly once, before archiveAgent', async () => {
    const id = 'claude-kill-1'
    term.getTerminal.mockReturnValue({
      id,
      name: 'Agent',
      metadata: {
        usage: {
          model: 'Claude Opus',
          modelId: 'claude-opus-4-8',
          contextWindowSize: 200000,
          costUsd: 1.23,
          linesAdded: 10,
          linesRemoved: 4,
          durationMs: 5000,
        },
      },
      repositories: [],
    })

    await invoke('terminal:kill', { id })

    expect(recordUsageSnapshot).toHaveBeenCalledTimes(1)
    expect(recordUsageSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: id,
        model: 'Claude Opus',
        modelId: 'claude-opus-4-8',
        contextWindowSize: 200000,
        costUsd: 1.23,
        linesAdded: 10,
        linesRemoved: 4,
        durationMs: 5000,
      }),
    )
    expect(archiveAgent).toHaveBeenCalledTimes(1)
    // Flush must happen BEFORE archiveAgent so the store can still resolve the uuid.
    expect(recordUsageSnapshot.mock.invocationCallOrder[0]).toBeLessThan(
      archiveAgent.mock.invocationCallOrder[0],
    )
  })

  it('uploads the plan spec one last time, before archiveAgent releases the app id', async () => {
    const id = 'claude-kill-plan'
    const specPath = '/repo/.magic/spec-an-idea-20260821-101500.md'
    term.getTerminal.mockReturnValue({ id, name: 'Agent', metadata: { specPath }, repositories: [] })

    await invoke('terminal:kill', { id })

    expect(flushPlanSpec).toHaveBeenCalledWith(id, specPath)
    // Same ordering constraint as the usage flush: archiveAgent nulls app_agent_id,
    // and after it this agent's id resolves to no row at all.
    expect(flushPlanSpec.mock.invocationCallOrder[0]).toBeLessThan(
      archiveAgent.mock.invocationCallOrder[0],
    )
  })

  it('uploads nothing for an agent that never planned', async () => {
    term.getTerminal.mockReturnValue({ id: 'claude-kill-plain', name: 'Agent', metadata: {}, repositories: [] })
    await invoke('terminal:kill', { id: 'claude-kill-plain' })
    expect(flushPlanSpec).not.toHaveBeenCalled()
  })

  it('keeps every model seen mid-session, in order of first appearance', async () => {
    const id = 'claude-kill-switch'
    term.getTerminal.mockReturnValue({
      id,
      name: 'Agent',
      // The gauge holds the LAST model; the set is what says the attribution is approximate.
      metadata: { usage: { model: 'Sonnet 4.8', modelId: 'claude-sonnet-4-8', costUsd: 2 } },
      modelIds: new Set(['claude-opus-4-8', 'claude-sonnet-4-8']),
      repositories: [],
    })

    await invoke('terminal:kill', { id })

    // An ARRAY, not the Set: the payload is JSON.stringify'd into the outbox on a
    // failed write, and a Set would serialise to {}. Unsorted — first→last order is the point.
    expect(recordUsageSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        modelId: 'claude-sonnet-4-8',
        modelIds: ['claude-opus-4-8', 'claude-sonnet-4-8'],
      }),
    )
  })

  it('sends no model ids when the statusLine never reported one', async () => {
    const id = 'claude-kill-no-model'
    term.getTerminal.mockReturnValue({
      id,
      name: 'Agent',
      metadata: { usage: { costUsd: 1 } },
      repositories: [],
    })

    await invoke('terminal:kill', { id })

    // Undefined, never [] — it lands as NULL, which is what array_length(model_ids, 1)
    // already returns for an empty array.
    expect(recordUsageSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ modelIds: undefined }),
    )
  })

  it('records nothing when the terminal has no usage metadata', async () => {
    const id = 'claude-kill-2'
    term.getTerminal.mockReturnValue({ id, name: 'Agent', metadata: {}, repositories: [] })

    await invoke('terminal:kill', { id })

    expect(recordUsageSnapshot).not.toHaveBeenCalled()
    expect(archiveAgent).toHaveBeenCalledTimes(1)
  })

  it('uploads the plan spec on a session that ended on its own (no kill, no archive)', async () => {
    // The natural-exit path never reaches archiveAgent, so hanging the final upload
    // there alone would miss every session Claude Code ended by itself.
    const id = 'claude-exit-plan'
    const specPath = '/repo/.magic/spec-an-idea-20260821-101500.md'
    await createTerminal(id)
    term.getTerminal.mockReturnValue({ id, name: 'Agent', metadata: { specPath }, repositories: [] })

    capturedOnExit?.(0)

    expect(flushPlanSpec).toHaveBeenCalledWith(id, specPath)
    expect(archiveAgent).not.toHaveBeenCalled()
  })

  it('writes only ONE snapshot when a stray onExit fires during the kill (usageFlushed guard)', async () => {
    const id = 'claude-kill-3'
    term.getTerminal.mockReturnValue({
      id,
      name: 'Agent',
      metadata: { usage: { model: 'Claude Opus', costUsd: 1, durationMs: 100 } },
      repositories: [],
    })

    // Register the terminal so its onExit callback exists, then make killTerminal
    // fire that onExit — simulating the pty exiting as part of the kill. The
    // natural-exit path would call flushUsageSnapshot again; the guard must dedup.
    await createTerminal(id)
    expect(capturedOnExit).toBeTypeOf('function')
    term.killTerminal.mockImplementation(() => capturedOnExit?.(0))

    await invoke('terminal:kill', { id })

    expect(recordUsageSnapshot).toHaveBeenCalledTimes(1)
  })
})

// ── The status → action contract ────────────────────────────────────────────
//
// Two halves, and both have been broken in production. `CI green` was sent by
// magic-pr for months while being absent from both the TerminalMetadata['status']
// union and the action map: it was written into agents.status as an off-enum value
// and produced no activity event at all, so "the CI went green" was a fact the
// product knew and never recorded.
//
// tsc now enforces one half — STATUS_TO_ACTION is keyed on the union, so a new
// status without an entry does not compile. This test enforces the other half, which
// types cannot see: that no SKILL.md sends a status the union has never heard of.

describe('push notifications to the paired phones', () => {
  it('pushes on the waiting and completed transitions, whatever the desktop settings', async () => {
    const showNotification = vi.fn()
    // A window in the background and both desktop notifications off: the desktop shows nothing.
    setupTerminalHandlers(() => ({ isFocused: () => false, webContents: { send: vi.fn() } }) as never, showNotification, vi.fn())
    readConfig.mockReturnValue({ repositories: {}, notifications: { agentWaiting: false, agentCompleted: false } })
    try {
      await createTerminal('claude-push-1')
      capturedOnStateChange!('waiting', 'working')
      capturedOnStateChange!('waiting', 'waiting')
      capturedOnStateChange!('working', 'waiting')
      capturedOnStateChange!('completed', 'working')
      expect(sendRemotePush.mock.calls).toEqual([['claude-push-1', 'waiting'], ['claude-push-1', 'completed']])
      expect(showNotification).not.toHaveBeenCalled()
    } finally {
      readConfig.mockReturnValue({ repositories: {} })
    }
  })

  it('pushes nothing while the person is at the Mac with the app in front', async () => {
    setupTerminalHandlers(() => ({ isFocused: () => true, webContents: { send: vi.fn() } }) as never, vi.fn(), vi.fn())
    await createTerminal('claude-push-3')
    capturedOnStateChange!('waiting', 'working')
    capturedOnStateChange!('completed', 'waiting')
    expect(sendRemotePush).not.toHaveBeenCalled()
  })

  it('pushes when the app is in front of a Mac nobody uses', async () => {
    const { powerMonitor } = await import('electron')
    setupTerminalHandlers(() => ({ isFocused: () => true, webContents: { send: vi.fn() } }) as never, vi.fn(), vi.fn())
    for (const idle of ['idle', 'locked'] as const) {
      vi.mocked(powerMonitor.getSystemIdleState).mockReturnValueOnce(idle)
      await createTerminal(`claude-push-${idle}`)
      capturedOnStateChange!('completed', 'working')
    }
    expect(sendRemotePush.mock.calls).toEqual([['claude-push-idle', 'completed'], ['claude-push-locked', 'completed']])
  })

  it('pushes nothing on other transitions', async () => {
    await createTerminal('claude-push-2')
    capturedOnStateChange!('working', 'idle')
    capturedOnStateChange!('error', 'working')
    expect(sendRemotePush).not.toHaveBeenCalled()
  })
})

describe('the status contract with the skills', () => {
  /** Every `status=` value the shipped SKILL.md files actually send. */
  function statusesSentBySkills(): { skill: string; status: string }[] {
    const skillsDir = join(__dirname, '..', '..', '..', '..', 'skills')
    return readdirSync(skillsDir)
      .filter((entry) => entry.startsWith('magic-'))
      .flatMap((entry) => {
        const file = join(skillsDir, entry, 'SKILL.md')
        if (!existsSync(file)) return []
        const body = readFileSync(file, 'utf-8')
        // The skills send the status URL-encoded inside a curl query string.
        return [...body.matchAll(/[?&]status=([^"'&\s]+)/g)].map((m) => ({
          skill: entry,
          status: decodeURIComponent(m[1]),
        }))
      })
  }

  it('finds the statuses the skills send, so an empty scan cannot pass silently', () => {
    expect(statusesSentBySkills().length).toBeGreaterThan(5)
  })

  it('maps every status a skill sends to an activity event', () => {
    const unmapped = statusesSentBySkills().filter(({ status }) => !STATUS_TO_ACTION[status as never])
    // A status missing here is silently dropped: agents.status keeps a value nothing
    // can read, and the flow metrics never see the transition.
    expect(unmapped).toEqual([])
  })

  it('leaves no action in the map that nothing can produce', () => {
    // `done` sat in HistoryAction with zero producers. A value in the union that no
    // status maps to is a metric someone will one day try to chart and find empty.
    const produced = new Set(Object.values(STATUS_TO_ACTION).filter(Boolean))
    const fromStatuses: string[] = ['planning', 'planned', 'started', 'committed', 'ready_for_pr',
      'pr_created', 'ci_green', 'review', 'review_changes_requested', 'review_addressed', 'merged', 'reviewing', 'reviewed']
    expect([...produced].sort()).toEqual([...fromStatuses].sort())
  })
})

// ── The identity an agent is created with (terminal:launchClaude) ───────────
//
// The Tasks page's "Discuss" button opens an agent ABOUT a ticket, so it hands the
// ticket and a title over at creation. That payload crosses the IPC boundary, which
// is why only two fields of it are believed.

describe('the metadata an agent is launched with (terminal:launchClaude)', () => {
  /** The initialMetadata argument the handler passed down to launchClaude. */
  function launchedMetadata(): Record<string, unknown> {
    return term.launchClaude.mock.calls[0][8] as Record<string, unknown>
  }

  it('attaches the ticket and the title the caller named', async () => {
    await invoke('terminal:launchClaude', {
      id: 'claude-1',
      name: 'Claude 1',
      cwd: '/repo',
      metadata: { title: 'Discuss PROJ-123', ticketId: 'PROJ-123' },
    })

    expect(launchedMetadata()).toMatchObject({ title: 'Discuss PROJ-123', ticketId: 'PROJ-123' })
  })

  it('leaves the agent with no status, whatever the caller asked for', async () => {
    // A status is something an agent EARNS by doing work — a discussion has done
    // none. Presetting one here would also fake the activity event it stands for.
    await invoke('terminal:launchClaude', {
      id: 'claude-2',
      name: 'Claude 2',
      cwd: '/repo',
      metadata: { title: 'Discuss PROJ-1', status: 'in progress', specPath: '/etc/passwd' },
    })

    expect(launchedMetadata()).not.toHaveProperty('status')
    expect(launchedMetadata()).not.toHaveProperty('specPath')
  })

  it('survives a caller that sends nothing at all', async () => {
    // ⌘N and the sidebar's "+" do exactly this, and they must keep working.
    await invoke('terminal:launchClaude', { id: 'claude-3', name: 'Claude 3', cwd: '/repo' })

    expect(launchedMetadata()).not.toHaveProperty('title')
    expect(launchedMetadata()).toHaveProperty('type')
  })

  it('strips control characters instead of losing the launch over them', async () => {
    await invoke('terminal:launchClaude', {
      id: 'claude-4',
      name: 'Claude 4',
      cwd: '/repo',
      metadata: { ticketId: 'PROJ-9\r\n', title: '  ' },
    })

    expect(launchedMetadata()).toMatchObject({ ticketId: 'PROJ-9' })
    // A title of nothing but spaces is no title: the sidebar falls back to the name.
    expect(launchedMetadata()).not.toHaveProperty('title')
  })
})

describe('the pending question and a write from the terminal view (terminal:write)', () => {
  it('reports the data to the question store before writing it', async () => {
    await invoke('terminal:write', { id: 'claude-1', data: 'y' })

    expect(noteTerminalInput).toHaveBeenCalledWith('claude-1', 'y')
  })

  it('reports every keystroke, not only Enter — the store decides what each means', async () => {
    for (const data of ['\x1b[B', 'a', '\r']) {
      noteTerminalInput.mockClear()
      await invoke('terminal:write', { id: 'claude-1', data })
      expect(noteTerminalInput).toHaveBeenCalledWith('claude-1', data)
    }
  })

  it('ignores a write with no data, which cannot be an answer', async () => {
    await invoke('terminal:write', { id: 'claude-1', data: undefined })

    expect(noteTerminalInput).not.toHaveBeenCalled()
  })

  it('reports whether the bytes reached a pty', async () => {
    // The terminal view ignores this, and one caller cannot: `ReviewCommentsButton` clears the
    // reader's comments once they have been handed over, and the store cannot tell it that the
    // session is dead — an exited terminal keeps its entry with `state` set to
    // `completed`/`error`, which is also what an agent idle at its prompt reports. So the
    // handler's own answer is the only thing separating a delivered paste from a lost one.
    term.writeToTerminal.mockReturnValueOnce(true)
    await expect(invoke('terminal:write', { id: 'claude-1', data: 'y' })).resolves.toBe(true)

    term.writeToTerminal.mockReturnValueOnce(false)
    await expect(invoke('terminal:write', { id: 'claude-1', data: 'y' })).resolves.toBe(false)
  })

  it('reports a rejected write as undelivered rather than as nothing', async () => {
    // The early return guards a malformed call, and `undefined` would read as falsy by accident
    // rather than by decision — a caller that clears state on success must get a definite no.
    await expect(invoke('terminal:write', { id: 'claude-1', data: undefined })).resolves.toBe(false)
  })

  it('marks the session as talked to, so it is no longer relaunched silently', async () => {
    await invoke('terminal:write', { id: 'claude-1', data: 'y' })

    expect(term.noteTerminalUserInput).toHaveBeenCalledWith('claude-1')
  })
})

describe('submitting a prompt (submitToTerminal, terminal:submit)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  /** Every write, with the input notes taken between them, in order. */
  function sequence(): unknown[][] {
    const calls = [
      ...term.writeToTerminal.mock.calls.map((args, i) => ({ at: term.writeToTerminal.mock.invocationCallOrder[i], call: ['write', ...args] })),
      ...noteTerminalInput.mock.calls.map((args, i) => ({ at: noteTerminalInput.mock.invocationCallOrder[i], call: ['note', ...args] })),
    ]
    return calls.sort((a, b) => a.at - b.at).map((c) => c.call)
  }

  it('writes the text, waits for the TUI to take it in, then the Return', async () => {
    const text = 'x'.repeat(3_000)
    const done = submitToTerminal('claude-1', text)
    expect(term.writeToTerminal).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(submitDelay(text) - 1)
    expect(term.writeToTerminal).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await expect(done).resolves.toBe(true)
    expect(sequence()).toEqual([
      ['note', 'claude-1', text],
      ['write', 'claude-1', text],
      ['note', 'claude-1', '\r'],
      ['write', 'claude-1', '\r'],
    ])
  })

  it('lets a second text wait for the first one\'s Return, so the two never merge', async () => {
    const first = submitToTerminal('claude-1', 'from the phone')
    const second = submitToTerminal('claude-1', 'from the desktop')
    await vi.runAllTimersAsync()
    await expect(Promise.all([first, second])).resolves.toEqual([true, true])
    expect(term.writeToTerminal.mock.calls).toEqual([
      ['claude-1', 'from the phone'],
      ['claude-1', '\r'],
      ['claude-1', 'from the desktop'],
      ['claude-1', '\r'],
    ])
  })

  it('asks again, once its turn comes, whether a queued text is still wanted', async () => {
    let wanted = true
    const first = submitToTerminal('claude-1', 'from the desktop')
    const second = submitToTerminal('claude-1', 'from a phone', () => wanted)
    wanted = false
    await vi.runAllTimersAsync()
    await expect(Promise.all([first, second])).resolves.toEqual([true, false])
    expect(term.writeToTerminal.mock.calls).toEqual([['claude-1', 'from the desktop'], ['claude-1', '\r']])
  })

  it('marks the session as talked to', async () => {
    const done = submitToTerminal('claude-1', 'hello')
    await vi.runAllTimersAsync()
    await done
    expect(term.noteTerminalUserInput).toHaveBeenCalledWith('claude-1')
  })

  it('writes no Return after a text no pty took, and says so', async () => {
    term.writeToTerminal.mockReturnValueOnce(false)
    const done = submitToTerminal('claude-1', 'hello')
    await vi.runAllTimersAsync()
    await expect(done).resolves.toBe(false)
    expect(term.writeToTerminal).toHaveBeenCalledTimes(1)
  })

  it('is what terminal:submit runs, and refuses a malformed call without writing', async () => {
    const done = invoke('terminal:submit', { id: 'claude-1', data: 'hello' })
    await vi.runAllTimersAsync()
    await expect(done).resolves.toBe(true)
    expect(term.writeToTerminal.mock.calls).toEqual([['claude-1', 'hello'], ['claude-1', '\r']])

    term.writeToTerminal.mockClear()
    for (const arg of [{ id: 'claude-1', data: '' }, { id: 'claude-1' }, { id: 7, data: 'hello' }]) {
      await expect(invoke('terminal:submit', arg)).resolves.toBe(false)
    }
    expect(term.writeToTerminal).not.toHaveBeenCalled()
  })
})

describe('stopping a turn (interruptTerminal, terminal:interrupt)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('sends Escape, and answers nothing when Claude had already started answering', async () => {
    const done = interruptTerminal('claude-1')
    await vi.runAllTimersAsync()
    await expect(done).resolves.toEqual({ draft: null })
    expect(term.writeToTerminal.mock.calls).toEqual([['claude-1', '\x1b']])
    expect(clearPendingQuestion).not.toHaveBeenCalled()
  })

  it('takes back a prompt nothing answered yet, and empties the input box it went back to', async () => {
    chat.hasUnansweredPrompt.mockReturnValueOnce(true)
    chat.dropUnansweredPrompt.mockReturnValueOnce('the prompt')
    const done = interruptTerminal('claude-1')
    await vi.runAllTimersAsync()
    await expect(done).resolves.toEqual({ draft: 'the prompt' })
    expect(term.writeToTerminal.mock.calls).toEqual([['claude-1', '\x1b'], ['claude-1', '\x03']])
    expect(clearPendingQuestion).toHaveBeenCalledWith('claude-1')
  })

  it('does nothing more for a terminal that took no Escape', async () => {
    term.writeToTerminal.mockReturnValueOnce(false)
    await expect(interruptTerminal('claude-1')).resolves.toBeNull()
    expect(chat.hasUnansweredPrompt).not.toHaveBeenCalled()
  })

  it('is what terminal:interrupt runs', async () => {
    chat.hasUnansweredPrompt.mockReturnValueOnce(true)
    chat.dropUnansweredPrompt.mockReturnValueOnce('the prompt')
    const done = invoke('terminal:interrupt', { id: 'claude-1' })
    await vi.runAllTimersAsync()
    await expect(done).resolves.toBe('the prompt')
    await expect(invoke('terminal:interrupt', { id: 42 })).resolves.toBeNull()
  })
})

describe('moving an agent to its repository (terminal:updateRepositories)', () => {
  // The default beforeEach hands setupTerminalHandlers a null window, which makes
  // every IPC forward a silent no-op. These cases are about what reaches the
  // renderer, so they need a window whose sends can be read back.
  let sent: Array<{ channel: string; payload: unknown }>

  beforeEach(() => {
    sent = []
    handlers.clear()
    const win = {
      webContents: {
        send: (channel: string, payload: unknown) => { sent.push({ channel, payload }) },
      },
    }
    setupTerminalHandlers(() => win as never, vi.fn(), vi.fn())
  })

  it('reconciles the running directory after the repositories change', async () => {
    await invoke('terminal:updateRepositories', { id: 'claude-1', repositories: ['/repo'] })

    expect(term.syncTerminalCwd).toHaveBeenCalledWith('claude-1')
  })

  it('tells the renderer when the agent was moved on its own', async () => {
    term.syncTerminalCwd.mockReturnValueOnce(
      { action: 'relaunched', cwd: '/repo', from: '/Users/me/Documents' }
    )

    await invoke('terminal:updateRepositories', { id: 'claude-1', repositories: ['/repo'] })

    expect(sent).toContainEqual({
      channel: 'terminal:cwdSync',
      payload: { id: 'claude-1', action: 'relaunched', cwd: '/repo', from: '/Users/me/Documents' },
    })
  })

  it('tells the renderer when moving the agent needs the user to agree first', async () => {
    term.syncTerminalCwd.mockReturnValueOnce(
      { action: 'suggested', cwd: '/repo', from: '/Users/me/Documents' }
    )

    await invoke('terminal:updateRepositories', { id: 'claude-1', repositories: ['/repo'] })

    expect(sent.filter(s => s.channel === 'terminal:cwdSync')).toHaveLength(1)
  })

  // Attaching a SECOND repository does not move the resolved directory, and a toast
  // for a non-event is worse than no toast at all.
  it('says nothing when the running directory is already the right one', async () => {
    term.syncTerminalCwd.mockReturnValueOnce({ action: 'none' })

    await invoke('terminal:updateRepositories', { id: 'claude-1', repositories: ['/repo', '/other'] })

    expect(sent.filter(s => s.channel === 'terminal:cwdSync')).toEqual([])
  })

  it('relaunches on request, once the user has agreed', async () => {
    term.relaunchTerminalInResolvedCwd.mockReturnValueOnce('/repo')

    const result = await invoke('terminal:relaunchInCwd', { id: 'claude-1' })

    expect(term.relaunchTerminalInResolvedCwd).toHaveBeenCalledWith('claude-1')
    expect(result).toBe('/repo')
  })

  it('refuses a relaunch request with no agent id', async () => {
    const result = await invoke('terminal:relaunchInCwd', { id: 42 })

    expect(term.relaunchTerminalInResolvedCwd).not.toHaveBeenCalled()
    expect(result).toBeNull()
  })
})
