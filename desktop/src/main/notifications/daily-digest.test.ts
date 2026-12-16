import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DailyDigestScheduler, msUntilNextDigest } from './daily-digest'
import { setLanguage } from '../i18n'

// The digest reads the org roster through the store; a stub stands in for Supabase so
// the counting can be checked on its own. Config is mocked only because importing the
// real module reaches for the disk.
const orgAgents = vi.hoisted(() => ({ rows: [] as { type?: string; status?: string; updatedAt?: string; prReviews?: { merged?: boolean }[] }[] }))
vi.mock('../store/Store', () => ({
  getStore: () => ({
    loadOrgAgents: async () => orgAgents.rows,
    loadOrgUsageStats: async () => ({ rows: [] }),
  }),
}))
vi.mock('../config/config', () => ({ readConfig: () => ({}) }))

// msUntilNextDigest is pure: given a fixed `now` it returns the number of ms
// until the next 9:00 local boundary. Passing a fixed Date keeps the tests
// deterministic without touching the system clock.
const DIGEST_HOUR = 9
const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** The local Date that lands `delay` ms after `now`. */
const landing = (now: Date, delay: number) => new Date(now.getTime() + delay)

describe('msUntilNextDigest', () => {
  it('returns the ms until 9:00 later the same day', () => {
    const now = new Date(2026, 6, 24, 8, 0, 0, 0) // 08:00 local
    expect(msUntilNextDigest(now)).toBe(HOUR_MS)
  })

  it('rolls to the next day when now is exactly 9:00', () => {
    const now = new Date(2026, 6, 24, 9, 0, 0, 0) // 09:00 local
    expect(msUntilNextDigest(now)).toBe(DAY_MS)
  })

  it('rolls to the next day when now is past 9:00', () => {
    const now = new Date(2026, 6, 24, 10, 30, 0, 0) // 10:30 local
    expect(msUntilNextDigest(now)).toBe(DAY_MS - 90 * 60 * 1000)
  })

  it('is always a positive delay', () => {
    for (const hour of [0, 8, 9, 10, 15, 23]) {
      const now = new Date(2026, 6, 24, hour, 17, 42, 500)
      expect(msUntilNextDigest(now)).toBeGreaterThan(0)
    }
  })

  it('always lands exactly on a 9:00:00.000 local boundary', () => {
    const nows = [
      new Date(2026, 6, 24, 0, 0, 0, 0),
      new Date(2026, 6, 24, 8, 59, 59, 500),
      new Date(2026, 6, 24, 9, 0, 0, 1),
      new Date(2026, 6, 24, 23, 59, 59, 999),
      // Month/day rollover: 09:30 on the last day of a month.
      new Date(2026, 6, 31, 9, 30, 0, 0),
    ]
    for (const now of nows) {
      const at = landing(now, msUntilNextDigest(now))
      expect(at.getHours()).toBe(DIGEST_HOUR)
      expect(at.getMinutes()).toBe(0)
      expect(at.getSeconds()).toBe(0)
      expect(at.getMilliseconds()).toBe(0)
    }
  })

  it('crosses a day boundary correctly at month end', () => {
    const now = new Date(2026, 6, 31, 9, 30, 0, 0) // 2026-07-31 09:30 local
    const at = landing(now, msUntilNextDigest(now))
    expect(at.getDate()).toBe(1)
    expect(at.getMonth()).toBe(7) // August
    expect(at.getHours()).toBe(DIGEST_HOUR)
  })
})

describe('DailyDigestScheduler ticket count', () => {
  // composeSummary is private: the scheduler only exposes it through a 9:00 timer.
  const compose = () =>
    (new DailyDigestScheduler(() => {}) as unknown as { composeSummary(): Promise<string | null> }).composeSummary()
  const recent = () => new Date(Date.now() - HOUR_MS).toISOString()

  beforeEach(() => {
    setLanguage('en')
    orgAgents.rows = []
  })

  it('counts a `done` agent as a ticket moved to Done', async () => {
    orgAgents.rows = [{ status: 'done', updatedAt: recent() }]
    expect(await compose()).toBe('Yesterday your team moved 1 ticket to Done.')
  })

  it('still counts the `PR merged` that sessions finished before `done` carry', async () => {
    orgAgents.rows = [
      { status: 'done', updatedAt: recent() },
      { status: 'PR merged', updatedAt: recent() },
      { status: 'in review', updatedAt: recent() },
    ]
    expect(await compose()).toBe('Yesterday your team moved 2 tickets to Done.')
  })

  it('counts a merged PR once, on its author, however many sessions reviewed it', async () => {
    const merged = { updatedAt: recent(), prReviews: [{ merged: true }] }
    orgAgents.rows = [{ ...merged, type: 'coder' }, { ...merged, type: 'reviewer', status: 'reviewed' }]
    expect(await compose()).toBe('Yesterday your team shipped 1 PR.')
  })
})
