import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrgAgent, OrgAgentChange } from '../../types'
import { setLanguage } from '../i18n'

const h = vi.hoisted(() => ({
  roster: [] as unknown[],
  emit: null as ((change: unknown) => void) | null,
}))
vi.mock('../cloud/realtime', () => ({
  addOrgAgentChangeListener: (listener: (change: unknown) => void) => {
    h.emit = listener
    return () => undefined
  },
}))
vi.mock('../config/config', () => ({ readConfig: () => ({}) }))
vi.mock('../cloud/session-store', () => ({ loadSession: () => ({ user: { id: 'me' } }) }))
vi.mock('../store/Store', () => ({ getStore: () => ({ loadOrgAgents: async () => h.roster }) }))

import { setupReengagementNotifications } from './reengagement'

const agent = (over: Partial<OrgAgent>): OrgAgent =>
  ({ id: 'x', ownerId: 'me', orgId: null, name: 'Claude 1', repositories: [], ...over })

/** Emits one change on a roster already seeded, and returns how many notifications it made. */
async function notified(roster: OrgAgent[], changed: OrgAgent): Promise<number> {
  h.roster = roster
  const show = vi.fn()
  setupReengagementNotifications(show)
  await Promise.resolve()
  await Promise.resolve()
  h.emit!({ eventType: 'UPDATE', id: changed.id, agent: changed } satisfies OrgAgentChange)
  return show.mock.calls.length
}

describe('re-engagement and reviewer sessions', () => {
  beforeEach(() => setLanguage('en'))

  const asked = [{ repo: '/api', prUrl: 'https://github.com/acme/api/pull/527', status: 'changes-requested' as const }]

  it('tells the author their PR needs changes, never the one who asked for them', async () => {
    expect(await notified([], agent({ type: 'coder', prReviews: asked }))).toBe(1)
    expect(await notified([], agent({ type: 'reviewer', prReviews: asked }))).toBe(0)
  })

  it('reads a review as nobody picking the ticket up, on either side', async () => {
    const mine = agent({ id: 'mine', ticketId: 'PAY-88' })
    const theirs = agent({ id: 'theirs', ownerId: 'paul', ticketId: 'PAY-88' })
    expect(await notified([mine], theirs)).toBe(1)
    expect(await notified([mine], { ...theirs, type: 'reviewer' })).toBe(0)
    expect(await notified([{ ...mine, type: 'reviewer' }], theirs)).toBe(0)
  })
})
