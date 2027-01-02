import { describe, expect, it } from 'vitest'
import { toAgent, toInvitation, toMachineHealth, toRepository, toSkillRun, toUser, toUserProfile } from './rows'

const NOW = Date.parse('2026-12-31T12:00:00Z')

const invitation = {
  id: 'i1', email: 'a@acme.io', role: 'user', status: 'pending', invited_by_email: null,
  expires_at: '2027-01-02T00:00:00Z', accepted_at: null, created_at: '2026-12-20T00:00:00Z',
}

describe('back-office rows', () => {
  it('renames the columns', () => {
    const user = toUser({ user_id: 'u1', latest_app_version: '0.155.2', active_agent_count: 3, org_names: ['Acme'] })
    expect(user).toMatchObject({ userId: 'u1', latestAppVersion: '0.155.2', activeAgentCount: 3, orgNames: ['Acme'] })
  })

  it('turns a missing list into an empty one', () => {
    expect(toUser({ org_names: null }).orgNames).toEqual([])
    expect(toAgent({ repo_names: null }).repoNames).toEqual([])
    expect(toRepository({ keywords: null }).keywords).toEqual([])
  })

  it('never reads an unknown folder as bound', () => {
    expect(toRepository({}).hasPath).toBe(false)
    expect(toRepository({ has_path: true }).hasPath).toBe(true)
  })

  it('keeps a false setting apart from one nobody chose', () => {
    const { settings } = toUserProfile({ user_id: 'u1', usage_logs_enabled: false, pr_reviews_poll_interval_ms: 30000 })
    expect(settings.usageLogsEnabled).toBe(false)
    expect(settings.prReviewsPollIntervalMs).toBe(30000)
    expect(settings.theme).toBeNull()
  })

  it('leaves the settings out of the identity', () => {
    expect(Object.keys(toUserProfile({ user_id: 'u1', theme: 'dark' })).sort())
      .toEqual(['createdAt', 'email', 'lastSignInAt', 'name', 'role', 'settings', 'userId'])
  })

  it('keeps a skill run with no outcome apart from one that succeeded', () => {
    expect(toSkillRun({ skill: 'magic-pr', occurred_at: '2026-12-30T00:00:00Z', ended_at: null, outcome: null }))
      .toEqual({ skill: 'magic-pr', occurredAt: '2026-12-30T00:00:00Z', endedAt: null, outcome: null })
  })

  it('reads a report it does not recognise as unknown, without failing', () => {
    const unknown = {
      macosVersion: null, appVersion: null, tools: [], gh: { signedIn: null },
      mcp: { registryReadable: false, checkOk: null, servers: [] },
      skillsUpdate: { finished: false, error: null }, skills: [], repositories: [],
    }
    for (const report of [{}, null, { tools: 'node', gh: [], mcp: 1, skills: [null, 'magic-pr'] }]) {
      expect(toMachineHealth({ device_id: 'd1', report }).report).toEqual(unknown)
    }
    const skills = [{ name: 'magic-pr', installed: true, version: '0.156.0', error: null }]
    expect(toMachineHealth({ report: { appVersion: '0.156.0', skills } }).report)
      .toMatchObject({ appVersion: '0.156.0', skills })
  })

  it('reads a version that is no text as unknown, since comparing it would throw', () => {
    const report = { appVersion: 156, tools: [{ id: 'node', version: 22 }], skills: [{ name: 'magic-pr', version: 155 }] }
    expect(toMachineHealth({ report }).report).toMatchObject({
      appVersion: null, tools: [{ id: 'node', version: null }], skills: [{ name: 'magic-pr', version: null }],
    })
  })

  it('reads a pending invitation past its date as expired, and no other', () => {
    expect(toInvitation(invitation, NOW).status).toBe('pending')
    const past = '2026-12-30T00:00:00Z'
    expect(toInvitation({ ...invitation, expires_at: past }, NOW).status).toBe('expired')
    expect(toInvitation({ ...invitation, status: 'accepted', expires_at: past }, NOW).status).toBe('accepted')
  })
})
