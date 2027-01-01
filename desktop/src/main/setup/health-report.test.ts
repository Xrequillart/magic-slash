import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import type { McpServerState, PrerequisiteStatus } from '../../types'
import { SKILLS } from '../../workflow/skills'
import { buildHealthReport, MAX_REPOSITORIES, REPORT_MAX_BYTES, type HealthReportInputs } from './health-report'

const REPO_A = 'aaaaaaaa-0000-4000-8000-000000000001'
const REPO_B = 'bbbbbbbb-0000-4000-8000-000000000002'

function tool(over: Partial<PrerequisiteStatus>): PrerequisiteStatus {
  return {
    id: 'jq', installed: true, outdated: false, version: '1.7.1', minVersion: null, required: true,
    installCommand: 'brew install jq', installable: true, docsUrl: null, ...over,
  }
}

function server(over: Partial<McpServerState>): McpServerState {
  return {
    id: 'github', required: true,
    status: { id: 'github', state: 'configured', url: 'https://api.githubcopilot.com/mcp/' },
    health: { name: 'github', source: 'claude-code', target: 'https://api.githubcopilot.com/mcp/', state: 'connected' },
    ...over,
  }
}

/** A healthy Mac. */
function inputs(over: Partial<HealthReportInputs> = {}): HealthReportInputs {
  return {
    macosVersion: '26.0.1',
    appVersion: '0.156.0',
    prerequisites: [tool({ id: 'node', version: '22.11.0', minVersion: '20' }), tool({})],
    health: {
      mcp: { servers: [server({})], report: { checkedAt: 1, ok: true, servers: [] } },
      gh: { checkedAt: 1, installed: true, version: '2.62.0', loggedIn: true, account: 'octocat' },
    },
    skillFiles: SKILLS.map((name) => ({ name, installed: true, content: `---\nname: ${name}\n---\n\n# magic-slash v0.156.0 - /x\n` })),
    skillsUpdate: { treeError: null, skillErrors: {} },
    repositories: [{ id: REPO_B, hasPath: true, folderExists: true }, { id: REPO_A, hasPath: false, folderExists: null }],
    ...over,
  }
}

describe('buildHealthReport', () => {
  it('describes a healthy Mac, every list sorted', () => {
    const report = buildHealthReport(inputs())
    expect(report).toEqual({
      macosVersion: '26.0.1',
      appVersion: '0.156.0',
      tools: [
        { id: 'jq', installed: true, version: '1.7.1', outdated: false },
        { id: 'node', installed: true, version: '22.11.0', outdated: false },
      ],
      gh: { signedIn: true },
      mcp: { registryReadable: true, checkOk: true, servers: [{ id: 'github', registration: 'configured', health: 'connected' }] },
      skillsUpdate: { finished: true, error: null },
      skills: [...SKILLS].sort().map((name) => ({ name, installed: true, version: '0.156.0', error: null })),
      repositories: [
        { id: REPO_A, hasPath: false, folderExists: null },
        { id: REPO_B, hasPath: true, folderExists: true },
      ],
    })
  })

  it('gives the same text whatever order its inputs came in', () => {
    const straight = inputs()
    const reversed = inputs({
      prerequisites: [...straight.prerequisites].reverse(),
      skillFiles: [...straight.skillFiles].reverse(),
      repositories: [...straight.repositories].reverse(),
    })
    expect(JSON.stringify(buildHealthReport(reversed))).toBe(JSON.stringify(buildHealthReport(straight)))
  })

  /**
   * THE TEST THE TICKET ASKS FOR. Every string the sources can hold is poisoned, the ones
   * the types call an id or a state included, and the WHOLE payload is searched.
   */
  it('lets no path, token, raw output, account or personal name through', () => {
    const TOKEN = 'gho_16C7e42F292c6912E7710c838347Ae178B4a'
    const HOME = '/Users/xavier/Documents/secret-client'
    const poison = `POISON ${HOME} ${TOKEN}`
    const bad = poison as never
    const extra = { path: HOME, token: TOKEN, output: poison }

    const report = buildHealthReport({
      macosVersion: `26.0.1 ${poison}`,
      appVersion: `0.156.0-${TOKEN}`,
      prerequisites: [
        { ...tool({ version: `1.7.1 ${poison}`, installCommand: poison, docsUrl: poison }), ...extra },
        tool({ id: bad }),
        // On the prototype of every object: a set read with `in` would let it through.
        tool({ id: 'constructor' as never }),
        tool({ id: 'git', version: '192.168.1.12' }),
      ],
      health: {
        mcp: {
          servers: [
            {
              ...server({
                status: { id: 'github', state: 'legacy', url: `https://${TOKEN}@host`, command: `${HOME}/mcp` },
                health: { name: `claude.ai ${poison}`, source: 'claude-ai', target: poison, state: 'failed', detail: poison },
              }),
              ...extra,
            },
            server({ id: 'slack', status: { id: 'slack', state: bad, url: null }, health: { name: 'x', source: 'claude-code', target: 'x', state: bad } }),
            server({ id: bad }),
          ],
          report: { checkedAt: 1, ok: true, servers: [{ name: poison, source: 'claude-code', target: poison, state: 'connected', detail: poison }] },
        },
        gh: { checkedAt: 1, installed: true, version: poison, loggedIn: true, account: `POISON-${TOKEN}` },
      },
      skillFiles: [
        { name: 'magic-start', installed: true, content: `${poison}\n# magic-slash v0.156.0 - ${poison}\n${poison}` },
        { name: 'magic-pr', installed: true, content: `# magic-slash v${poison} - /pr` },
        { name: 'POISON-my-own-skill', installed: true, content: '# magic-slash v9.9.9 - /mine' },
      ],
      skillsUpdate: { treeError: bad, skillErrors: { 'magic-start': bad, 'POISON-my-own-skill': 'disk' } },
      repositories: [
        { id: HOME, hasPath: true, folderExists: true },
        { ...{ id: REPO_A, hasPath: true, folderExists: bad }, ...extra },
      ],
    })

    const payload = JSON.stringify(report)
    for (const leak of ['POISON', TOKEN, 'gho_', HOME, '/Users', 'xavier', 'http', '192.168', '9.9.9', 'constructor', 'claude.ai']) {
      expect(payload).not.toContain(leak)
    }
    // No key either, and nothing with a separator of a path or of a sentence in it.
    expect(payload).not.toMatch(/[/\\@~\s]/)

    // And what was honest in there still made it.
    expect(report.macosVersion).toBeNull()
    expect(report.appVersion).toBeNull()
    expect(report.tools).toEqual([
      { id: 'git', installed: true, version: null, outdated: false },
      { id: 'jq', installed: true, version: null, outdated: false },
    ])
    expect(report.mcp.servers).toEqual([
      { id: 'github', registration: 'legacy', health: 'failed' },
      { id: 'slack', registration: null, health: null },
    ])
    expect(report.skillsUpdate.error).toBe('unknown')
    expect(report.skills.find((s) => s.name === 'magic-start')).toEqual({ name: 'magic-start', installed: true, version: '0.156.0', error: 'unknown' })
    expect(report.skills.find((s) => s.name === 'magic-pr')?.version).toBeNull()
    expect(report.repositories).toEqual([{ id: REPO_A, hasPath: true, folderExists: null }])
  })

  describe('unknown is null, and never "no"', () => {
    it('for a tool whose probe ran out of time', () => {
      const report = buildHealthReport(inputs({ prerequisites: [tool({ installed: false, version: null, checkFailed: true })] }))
      expect(report.tools).toEqual([{ id: 'jq', installed: null, version: null, outdated: null }])
    })

    it('but a tool that is absent is absent', () => {
      const report = buildHealthReport(inputs({ prerequisites: [tool({ installed: false, version: null })] }))
      expect(report.tools).toEqual([{ id: 'jq', installed: false, version: null, outdated: false }])
    })

    it('for the age of a tool that has a minimum and printed no version', () => {
      const report = buildHealthReport(inputs({ prerequisites: [tool({ id: 'node', version: null, minVersion: '20' })] }))
      expect(report.tools[0].outdated).toBeNull()
    })

    it('for a gh check that failed, or has not run', () => {
      const gh = { checkedAt: 1, installed: true, version: null, loggedIn: false, account: null }
      const signedIn = (value: typeof gh & { checkFailed?: boolean } | null) =>
        buildHealthReport(inputs({ health: { mcp: null, gh: value } })).gh.signedIn
      expect(signedIn({ ...gh, checkFailed: true })).toBeNull()
      expect(signedIn(null)).toBeNull()
      expect(signedIn(gh)).toBe(false)
    })

    it('for a registry that could not be read, told from a list check that failed', () => {
      expect(buildHealthReport(inputs({ health: { mcp: null, gh: null } })).mcp)
        .toEqual({ registryReadable: false, checkOk: null, servers: [] })
      const failed = { servers: [server({ health: null })], report: { checkedAt: 1, ok: false, servers: [] } }
      expect(buildHealthReport(inputs({ health: { mcp: failed, gh: null } })).mcp)
        .toEqual({ registryReadable: true, checkOk: false, servers: [{ id: 'github', registration: 'configured', health: null }] })
    })

    it('for the skills while no update has finished, and for a skill nobody could look at', () => {
      const report = buildHealthReport(inputs({
        skillsUpdate: null,
        skillFiles: [{ name: 'magic-start', installed: null, content: null }, { name: 'magic-pr', installed: false, content: null }],
      }))
      expect(report.skillsUpdate).toEqual({ finished: false, error: null })
      const installed = Object.fromEntries(report.skills.map((s) => [s.name, s.installed]))
      expect(installed).toMatchObject({ 'magic-start': null, 'magic-pr': false })
      // All of ours are listed, whatever was found.
      expect(report.skills).toHaveLength(SKILLS.length)
    })
  })

  it('reports the errors of the last update by code', () => {
    const report = buildHealthReport(inputs({ skillsUpdate: { treeError: null, skillErrors: { 'magic-pr': 'http' } } }))
    expect(report.skills.filter((s) => s.error)).toEqual([{ name: 'magic-pr', installed: true, version: '0.156.0', error: 'http' }])
    expect(buildHealthReport(inputs({ skillsUpdate: { treeError: 'network', skillErrors: {} } })).skillsUpdate)
      .toEqual({ finished: true, error: 'network' })
  })

  it('leaves out a repository the cloud has no id for', () => {
    expect(buildHealthReport(inputs({ repositories: [{ id: undefined, hasPath: true, folderExists: true }] })).repositories).toEqual([])
  })

  it('reads the version in the title every shipped SKILL.md really has', () => {
    // The title is ours to reword, and a pattern that stopped matching would report every
    // skill of every Mac without a version, with nothing failing anywhere.
    const root = join(__dirname, '../../../../skills')
    const skillFiles = SKILLS.map((name) => ({ name, installed: true, content: readFileSync(join(root, name, 'SKILL.md'), 'utf8') }))
    for (const skill of buildHealthReport(inputs({ skillFiles })).skills) expect(skill.version).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it('always fits the size check of the table', () => {
    const sql = readFileSync(join(__dirname, '../../../../supabase/migrations/20270101090000_machine_health_reports.sql'), 'utf8')
    expect(sql).toContain(`octet_length(report::text) <= ${REPORT_MAX_BYTES}`)

    const long = '12345.12345.12345'
    const report = buildHealthReport(inputs({
      macosVersion: long,
      appVersion: long,
      prerequisites: (['claude', 'node', 'git', 'jq', 'gh'] as const).map((id) => tool({ id, version: long })),
      skillFiles: SKILLS.map((name) => ({ name, installed: true, content: `# magic-slash v${long} - /x` })),
      skillsUpdate: { treeError: 'unknown', skillErrors: Object.fromEntries(SKILLS.map((name) => [name, 'network' as const])) },
      repositories: Array.from({ length: 5000 }, (_, i) => ({
        id: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`, hasPath: true, folderExists: false,
      })),
    }))
    expect(report.repositories).toHaveLength(MAX_REPOSITORIES)
    // Indented by one, which is longer than Postgres' own text (a space after `:` and `,`).
    expect(Buffer.byteLength(JSON.stringify(report, null, 1))).toBeLessThanOrEqual(REPORT_MAX_BYTES)
  })
})
