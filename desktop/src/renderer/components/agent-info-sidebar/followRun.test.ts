import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TerminalState } from '../../../types'
import { followRun, REST_MS, START_MS } from './followRun'

function follow(initial: TerminalState) {
  let state: TerminalState | null = initial
  let listener: (() => void) | undefined
  const onEnd = vi.fn()
  followRun({
    read: () => state,
    subscribe: (next) => {
      listener = next
      return () => { listener = undefined }
    },
    onEnd,
  })
  return { onEnd, go: (next: TerminalState | null) => { state = next; listener?.() }, listening: () => listener !== undefined }
}

describe('followRun', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('ends once the agent has worked and come to rest, and stops listening', () => {
    const run = follow('idle')
    run.go('working')
    vi.advanceTimersByTime(10 * 60_000)
    expect(run.onEnd).not.toHaveBeenCalled()
    run.go('completed')
    vi.advanceTimersByTime(REST_MS)
    expect(run.onEnd).toHaveBeenCalledTimes(1)
    expect(run.listening()).toBe(false)
  })

  it('goes on while the agent waits for an answer', () => {
    const run = follow('working')
    run.go('waiting')
    vi.advanceTimersByTime(10 * 60_000)
    expect(run.onEnd).not.toHaveBeenCalled()
  })

  it('does not take the end of the turn before for its own', () => {
    const run = follow('working')
    run.go('completed')
    vi.advanceTimersByTime(REST_MS - 1)
    run.go('working')
    vi.advanceTimersByTime(60_000)
    expect(run.onEnd).not.toHaveBeenCalled()
  })

  it('is not cut short by other changes while it waits for the agent to start', () => {
    const run = follow('idle')
    vi.advanceTimersByTime(START_MS - 1)
    run.go('idle')
    expect(run.onEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(run.onEnd).toHaveBeenCalledTimes(1)
  })

  it('ends at once when the agent is closed', () => {
    const run = follow('working')
    run.go(null)
    expect(run.onEnd).toHaveBeenCalledTimes(1)
  })
})
