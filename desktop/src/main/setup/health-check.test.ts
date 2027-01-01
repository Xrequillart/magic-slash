import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { GhCliStatus, McpHealthReport } from '../../types'
import { createHealthCheck, HEALTH_FALLBACK_MS, HEALTH_TICK_MS, HEALTH_TTL_MS, type HealthAnswer } from './health-check'

const REPORT: McpHealthReport = { checkedAt: 1, ok: true, servers: [{ name: 'atlassian', source: 'claude-code', target: 'https://mcp.atlassian.com/v2/mcp', state: 'needs-auth' }] }
const GH: GhCliStatus = { checkedAt: 1, installed: true, version: '2.62.0', loggedIn: true, account: 'octocat' }

/** A promise to resolve by hand, to hold a run in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

function setup(over: { runMcp?: () => Promise<McpHealthReport>; runGh?: () => Promise<GhCliStatus>; now?: () => number; onAnswer?: (answer: HealthAnswer) => void } = {}) {
  const runMcp = vi.fn(over.runMcp ?? (async () => REPORT))
  const runGh = vi.fn(over.runGh ?? (async () => GH))
  const health = createHealthCheck({
    runMcp,
    runGh,
    servers: () => [],
    now: over.now,
    onAnswer: over.onAnswer,
  })
  return { health, runMcp, runGh }
}

describe('createHealthCheck', () => {
  it('never runs twice at once: a second Check joins the run in flight', async () => {
    const held = deferred<McpHealthReport>()
    const { health, runMcp } = setup({ runMcp: () => held.promise })
    const first = health.checkNow()
    const second = health.checkNow()
    expect(runMcp).toHaveBeenCalledTimes(1)
    held.resolve(REPORT)
    const [a, b] = await Promise.all([first, second])
    expect(a).toEqual(b)
    expect(runMcp).toHaveBeenCalledTimes(1)
  })

  it('keeps the last answer', async () => {
    const { health } = setup()
    expect(health.current()).toEqual({ mcp: { servers: [], report: null }, gh: null })
    await health.checkNow()
    expect(health.current()).toEqual({ mcp: { servers: [], report: REPORT }, gh: GH })
  })

  it('turns a runner that throws into a failed answer, and keeps going', async () => {
    const { health, runMcp } = setup({
      runMcp: async () => { throw new Error('boom') },
      runGh: async () => { throw new Error('boom') },
    })
    const snapshot = await health.checkNow()
    expect(snapshot.mcp?.report).toMatchObject({ ok: false, servers: [] })
    expect(snapshot.gh).toMatchObject({ checkFailed: true })
    // The next run is not stuck behind the failed one.
    runMcp.mockImplementation(async () => REPORT)
    expect((await health.checkNow()).mcp?.report).toEqual(REPORT)
  })

  it('hands over each finished run, dated, and survives a listener that throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onAnswer = vi.fn((_answer: HealthAnswer) => { throw new Error('boom') })
    const { health } = setup({ now: () => 42, onAnswer })
    expect(await health.checkNow()).toEqual({ mcp: { servers: [], report: REPORT }, gh: GH })
    await health.checkNow()
    expect(onAnswer).toHaveBeenCalledTimes(2)
    expect(onAnswer).toHaveBeenLastCalledWith({ snapshot: health.current(), checkedAt: 42, afterSetup: false })
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })

  it('does over a run the machine setup caught in flight, after it and not beside it', async () => {
    const held = [deferred<McpHealthReport>(), deferred<McpHealthReport>()]
    const answers: boolean[] = []
    let runs = 0
    const { health, runMcp } = setup({ runMcp: () => held[runs++].promise, onAnswer: (a) => answers.push(a.afterSetup) })
    const first = health.checkNow()
    health.afterMachineSetup()
    // Twice: one fresh run is enough for both.
    health.afterMachineSetup()
    expect(runMcp).toHaveBeenCalledTimes(1)
    held[0].resolve(REPORT)
    await first
    expect(answers).toEqual([false])
    await vi.waitFor(() => expect(runMcp).toHaveBeenCalledTimes(2))
    held[1].resolve(REPORT)
    await vi.waitFor(() => expect(answers).toEqual([false, true]))
    expect(runMcp).toHaveBeenCalledTimes(2)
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
      // A second machine setup (a sign-in after a sign-out) asks again: the last answer
      // was read against the other account's integrations.
      health.afterMachineSetup()
      await vi.advanceTimersByTimeAsync(0)
      expect(runMcp).toHaveBeenCalledTimes(2)
      health.stop()
    })

    it('runs again when the machine setup comes after the fallback, whatever the age of that run', async () => {
      const onAnswer = vi.fn()
      const { health, runMcp } = setup({ now: () => Date.now(), onAnswer })
      health.start()
      await vi.advanceTimersByTimeAsync(HEALTH_FALLBACK_MS)
      expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ afterSetup: false }))
      health.afterMachineSetup()
      await vi.advanceTimersByTimeAsync(0)
      expect(runMcp).toHaveBeenCalledTimes(2)
      expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ afterSetup: true }))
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
