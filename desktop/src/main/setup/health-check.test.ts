import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { GhCliStatus, McpHealthReport, SetupHealthSnapshot } from '../../types'
import { createHealthCheck, HEALTH_FALLBACK_MS, HEALTH_TICK_MS, HEALTH_TTL_MS } from './health-check'

const REPORT: McpHealthReport = { checkedAt: 1, ok: true, servers: [{ name: 'atlassian', source: 'claude-code', target: 'https://mcp.atlassian.com/v2/mcp', state: 'needs-auth' }] }
const GH: GhCliStatus = { checkedAt: 1, installed: true, version: '2.62.0', loggedIn: true, account: 'octocat' }

/** A promise to resolve by hand, to hold a run in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

function setup(over: { runMcp?: () => Promise<McpHealthReport>; runGh?: () => Promise<GhCliStatus>; now?: () => number } = {}) {
  let clock = 1_000_000
  const sent: SetupHealthSnapshot[] = []
  const runMcp = vi.fn(over.runMcp ?? (async () => REPORT))
  const runGh = vi.fn(over.runGh ?? (async () => GH))
  const health = createHealthCheck({
    runMcp,
    runGh,
    servers: () => [],
    send: (snapshot) => sent.push(snapshot),
    now: over.now ?? (() => clock),
  })
  return { health, runMcp, runGh, sent, advance: (ms: number) => { clock += ms } }
}

describe('createHealthCheck', () => {
  it('never runs twice at once: a second call joins the run in flight, forced or not', async () => {
    const held = deferred<McpHealthReport>()
    const { health, runMcp } = setup({ runMcp: () => held.promise })
    const first = health.ensureFresh()
    const second = health.checkNow()
    const third = health.ensureFresh()
    expect(runMcp).toHaveBeenCalledTimes(1)
    expect(health.current().running).toBe(true)
    held.resolve(REPORT)
    const [a, b, c] = await Promise.all([first, second, third])
    expect(a).toEqual(b)
    expect(b).toEqual(c)
    expect(a.running).toBe(false)
    expect(runMcp).toHaveBeenCalledTimes(1)
  })

  it('does not run again within 30 minutes unless forced', async () => {
    const { health, runMcp, advance } = setup()
    await health.ensureFresh()
    advance(HEALTH_TTL_MS - 1)
    await health.ensureFresh()
    expect(runMcp).toHaveBeenCalledTimes(1)
    await health.checkNow()
    expect(runMcp).toHaveBeenCalledTimes(2)
    advance(HEALTH_TTL_MS)
    await health.ensureFresh()
    expect(runMcp).toHaveBeenCalledTimes(3)
  })

  it('pushes a running snapshot, then the answer', async () => {
    const { health, sent } = setup()
    await health.checkNow()
    expect(sent.map((s) => s.running)).toEqual([true, false])
    expect(sent[1]).toMatchObject({ checkedAt: 1_000_000, gh: GH, mcp: { report: REPORT } })
  })

  it('flags a push after a repair, without rerunning, so the renderer reads the setup again', async () => {
    const { health, runMcp, sent } = setup()
    await health.checkNow()
    health.push({ setupChanged: true })
    health.push()
    expect(runMcp).toHaveBeenCalledTimes(1)
    expect(sent[2]).toMatchObject({ checkedAt: 1_000_000, setupChanged: true })
    expect(sent[3].setupChanged).toBeUndefined()
  })

  it('turns a runner that throws into a failed answer, and keeps going', async () => {
    const { health, runMcp } = setup({
      runMcp: async () => { throw new Error('boom') },
      runGh: async () => { throw new Error('boom') },
    })
    const snapshot = await health.checkNow()
    expect(snapshot.mcp?.report).toMatchObject({ ok: false, servers: [] })
    expect(snapshot.gh).toMatchObject({ checkFailed: true })
    expect(snapshot.running).toBe(false)
    // The next run is not stuck behind the failed one.
    runMcp.mockImplementation(async () => REPORT)
    expect((await health.checkNow()).mcp?.report).toEqual(REPORT)
  })

  it('swallows a send that throws: a closed window is not a failed check', async () => {
    const health = createHealthCheck({
      runMcp: async () => REPORT,
      runGh: async () => GH,
      servers: () => [],
      send: () => { throw new Error('window gone') },
    })
    await expect(health.checkNow()).resolves.toMatchObject({ gh: GH })
  })

  describe('the schedule', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it('runs once after the machine setup, and the fallback then stays quiet', async () => {
      const { health, runMcp } = setup()
      health.start({ fallbackMs: 10_000, intervalMs: HEALTH_TTL_MS })
      health.afterMachineSetup()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(runMcp).toHaveBeenCalledTimes(1)
      // A second machine setup (a sign-in after a sign-out) pushes, it does not rerun.
      health.afterMachineSetup()
      await vi.advanceTimersByTimeAsync(0)
      expect(runMcp).toHaveBeenCalledTimes(1)
      health.stop()
    })

    it('runs from the fallback when the machine setup never comes', async () => {
      const { health, runMcp } = setup()
      health.start({ fallbackMs: 10_000, intervalMs: HEALTH_TTL_MS })
      await vi.advanceTimersByTimeAsync(9_999)
      expect(runMcp).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(runMcp).toHaveBeenCalledTimes(1)
      health.stop()
    })

    const MIN = 60 * 1000
    /** The clock is the fake timers' Date.now, so time and timers move together. */
    const scheduled = () => setup({ now: () => Date.now() })

    it('runs about every 30 minutes, not forced: a user run in between pushes the next one back', async () => {
      const { health, runMcp } = scheduled()
      health.start()
      health.afterMachineSetup()
      await vi.advanceTimersByTimeAsync(0)
      expect(runMcp).toHaveBeenCalledTimes(1)
      // The user's Check, at 20 minutes.
      await vi.advanceTimersByTimeAsync(20 * MIN)
      await health.checkNow()
      expect(runMcp).toHaveBeenCalledTimes(2)
      // At 35 minutes the last answer is only 15 minutes old: no background run.
      await vi.advanceTimersByTimeAsync(15 * MIN)
      expect(runMcp).toHaveBeenCalledTimes(2)
      // 30 minutes after the Check (50), not before: the tick at 50 runs.
      await vi.advanceTimersByTimeAsync(15 * MIN - 1)
      expect(runMcp).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(1)
      expect(runMcp).toHaveBeenCalledTimes(3)
      health.stop()
    })

    it('does not drift to an hour: a first run from the fallback is followed 30 to 35 minutes later', async () => {
      const { health, runMcp } = scheduled()
      health.start()
      await vi.advanceTimersByTimeAsync(HEALTH_FALLBACK_MS)
      expect(runMcp).toHaveBeenCalledTimes(1)
      // Never before 30 minutes after that first run.
      await vi.advanceTimersByTimeAsync(HEALTH_TTL_MS - 1)
      expect(runMcp).toHaveBeenCalledTimes(1)
      // At most one tick later: the second run, long before the 60-minute mark.
      await vi.advanceTimersByTimeAsync(HEALTH_TICK_MS)
      expect(runMcp).toHaveBeenCalledTimes(2)
      // And the third, again 30 to 35 minutes on, never twice within 30 minutes.
      await vi.advanceTimersByTimeAsync(HEALTH_TTL_MS - HEALTH_TICK_MS)
      expect(runMcp).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(2 * HEALTH_TICK_MS)
      expect(runMcp).toHaveBeenCalledTimes(3)
      health.stop()
    })

    it('stops', async () => {
      const { health, runMcp } = setup()
      health.start({ fallbackMs: 10_000, intervalMs: HEALTH_TTL_MS })
      health.stop()
      await vi.advanceTimersByTimeAsync(HEALTH_TTL_MS * 2)
      expect(runMcp).not.toHaveBeenCalled()
    })
  })
})
