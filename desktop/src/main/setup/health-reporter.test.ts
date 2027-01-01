import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HealthReportSubmission, PrerequisiteStatus, SetupHealthSnapshot } from '../../types'
import { createHealthCheck, HEALTH_FALLBACK_MS, type HealthAnswer } from './health-check'
import { createHealthReporter } from './health-reporter'

const REPO = 'aaaaaaaa-0000-4000-8000-000000000001'
const SNAPSHOT: SetupHealthSnapshot = {
  mcp: { servers: [], report: { checkedAt: 1, ok: true, servers: [] } },
  gh: { checkedAt: 1, installed: true, version: '2.62.0', loggedIn: true, account: 'octocat' },
}

function jq(over: Partial<PrerequisiteStatus> = {}): PrerequisiteStatus {
  return {
    id: 'jq', installed: true, outdated: false, version: '1.7.1', minVersion: null, required: true,
    installCommand: null, installable: false, docsUrl: null, ...over,
  }
}

/** A promise to resolve by hand, to hold a step in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

/** A Mac whose state the tests move, and the rows its account took. */
function setup() {
  const mac = { userId: 'alice' as string | null, tools: [jq()], repository: REPO }
  const checkPrerequisites = vi.fn(async () => mac.tools)
  const save = vi.fn(async (_submission: HealthReportSubmission) => true)
  const reporter = createHealthReporter({
    userId: () => mac.userId,
    deviceId: () => 'this-mac',
    checkPrerequisites,
    facts: () => ({
      macosVersion: '26.0.1',
      appVersion: '0.156.0',
      skillFiles: [],
      skillsUpdate: null,
      repositories: [{ id: mac.repository, hasPath: true, folderExists: true }],
    }),
    save,
  })
  /** What connectivity-handlers does on the first 'ok'. */
  const signIn = (userId: string) => {
    mac.userId = userId
    reporter.markReady(reporter.beginSetup(userId))
  }
  /** What it does on 'unauthorized'. */
  const signOut = () => {
    mac.userId = null
    reporter.reset()
  }
  /** A finished check, and everything it caused. */
  const answer = async (over: Partial<HealthAnswer> = {}) => {
    reporter.onAnswer({ snapshot: SNAPSHOT, checkedAt: 1000, afterSetup: true, ...over })
    await reporter.refresh()
  }
  return { mac, reporter, checkPrerequisites, save, signIn, signOut, answer }
}

let error: ReturnType<typeof vi.spyOn>
beforeEach(() => { error = vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => { vi.restoreAllMocks() })

describe('createHealthReporter', () => {
  it('sends the first answer, addressed and dated by the check', async () => {
    const { save, signIn, answer } = setup()
    signIn('alice')
    await answer({ checkedAt: 1234 })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0]).toMatchObject({
      userId: 'alice',
      deviceId: 'this-mac',
      checkedAt: 1234,
      report: { appVersion: '0.156.0', gh: { signedIn: true }, tools: [{ id: 'jq', installed: true }] },
    })
  })

  it('sends nothing when nothing changed, however late the check', async () => {
    const { save, signIn, answer } = setup()
    signIn('alice')
    await answer({ checkedAt: 1000 })
    await answer({ checkedAt: 9000 })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('sends again when a tool went away, or a connection was lost', async () => {
    const { mac, save, signIn, answer } = setup()
    signIn('alice')
    await answer()
    mac.tools = [jq({ installed: false, version: null })]
    await answer()
    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[1][0].report.tools).toEqual([{ id: 'jq', installed: false, version: null, outdated: false }])
    await answer({ snapshot: { ...SNAPSHOT, gh: { ...SNAPSHOT.gh!, loggedIn: false, account: null } } })
    expect(save).toHaveBeenCalledTimes(3)
    expect(save.mock.calls[2][0].report.gh).toEqual({ signedIn: false })
  })

  it.each([
    ['refused by the database', async () => { throw new Error('permission denied') }, 1],
    ['not written (no network, no session)', async () => false, 0],
  ])('tries the same report again at the next check when it was %s', async (_why, failing, logged) => {
    const { save, signIn, answer } = setup()
    signIn('alice')
    save.mockImplementation(failing)
    // onAnswer and refresh are two attempts that may merge: only what follows is counted.
    await expect(answer()).resolves.toBeUndefined()
    expect(error.mock.calls.length > 0).toBe(logged === 1)
    save.mockClear()
    save.mockImplementation(async () => true)
    await answer()
    expect(save).toHaveBeenCalledTimes(1)
    await answer()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('swallows a check or a disk read that throws', async () => {
    const { checkPrerequisites, save, signIn, answer } = setup()
    signIn('alice')
    checkPrerequisites.mockImplementation(async () => { throw new Error('boom') })
    await expect(answer()).resolves.toBeUndefined()
    expect(save).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalled()
  })

  it('has nothing to say before a check has answered: a skills update alone sends nothing', async () => {
    const { reporter, save, signIn } = setup()
    signIn('alice')
    await reporter.refresh()
    expect(save).not.toHaveBeenCalled()
  })

  it('drops an answer that came signed out, or from a check started before the setup', async () => {
    const { save, signIn, answer } = setup()
    await answer()
    signIn('alice')
    await answer({ afterSetup: false })
    expect(save).not.toHaveBeenCalled()
    await answer()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('stays closed when the machine setup ends after a sign-out', async () => {
    const { mac, reporter, save, signOut, answer } = setup()
    const opening = reporter.beginSetup('alice')
    signOut()
    reporter.markReady(opening)
    mac.userId = 'alice'
    await answer()
    expect(save).not.toHaveBeenCalled()

    // Nor does a late one open the report of the account that signed in since.
    const bob = reporter.beginSetup('bob')
    mac.userId = 'bob'
    reporter.markReady(opening)
    await answer()
    expect(save).not.toHaveBeenCalled()
    reporter.markReady(bob)
    await answer()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('gives each account its own report, and nothing to one that is up to date', async () => {
    const { mac, save, signIn, signOut, answer } = setup()
    signIn('alice')
    await answer()
    signOut()
    mac.repository = 'bbbbbbbb-0000-4000-8000-000000000002'
    signIn('bob')
    await answer()
    expect(save.mock.calls.map(([s]) => [s.userId, s.report.repositories[0].id])).toEqual([
      ['alice', REPO],
      ['bob', 'bbbbbbbb-0000-4000-8000-000000000002'],
    ])
    signOut()
    mac.repository = REPO
    signIn('alice')
    await answer()
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('never uses the answer of one account for the next', async () => {
    const { reporter, save, signIn, signOut, answer } = setup()
    signIn('alice')
    await answer()
    signOut()
    signIn('bob')
    // The end of a skills update, before bob's own check has answered.
    await reporter.refresh()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('sends nothing when the session changed hands without a sign-out seen here', async () => {
    const { mac, save, signIn, answer } = setup()
    signIn('alice')
    mac.userId = 'bob'
    await answer()
    expect(save).not.toHaveBeenCalled()
  })

  it('gives up a report whose session closed while the tools were being checked', async () => {
    const { reporter, checkPrerequisites, save, signIn, signOut } = setup()
    const held = deferred<PrerequisiteStatus[]>()
    checkPrerequisites.mockImplementation(() => held.promise)
    signIn('alice')
    reporter.onAnswer({ snapshot: SNAPSHOT, checkedAt: 1, afterSetup: true })
    signOut()
    // The same account, back at once: still not the session this report began under.
    signIn('alice')
    held.resolve([jq()])
    await reporter.refresh()
    expect(save).not.toHaveBeenCalled()
  })

  it('serialises what comes at once: one in flight, then one more with the last state', async () => {
    const { mac, reporter, save, signIn } = setup()
    const held = deferred<boolean>()
    save.mockImplementationOnce(() => held.promise)
    signIn('alice')
    reporter.onAnswer({ snapshot: SNAPSHOT, checkedAt: 1, afterSetup: true })
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))

    mac.tools = [jq({ version: '1.8.0' })]
    void reporter.refresh()
    void reporter.refresh()
    const last = reporter.refresh()
    expect(save).toHaveBeenCalledTimes(1)
    held.resolve(true)
    await last
    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[1][0].report.tools[0].version).toBe('1.8.0')
  })
})

/** The two together, wired as setup-handlers and connectivity-handlers wire them. */
describe('with the background setup check', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  function launch() {
    const mac = setup()
    const runMcp = vi.fn(async () => ({ checkedAt: 1, ok: true, servers: [] }))
    const health = createHealthCheck({
      runMcp,
      runGh: async () => SNAPSHOT.gh!,
      servers: () => [],
      onAnswer: mac.reporter.onAnswer,
    })
    health.start()
    const online = (userId: string) => {
      mac.signIn(userId)
      health.afterMachineSetup()
    }
    return { ...mac, health, runMcp, online }
  }

  it('sends once after a launch that goes well', async () => {
    const { save, health, runMcp, online } = launch()
    online('alice')
    await vi.advanceTimersByTimeAsync(HEALTH_FALLBACK_MS)
    expect(runMcp).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledTimes(1)
    health.stop()
  })

  it('offline or signed out at launch: silent, then a fresh check sends as soon as it is not', async () => {
    const { save, health, runMcp, online } = launch()
    await vi.advanceTimersByTimeAsync(HEALTH_FALLBACK_MS)
    expect(runMcp).toHaveBeenCalledTimes(1)
    expect(save).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()

    online('alice')
    await vi.advanceTimersByTimeAsync(0)
    expect(runMcp).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenCalledTimes(1)
    health.stop()
  })
})
