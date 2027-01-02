import { describe, expect, it } from 'vitest'
import type { MachineHealthReport } from '../types'
import { SKILLS } from '../workflow/skills'
import { listFindings, type Finding } from './diagnosis'
import { QUIET_DAYS } from './rollups'
import { toMachineHealth, toUserProfile } from './rows'
import type { AdminInstallation, AdminRepository, AdminUserRecord } from './types'

const NOW = Date.parse('2027-01-02T12:00:00Z')
const TODAY = '2027-01-02T08:00:00Z'
const daysAgo = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString()

/** A healthy Mac, with the nulls one has: no path, and a Slack nobody connected. */
function report(over: Partial<MachineHealthReport> = {}): MachineHealthReport {
  return {
    macosVersion: '26.0.1',
    appVersion: '0.156.0',
    tools: [
      { id: 'claude', installed: true, version: '2.1.0', outdated: false },
      { id: 'gh', installed: false, version: null, outdated: false },
      { id: 'git', installed: true, version: '2.39.3', outdated: false },
      { id: 'jq', installed: true, version: '1.7.1', outdated: false },
      { id: 'node', installed: true, version: '22.11.0', outdated: false },
    ],
    gh: { signedIn: false },
    mcp: {
      registryReadable: true,
      checkOk: true,
      servers: [
        { id: 'atlassian', registration: 'configured', health: 'connected' },
        { id: 'github', registration: 'legacy', health: 'connected' },
        { id: 'slack', registration: 'missing', health: null },
      ],
    },
    skillsUpdate: { finished: true, error: null },
    skills: [...SKILLS].sort().map((name) => ({ name, installed: true, version: '0.156.0', error: null })),
    repositories: [{ id: 'r1', hasPath: true, folderExists: true }],
    ...over,
  }
}

const mac = (over: Partial<AdminInstallation> = {}): AdminInstallation => ({
  userId: 'u1', email: null, deviceId: 'd1', deviceName: 'Studio', appVersion: '0.156.0', platform: 'darwin',
  arch: 'arm64', lastSeenAt: TODAY, appVersionUpdatedAt: null, ...over,
})

const health = (of: MachineHealthReport | null = report(), deviceId = 'd1', checkedAt = TODAY) =>
  toMachineHealth({ user_id: 'u1', device_id: deviceId, checked_at: checkedAt, report: of })

const repository = (id: string, name: string): AdminRepository =>
  ({ id, name, orgId: null, orgName: null, keywords: [], hasPath: true, createdAt: null })

function record(over: Partial<AdminUserRecord> = {}): AdminUserRecord {
  return {
    profile: toUserProfile({ user_id: 'u1' }), installations: [mac()], orgs: [], agents: [],
    repositories: [repository('r1', 'magic-slash')], machineHealth: [health()], skillRuns: [], ...over,
  }
}

const diagnose = (over: Partial<AdminUserRecord> = {}, released: string | null = '0.156.0') =>
  listFindings(record(over), { released, now: NOW, lang: 'en' })

const ofReport = (over: Partial<MachineHealthReport>) => diagnose({ machineHealth: [health(report(over))] })

const servers = (github: Partial<MachineHealthReport['mcp']['servers'][number]>) => ({
  registryReadable: true, checkOk: true,
  servers: [{ id: 'github' as const, registration: 'configured' as const, health: 'connected' as const, ...github }],
})

/** The one finding there is, without its fix, which has its own test. */
function only(findings: Finding[]) {
  expect(findings).toHaveLength(1)
  const { fix: _fix, ...rest } = findings[0]
  return rest
}

describe('listFindings', () => {
  it('finds nothing on a healthy Mac', () => {
    expect(diagnose()).toEqual([])
    expect(diagnose({ skillRuns: [
      { skill: 'magic-pr', occurredAt: TODAY, endedAt: TODAY, outcome: 'success' },
      { skill: 'magic-start', occurredAt: TODAY, endedAt: null, outcome: null },
      { skill: 'magic-done', occurredAt: TODAY, endedAt: TODAY, outcome: 'cancelled' },
    ] })).toEqual([])
  })

  describe('a skill the report leaves out', () => {
    const skills = report().skills.filter((skill) => skill.name !== 'magic-pr')

    it('is not checked when the app is up to date', () => {
      expect(only(ofReport({ skills }))).toMatchObject({ kind: 'notChecked', sentence: 'Not checked on Studio: skills.' })
    })

    it('is nothing more than an app that is behind, which may predate it', () => {
      expect(only(diagnose({ machineHealth: [health(report({ skills }))] }, '0.157.0')))
        .toMatchObject({ kind: 'appBehind' })
    })
  })

  describe('blocking', () => {
    it('a required tool is missing, and an optional one is not one', () => {
      const tools = report().tools.map((tool) => (tool.id === 'jq' ? { ...tool, installed: false, version: null } : tool))
      expect(only(ofReport({ tools }))).toEqual({
        kind: 'toolMissing', severity: 'blocking', deviceId: 'd1',
        sentence: 'Not installed on Studio: jq. The skills cannot run without it.',
      })
    })

    it('a required tool is too old', () => {
      const tools = report().tools.map((tool) => (tool.id === 'node' ? { ...tool, version: '18.2.0', outdated: true } : tool))
      expect(only(ofReport({ tools }))).toMatchObject({
        kind: 'toolOutdated', severity: 'blocking',
        sentence: 'Node.js is too old on Studio: 18.2.0, and 20 or later is required.',
      })
    })

    it('skills are missing, in one finding', () => {
      const skills = report().skills.map((skill) =>
        skill.name === 'magic-pr' || skill.name === 'magic-done' ? { ...skill, installed: false, version: null } : skill)
      expect(only(ofReport({ skills }))).toMatchObject({
        kind: 'skillMissing', severity: 'blocking', sentence: 'Missing skills on Studio: magic-done, magic-pr.',
      })
    })

    it.each([
      [{ registration: 'missing', health: null }, 'its MCP server is not configured'],
      [{ health: 'needs-auth' }, 'nobody is signed in'],
      [{ health: 'failed' }, 'its MCP server does not answer'],
    ] as const)('GitHub is not connected: %o', (state, why) => {
      expect(only(ofReport({ mcp: servers(state) }))).toMatchObject({
        kind: 'notConnected', severity: 'blocking', sentence: `GitHub is not connected on Studio: ${why}.`,
      })
    })

    it('Jira is not connected, unless the integration is off', () => {
      const mcp = report().mcp
      const signedOut = { ...mcp, servers: mcp.servers.map((s) => (s.id === 'atlassian' ? { ...s, health: 'needs-auth' as const } : s)) }
      const machineHealth = [health(report({ mcp: signedOut }))]
      expect(only(diagnose({ machineHealth })).sentence).toBe('Jira is not connected on Studio: nobody is signed in.')
      const off = toUserProfile({ user_id: 'u1', atlassian_integration_enabled: false })
      expect(diagnose({ machineHealth, profile: off })).toEqual([])
      // Left out of the list: it was off on that Mac.
      expect(ofReport({ mcp: servers({}) })).toEqual([])
    })
  })

  describe('warning', () => {
    it('the app is behind the latest release', () => {
      expect(only(diagnose({}, '0.157.0'))).toMatchObject({
        kind: 'appBehind', severity: 'warning',
        sentence: 'The app is behind on Studio: 0.156.0, and the latest is 0.157.0.',
      })
    })

    it('a skill is not at the version of the app that reported it', () => {
      const skills = report().skills.map((skill) => (skill.name === 'magic-pr' ? { ...skill, version: '0.155.0' } : skill))
      expect(only(ofReport({ skills }))).toMatchObject({
        kind: 'skillVersion', severity: 'warning',
        sentence: 'Skills not at the app’s version (0.156.0) on Studio: magic-pr 0.155.0.',
      })
      // The installation moved on before the next report: no skill is at fault for that.
      expect(diagnose({ installations: [mac({ appVersion: '0.157.0' })] })).toEqual([])
    })

    it('the last skills update reported errors, each cause once', () => {
      expect(only(ofReport({ skillsUpdate: { finished: true, error: 'network' } }))).toMatchObject({
        kind: 'skillsUpdate', severity: 'warning',
        sentence: 'The last skills update reported errors on Studio: no network.',
      })
      const skills = report().skills.map((skill, i) => ({ ...skill, error: i < 2 ? ('disk' as const) : null }))
      expect(only(ofReport({ skills })).sentence)
        .toBe('The last skills update reported errors on Studio: could not write to the disk.')
    })

    it('the last run of a skill failed, on no Mac in particular', () => {
      const skillRuns = [{ skill: 'magic-pr', occurredAt: '2026-12-30T12:00:00Z', endedAt: TODAY, outcome: 'failed' as const }]
      const finding = only(diagnose({ skillRuns }))
      expect(finding).toMatchObject({ kind: 'skillFailed', severity: 'warning', deviceId: null })
      expect(finding.sentence).toMatch(/^The last run of magic-pr failed, on .*2026\.$/)
    })

    it('a repository has no folder on this Mac, or its folder is gone', () => {
      expect(only(ofReport({ repositories: [{ id: 'r1', hasPath: false, folderExists: null }] }))).toMatchObject({
        kind: 'repoUnbound', severity: 'warning', sentence: 'Repositories with no folder on Studio: magic-slash.',
      })
      expect(only(ofReport({ repositories: [{ id: 'r1', hasPath: true, folderExists: false }] }))).toMatchObject({
        kind: 'repoFolderGone', severity: 'warning', sentence: 'Repositories whose folder is not on Studio: magic-slash.',
      })
    })

    it('says nothing of a repository the person no longer has', () => {
      const repositories = [...report().repositories, { id: 'left', hasPath: true, folderExists: false }]
      expect(ofReport({ repositories })).toEqual([])
    })
  })

  describe('info', () => {
    it('a Mac never sent a report: what the installation knows is still read', () => {
      const findings = diagnose({ machineHealth: [], installations: [mac({ appVersion: '0.140.0' })] })
      expect(findings.map((f) => [f.kind, f.severity])).toEqual([['appBehind', 'warning'], ['noReport', 'info']])
      expect(findings[1].sentence).toContain('No health report from Studio: its app (0.140.0)')
    })

    it('the report is old, from the day after the limit', () => {
      const at = (days: number) => diagnose({ machineHealth: [health(report(), 'd1', daysAgo(days))] })
      expect(at(QUIET_DAYS)).toEqual([])
      expect(only(at(QUIET_DAYS + 1))).toMatchObject({ kind: 'reportOld', severity: 'info' })
    })

    it('an account with no Mac at all is not a healthy one', () => {
      expect(only(diagnose({ machineHealth: [], installations: [] }))).toMatchObject({ kind: 'noMac', severity: 'info', deviceId: null })
    })
  })

  describe('a missing answer', () => {
    it('is said, for everything an empty report does not answer', () => {
      const finding = only(diagnose({ machineHealth: [health(null)] }))
      expect(finding).toMatchObject({ kind: 'notChecked', severity: 'info' })
      expect(finding.sentence).toBe('Not checked on Studio: Claude Code, Node.js, Git, jq, GitHub, Jira, skills, '
        + 'last skills update, repository folders.')
    })

    it.each([
      ['a tool', { tools: report().tools.map((tool) => (tool.id === 'git' ? { ...tool, installed: null, outdated: null } : tool)) }, 'Git'],
      ['the age of Node.js', { tools: report().tools.map((tool) => (tool.id === 'node' ? { ...tool, version: null, outdated: null } : tool)) }, 'Node.js'],
      ['a connection', { mcp: servers({ health: 'unknown' }) }, 'GitHub'],
      ['a skill', { skills: report().skills.map((skill, i) => (i === 0 ? { ...skill, installed: null, version: null } : skill)) }, 'skills'],
      ['the version of a skill', { skills: report().skills.map((skill, i) => (i === 0 ? { ...skill, version: null } : skill)) }, 'skill versions'],
      ['the skills update', { skillsUpdate: { finished: false, error: null } }, 'last skills update'],
      ['a folder', { repositories: [{ id: 'r1', hasPath: true, folderExists: null }] }, 'repository folders'],
      ['a repository left out', { repositories: [] }, 'repository folders'],
    ] as [string, Partial<MachineHealthReport>, string][])('is said for %s', (_what, over, name) => {
      expect(only(ofReport(over)).sentence).toBe(`Not checked on Studio: ${name}.`)
    })

    it('is said when the latest release is not known', () => {
      expect(only(diagnose({}, null)).sentence).toBe('Not checked on Studio: whether the app is up to date.')
    })
  })

  describe('several Macs', () => {
    const broken = report({ repositories: [{ id: 'r1', hasPath: true, folderExists: false }] })

    it('names the Mac each finding is about, the one used last first', () => {
      const findings = diagnose({
        installations: [mac({ lastSeenAt: daysAgo(3) }), mac({ deviceId: 'd2', deviceName: 'Air' })],
        machineHealth: [health(broken), health(broken, 'd2')],
      })
      expect(findings.map((f) => [f.deviceId, f.sentence])).toEqual([
        ['d2', 'Repositories whose folder is not on Air: magic-slash.'],
        ['d1', 'Repositories whose folder is not on Studio: magic-slash.'],
      ])
    })

    it('puts the severity before the Mac', () => {
      const findings = diagnose({
        installations: [mac({ lastSeenAt: daysAgo(3) }), mac({ deviceId: 'd2', deviceName: 'Air' })],
        machineHealth: [health(report({ mcp: servers({ health: 'failed' }) })), health(broken, 'd2')],
      })
      expect(findings.map((f) => [f.severity, f.deviceId])).toEqual([['blocking', 'd1'], ['warning', 'd2']])
    })

    it('tells two Macs of the same name, or of none, apart', () => {
      const pair = (deviceName: string | null) => diagnose({
        installations: [mac({ deviceId: 'aaaaaaaa-1', deviceName }), mac({ deviceId: 'bbbbbbbb-2', deviceName })],
        machineHealth: [],
      }).map((f) => f.sentence.split(':')[0])
      expect(pair('Studio')).toEqual(['No health report from Studio (aaaaaaaa)', 'No health report from Studio (bbbbbbbb)'])
      expect(pair(null)).toEqual(['No health report from Unnamed device (aaaaaaaa)', 'No health report from Unnamed device (bbbbbbbb)'])
    })

    it('reads a Mac only its report knows', () => {
      const finding = only(diagnose({ installations: [], machineHealth: [health(broken)] }))
      expect(finding.sentence).toBe('Repositories whose folder is not on Unnamed device: magic-slash.')
    })
  })

  it('speaks French, and leaves no placeholder in either language', () => {
    const everything = record({
      machineHealth: [
        health(report({
          tools: report().tools.map((tool) => ({ ...tool, installed: tool.id === 'node', outdated: tool.id === 'node' })),
          mcp: servers({ health: 'failed' }),
          skills: report().skills.map((skill, i) => ({ ...skill, installed: i > 0, version: '0.1.0', error: 'http' as const })),
          repositories: [{ id: 'r1', hasPath: false, folderExists: null }],
        }), 'd1', daysAgo(40)),
      ],
      installations: [mac(), mac({ deviceId: 'd2', deviceName: 'Air' })],
      skillRuns: [{ skill: 'magic-pr', occurredAt: TODAY, endedAt: TODAY, outcome: 'failed' }],
    })
    for (const lang of ['en', 'fr'] as const) {
      const findings = listFindings(everything, { released: '0.157.0', now: NOW, lang })
      expect(findings.length).toBeGreaterThan(9)
      for (const { sentence, fix } of findings) {
        expect(sentence).not.toMatch(/[{}]/)
        expect(fix).not.toBe('')
        expect(fix).not.toMatch(/[{}]/)
      }
    }
    expect(listFindings(everything, { released: '0.157.0', now: NOW, lang: 'fr' })[0].sentence).toContain('sur Studio')
  })
})
