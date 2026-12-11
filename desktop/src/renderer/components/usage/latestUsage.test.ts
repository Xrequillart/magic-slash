import { describe, it, expect } from 'vitest'
import type { TerminalUsage } from '../../../types'
import { latestUsage } from './latestUsage'

const agent = (usage?: TerminalUsage) => ({ metadata: usage ? { usage } : undefined })

describe('latestUsage', () => {
  it('is undefined before any agent has reported', () => {
    expect(latestUsage([])).toBeUndefined()
    expect(latestUsage([agent(), agent()])).toBeUndefined()
  })

  it('skips a report that carries no plan limit', () => {
    expect(latestUsage([agent({ costUsd: 1, updatedAt: 10 })])).toBeUndefined()
  })

  it('takes the most recent report that carries one, whichever agent sent it', () => {
    const older = { fiveHourPercent: 10, updatedAt: 100 }
    const newer = { sevenDayPercent: 40, updatedAt: 200 }
    const newestWithout = { contextPercent: 50, updatedAt: 300 }
    expect(latestUsage([agent(older), agent(newestWithout), agent(newer)])).toBe(newer)
  })

  it('returns the stored object itself, so a selector built on it is stable', () => {
    const usage = { fiveHourPercent: 10, updatedAt: 1 }
    const terminals = [agent(usage)]
    expect(latestUsage(terminals)).toBe(latestUsage(terminals))
    expect(latestUsage(terminals)).toBe(usage)
  })

  it('keeps the first of two reports with no timestamp', () => {
    const first = { fiveHourPercent: 10 }
    expect(latestUsage([agent(first), agent({ fiveHourPercent: 20 })])).toBe(first)
  })
})
