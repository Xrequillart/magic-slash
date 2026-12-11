import { describe, it, expect } from 'vitest'
import { en } from '../../../i18n/en'
import { fr } from '../../../i18n/fr'
import type {
  GhCliStatus,
  McpHealthReport,
  McpServerHealth,
  McpServerState,
  PrerequisiteStatus,
  SetupStatus,
  TerminalUsage,
} from '../../../types'
import type { UpdateStatus } from '../../../preload'
import {
  CLAUDE_AI_CONNECTORS_URL,
  GH_LOGIN_COMMAND,
  MCP_SIGN_IN_PROMPT,
  statusPanelModel,
  type StatusPanelInput,
  type StatusRow,
} from './statusRows'

const tool = (id: PrerequisiteStatus['id'], over: Partial<PrerequisiteStatus> = {}): PrerequisiteStatus => ({
  id,
  installed: true,
  outdated: false,
  version: '1.0.0',
  minVersion: null,
  required: id !== 'gh',
  installCommand: null,
  installable: false,
  docsUrl: null,
  ...over,
})

const setup = (over: Partial<SetupStatus> = {}): SetupStatus => ({
  prerequisites: [tool('claude'), tool('node'), tool('git'), tool('jq'), tool('gh')],
  homebrew: true,
  mcpServers: [
    { id: 'atlassian', state: 'configured', url: 'https://mcp.atlassian.com/v2/mcp' },
    { id: 'github', state: 'configured', url: 'https://api.githubcopilot.com/mcp/' },
  ],
  integrations: { github: true, atlassian: true },
  integrationsChosen: true,
  installedSkills: ['magic-start', 'magic-pr'],
  missingSkills: [],
  blocked: false,
  needsSetup: false,
  ...over,
})

const health = (name: string, state: McpServerHealth['state'], source: McpServerHealth['source'] = 'claude-code', detail?: string): McpServerHealth =>
  ({ name, source, target: 'https://example.test/mcp', state, ...(detail ? { detail } : {}) })

const server = (id: McpServerState['id'], state: McpServerState['status']['state'], h: McpServerHealth | null = null): McpServerState => ({
  id,
  required: id !== 'slack',
  status: { id, state, url: state === 'missing' ? null : 'https://example.test/mcp' },
  health: h,
})

const report = (ok = true): McpHealthReport => ({ checkedAt: 1_700_000_000_000, ok, servers: [] })

const gh = (over: Partial<GhCliStatus> = {}): GhCliStatus =>
  ({ checkedAt: 0, installed: true, version: '2.62.0', loggedIn: true, account: 'octocat', ...over })

const healthyInput = (): StatusPanelInput => ({
  setup: setup(),
  mcp: {
    servers: [
      server('atlassian', 'configured', health('atlassian', 'connected')),
      server('github', 'configured', health('github', 'connected')),
      server('slack', 'missing'),
    ],
    report: report(),
  },
  gh: gh(),
})

const rowsOf = (input: StatusPanelInput, group: string): StatusRow[] =>
  statusPanelModel(input).groups.find((g) => g.id === group)?.rows ?? []
const row = (input: StatusPanelInput, id: string): StatusRow | undefined =>
  statusPanelModel(input).groups.flatMap((g) => g.rows).find((r) => r.id === id)

describe('statusPanelModel', () => {
  it('is healthy, and green throughout, on a machine with nothing to fix', () => {
    const model = statusPanelModel(healthyInput())
    expect(model.verdict).toBe('healthy')
    expect(model.issues).toBe(0)
    expect(model.groups.map((g) => g.id)).toEqual(['prerequisites', 'gh', 'mcp', 'skills'])
    expect(model.groups.flatMap((g) => g.rows).every((r) => r.tone === 'green' && !r.action)).toBe(true)
    expect(model.mcpCheckedAt).toBe(1_700_000_000_000)
  })

  it('reads an Atlassian that needs signing in again as an error, though the registry says configured', () => {
    const input = healthyInput()
    input.mcp!.servers[0] = server('atlassian', 'configured', health('atlassian', 'needs-auth'))
    const atlassian = row(input, 'mcp:atlassian')
    expect(atlassian).toMatchObject({ tone: 'red', state: 'statusPanel.state.needsAuth' })
    expect(atlassian?.action).toEqual({ kind: 'copy', command: MCP_SIGN_IN_PROMPT })
    expect(statusPanelModel(input)).toMatchObject({ verdict: 'degraded', issues: 1 })
  })

  it('leaves Atlassian out when its integration is off', () => {
    const input = healthyInput()
    // The list `getMcpServers` gives has no Atlassian then; the setup says the same.
    input.mcp!.servers = input.mcp!.servers.filter((s) => s.id !== 'atlassian')
    input.setup = setup({ integrations: { github: true, atlassian: false } })
    expect(row(input, 'mcp:atlassian')).toBeUndefined()
    // And a stale list that still carries it is filtered by the setup's word.
    const stale = healthyInput()
    stale.setup = setup({ integrations: { github: true, atlassian: false } })
    expect(row(stale, 'mcp:atlassian')).toBeUndefined()
    // With no MCP answer at all, the registry fallback follows the same rule.
    expect(row({ setup: setup({ integrations: { github: true, atlassian: false } }), mcp: null, gh: null }, 'mcp:atlassian')).toBeUndefined()
  })

  it('shows Slack only once it is installed', () => {
    expect(row(healthyInput(), 'mcp:slack')).toBeUndefined()
    // A claude.ai Slack that is not signed in, with nothing on this machine: not installed.
    const notSignedIn = healthyInput()
    notSignedIn.mcp!.servers[2] = server('slack', 'missing', health('claude.ai Slack', 'needs-auth', 'claude-ai'))
    expect(row(notSignedIn, 'mcp:slack')).toBeUndefined()
    const installed = healthyInput()
    installed.mcp!.servers[2] = server('slack', 'configured', health('slack', 'connected'))
    expect(row(installed, 'mcp:slack')).toMatchObject({ tone: 'green', state: 'statusPanel.state.connected' })
  })

  it('offers to register a missing server, and to migrate the user’s own entry', () => {
    const input = healthyInput()
    input.mcp!.servers[1] = server('github', 'missing')
    expect(row(input, 'mcp:github')).toMatchObject({
      tone: 'red',
      action: { kind: 'provision', server: 'github', verb: 'register' },
    })
    input.mcp!.servers[1] = server('github', 'legacy')
    expect(row(input, 'mcp:github')).toMatchObject({
      tone: 'orange',
      action: { kind: 'provision', server: 'github', verb: 'migrate' },
    })
  })

  it('reads a registered server that was never checked as green, and says it was not checked', () => {
    const input = healthyInput()
    input.mcp = { servers: [server('github', 'configured')], report: null }
    expect(row(input, 'mcp:github')).toMatchObject({ tone: 'green', state: 'statusPanel.state.registered' })
    expect(statusPanelModel(input).mcpCheckedAt).toBeNull()
  })

  it('puts gh signed out in error, with the command to copy', () => {
    const input = { ...healthyInput(), gh: gh({ loggedIn: false, account: null }) }
    expect(row(input, 'gh:auth')).toMatchObject({
      tone: 'red',
      state: 'statusPanel.state.signedOut',
      action: { kind: 'copy', command: GH_LOGIN_COMMAND },
    })
  })

  it('leaves the gh sign-in to the prerequisite row while gh is missing', () => {
    const input = {
      ...healthyInput(),
      setup: setup({ prerequisites: [tool('claude'), tool('gh', { installed: false, version: null, installCommand: 'brew install gh' })] }),
      gh: gh({ installed: false, loggedIn: false, version: null, account: null }),
    }
    expect(row(input, 'gh:auth')).toBeUndefined()
    expect(row(input, 'tool:gh')).toMatchObject({ tone: 'red', action: { kind: 'copy', command: 'brew install gh' } })
  })

  it('puts a prerequisite that is too old in error, with the repair the machine allows', () => {
    const outdated = (over: Partial<PrerequisiteStatus>) =>
      row({ ...healthyInput(), setup: setup({ prerequisites: [tool('node', { outdated: true, version: '16.20.2', minVersion: '20', ...over })] }) }, 'tool:node')

    expect(outdated({ installable: true, installCommand: 'brew install node' })).toMatchObject({
      tone: 'red',
      state: 'statusPanel.state.outdated',
      detail: { key: 'statusPanel.detail.outdated', vars: { version: '16.20.2', min: '20' } },
      action: { kind: 'install', prerequisite: 'node' },
    })
    expect(outdated({ installCommand: 'brew install node' })?.action).toEqual({ kind: 'copy', command: 'brew install node' })
    expect(outdated({ docsUrl: 'https://nodejs.org' })?.action).toEqual({ kind: 'open', url: 'https://nodejs.org', label: 'statusPanel.action.getIt' })
  })

  it('says the MCP check failed rather than falling back to the registry in silence', () => {
    const input = healthyInput()
    input.mcp = { servers: [server('atlassian', 'configured'), server('github', 'configured')], report: report(false) }
    const model = statusPanelModel(input)
    expect(model.verdict).toBe('failed')
    expect(model.message.key).toBe('statusPanel.verdict.mcpCheckFailed')
    expect(model.mcpCheckedAt).toBeNull()
  })

  it('counts no issue for an MCP check that could not run', () => {
    const input = healthyInput()
    input.mcp = { servers: [server('atlassian', 'configured'), server('github', 'configured')], report: report(false) }
    expect(statusPanelModel(input).issues).toBe(0)
  })

  it('says the gh check could not run, in a neutral row that counts no issue', () => {
    const input = { ...healthyInput(), gh: gh({ installed: false, loggedIn: false, version: null, account: null, checkFailed: true }) }
    expect(row(input, 'gh:auth')).toMatchObject({ tone: 'neutral', state: 'statusPanel.state.checkFailed' })
    expect(row(input, 'gh:auth')?.action).toBeUndefined()
    expect(statusPanelModel(input)).toMatchObject({
      verdict: 'failed',
      issues: 0,
      message: { key: 'statusPanel.verdict.ghCheckFailed' },
    })
  })

  it('counts one issue, the badge’s, for a server that needs signing in again', () => {
    const input = healthyInput()
    input.mcp!.servers[1] = server('github', 'configured', health('github', 'needs-auth'))
    expect(statusPanelModel(input).issues).toBe(1)
  })

  it('says the setup check failed', () => {
    expect(statusPanelModel({ setup: null, setupFailed: true, mcp: null, gh: null })).toMatchObject({
      verdict: 'failed',
      message: { key: 'statusPanel.verdict.setupFailed' },
    })
  })

  it('sends a claude.ai connector that is not signed in to claude.ai, not to /mcp', () => {
    const input = healthyInput()
    input.mcp!.servers[0] = server('atlassian', 'missing', health('claude.ai Atlassian', 'needs-auth', 'claude-ai'))
    expect(row(input, 'mcp:atlassian')).toMatchObject({
      tone: 'red',
      action: { kind: 'open', url: CLAUDE_AI_CONNECTORS_URL, label: 'statusPanel.action.openClaudeAi' },
    })
    // A connected one is green, with nothing to do.
    input.mcp!.servers[0] = server('atlassian', 'missing', health('claude.ai Atlassian', 'connected', 'claude-ai'))
    expect(row(input, 'mcp:atlassian')).toMatchObject({ tone: 'green', state: 'statusPanel.state.connectedClaudeAi' })
    expect(row(input, 'mcp:atlassian')?.action).toBeUndefined()
  })

  it('offers to reinstall missing skills, and counts every fault once', () => {
    const input = {
      ...healthyInput(),
      setup: setup({ missingSkills: ['magic-review'], prerequisites: [tool('jq', { installed: false, version: null })] }),
    }
    expect(rowsOf(input, 'skills')[0]).toMatchObject({ tone: 'red', action: { kind: 'reinstallSkills' } })
    expect(statusPanelModel(input)).toMatchObject({
      verdict: 'degraded',
      issues: 2,
      message: { key: 'statusPanel.verdict.degradedMany', vars: { count: 2 } },
    })
  })
})

describe('the app’s own update (#380)', () => {
  const withApp = (status: UpdateStatus | null, version: string | null = '0.140.0'): StatusPanelInput =>
    ({ ...healthyInput(), app: { version, status } })

  it('comes last, after the skills, and only when an app input is given', () => {
    expect(statusPanelModel(withApp({ type: 'not-available' })).groups.map((g) => g.id))
      .toEqual(['prerequisites', 'gh', 'mcp', 'skills', 'app'])
    expect(statusPanelModel(healthyInput()).groups.map((g) => g.id)).not.toContain('app')
  })

  it('offers the restart for a downloaded release, in orange, counted on the badge', () => {
    const input = withApp({ type: 'downloaded', version: '0.141.0' })
    expect(row(input, 'app')).toEqual({
      id: 'app',
      label: 'Magic Slash Desktop',
      state: 'statusPanel.state.updateReady',
      tone: 'orange',
      detail: { key: 'statusPanel.detail.updateReady', vars: { version: '0.141.0' } },
      action: { kind: 'installUpdate' },
    })
    expect(statusPanelModel(input)).toMatchObject({
      verdict: 'degraded',
      issues: 1,
      message: { key: 'statusPanel.verdict.degradedOne' },
    })
  })

  it('says up to date, with the version running, when the updater found nothing', () => {
    const input = withApp({ type: 'not-available' })
    expect(row(input, 'app')).toMatchObject({
      tone: 'green',
      state: 'statusPanel.state.upToDate',
      detail: { key: 'statusPanel.detail.version', vars: { version: '0.140.0' } },
    })
    expect(row(input, 'app')?.action).toBeUndefined()
    expect(statusPanelModel(input)).toMatchObject({ verdict: 'healthy', issues: 0 })
  })

  it('claims nothing while a check or a transfer is under way, or after one failed', () => {
    const statuses: (UpdateStatus | null)[] = [
      null,
      { type: 'checking' },
      { type: 'available', version: '0.141.0' },
      { type: 'downloading', progress: 42 },
      { type: 'error', message: 'net::ERR_CONNECTION_RESET', phase: 'download' },
    ]
    for (const status of statuses) {
      const input = withApp(status)
      const app = row(input, 'app')
      expect(app, status?.type ?? 'null').toMatchObject({
        tone: 'neutral',
        detail: { key: 'statusPanel.detail.version', vars: { version: '0.140.0' } },
      })
      expect(app?.state).not.toBe('statusPanel.state.upToDate')
      expect(app?.action).toBeUndefined()
      expect(statusPanelModel(input).issues).toBe(0)
    }
  })

  it('keeps the restart for a pending release when a later check is under way or failed', () => {
    const statuses: UpdateStatus[] = [
      { type: 'checking', manual: true },
      { type: 'error', message: 'net::ERR_CONNECTION_RESET', phase: 'check' },
    ]
    for (const status of statuses) {
      const input: StatusPanelInput = { ...healthyInput(), app: { version: '0.140.0', status, pending: '0.141.0' } }
      expect(row(input, 'app'), status.type).toMatchObject({
        tone: 'orange',
        state: 'statusPanel.state.updateReady',
        detail: { key: 'statusPanel.detail.updateReady', vars: { version: '0.141.0' } },
        action: { kind: 'installUpdate' },
      })
      expect(statusPanelModel(input).issues).toBe(1)
    }
  })

  it('has no row while the running version is unknown', () => {
    expect(statusPanelModel(withApp({ type: 'downloaded', version: '0.141.0' }, null)).groups.map((g) => g.id)).not.toContain('app')
  })

  it('stays in sight when the setup check failed', () => {
    const model = statusPanelModel({ setup: null, setupFailed: true, mcp: null, gh: null, app: { version: '0.140.0', status: { type: 'downloaded', version: '0.141.0' } } })
    expect(model.verdict).toBe('failed')
    expect(model.groups.map((g) => g.id)).toEqual(['app'])
    expect(model.issues).toBe(1)
  })
})

describe('the Claude plan quota (#381)', () => {
  const withQuota = (usage?: TerminalUsage): StatusPanelInput =>
    ({ ...healthyInput(), app: { version: '0.140.0', status: { type: 'not-available' } }, quota: { usage } })

  it('comes after the skills and before the app, and only when a quota input is given', () => {
    expect(statusPanelModel(withQuota()).groups.map((g) => g.id))
      .toEqual(['prerequisites', 'gh', 'mcp', 'skills', 'quota', 'app'])
    // The title bar's badge passes none: no group, nothing to count.
    expect(statusPanelModel(healthyInput()).groups.map((g) => g.id)).not.toContain('quota')
  })

  it('says the quota is unknown before any agent has reported one', () => {
    for (const usage of [undefined, { costUsd: 0.4, updatedAt: 1 }]) {
      expect(row(withQuota(usage), 'quota')).toEqual({
        id: 'quota',
        label: 'Claude',
        state: 'statusPanel.state.quotaUnknown',
        tone: 'neutral',
        detail: { key: 'statusPanel.detail.quotaUnknown' },
      })
    }
  })

  it('carries both limits, the 5h first, with their raw reset times', () => {
    const input = withQuota({ fiveHourPercent: 12, fiveHourResetsAt: 1_700_000_000, sevenDayPercent: 40, sevenDayResetsAt: 1_700_500_000 })
    expect(row(input, 'quota')).toMatchObject({
      tone: 'green',
      state: 'statusPanel.state.quotaOk',
      limits: [
        { id: 'session', percent: 12, resetsAt: 1_700_000_000 },
        { id: 'weekly', percent: 40, resetsAt: 1_700_500_000 },
      ],
    })
  })

  it('turns orange at the warning threshold and red at the danger one, on the worse limit', () => {
    expect(row(withQuota({ fiveHourPercent: 64.9, sevenDayPercent: 10 }), 'quota')).toMatchObject({ tone: 'green' })
    expect(row(withQuota({ fiveHourPercent: 10, sevenDayPercent: 65 }), 'quota'))
      .toMatchObject({ tone: 'orange', state: 'statusPanel.state.quotaHigh' })
    expect(row(withQuota({ fiveHourPercent: 85, sevenDayPercent: 70 }), 'quota'))
      .toMatchObject({ tone: 'red', state: 'statusPanel.state.quotaCritical' })
    // Clamped as the bar is: a server reporting 103 is still the top of the scale.
    expect(row(withQuota({ fiveHourPercent: 103 }), 'quota')).toMatchObject({ tone: 'red' })
  })

  it('shows only the limit that was reported, and takes its tone from it', () => {
    const quota = row(withQuota({ sevenDayPercent: 70, sevenDayResetsAt: 1_700_500_000 }), 'quota')
    expect(quota?.limits).toEqual([{ id: 'weekly', percent: 70, resetsAt: 1_700_500_000 }])
    expect(quota?.tone).toBe('orange')
  })

  it('never counts toward the badge or the verdict, however full', () => {
    const model = statusPanelModel(withQuota({ fiveHourPercent: 95, sevenDayPercent: 90 }))
    expect(model.groups.find((g) => g.id === 'quota')?.rows[0].tone).toBe('red')
    expect(model).toMatchObject({ verdict: 'healthy', issues: 0, message: { key: 'statusPanel.verdict.healthy' } })
  })

  it('leaves the other rows’ count as it was', () => {
    const input: StatusPanelInput = { ...withQuota({ fiveHourPercent: 95 }), app: { version: '0.140.0', status: { type: 'downloaded', version: '0.141.0' } } }
    expect(statusPanelModel(input)).toMatchObject({ verdict: 'degraded', issues: 1 })
  })
})

describe('the claude CLI against npm (#382)', () => {
  const withClaude = (over: Partial<PrerequisiteStatus>): StatusPanelInput => ({
    ...healthyInput(),
    setup: setup({ prerequisites: [tool('claude', { version: '2.0.14', ...over }), tool('node'), tool('git'), tool('jq'), tool('gh')] }),
  })

  it('shows both versions and the update command to copy when it is behind, in orange', () => {
    const input = withClaude({ latest: { version: '2.1.341', behind: true, updateCommand: 'claude update' } })
    expect(row(input, 'tool:claude')).toEqual({
      id: 'tool:claude',
      label: 'claude',
      state: 'statusPanel.state.updateAvailable',
      tone: 'orange',
      detail: { key: 'statusPanel.detail.cliBehind', vars: { version: '2.0.14', latest: '2.1.341' } },
      action: { kind: 'copy', command: 'claude update' },
    })
  })

  it('copies the command it was given, brew’s for a cask', () => {
    const input = withClaude({ latest: { version: '2.1.341', behind: true, updateCommand: 'brew upgrade --cask claude-code' } })
    expect(row(input, 'tool:claude')?.action).toEqual({ kind: 'copy', command: 'brew upgrade --cask claude-code' })
  })

  it('does not count a CLI behind npm toward the badge or the verdict', () => {
    const input = withClaude({ latest: { version: '2.1.341', behind: true, updateCommand: 'claude update' } })
    expect(statusPanelModel(input)).toMatchObject({ verdict: 'healthy', issues: 0 })
  })

  it('still counts a claude that is missing or too old', () => {
    const latest = { version: '2.1.341', behind: true, updateCommand: 'claude update' }
    expect(statusPanelModel(withClaude({ installed: false, version: null, latest }))).toMatchObject({ verdict: 'degraded', issues: 1 })
    expect(statusPanelModel(withClaude({ outdated: true, minVersion: '3', latest }))).toMatchObject({ verdict: 'degraded', issues: 1 })
    expect(row(withClaude({ installed: false, version: null, latest }), 'tool:claude')?.tone).toBe('red')
  })

  it('opts no other row out of the count', () => {
    const input = withClaude({ latest: { version: '2.1.341', behind: true, updateCommand: 'claude update' } })
    input.setup = { ...input.setup!, missingSkills: ['magic-done'] }
    expect(statusPanelModel(input).issues).toBe(1)
  })

  it('is green, up to date, at the latest version or ahead of it', () => {
    const input = withClaude({ version: '2.1.345', latest: { version: '2.1.341', behind: false, updateCommand: 'claude update' } })
    expect(row(input, 'tool:claude')).toMatchObject({
      tone: 'green',
      state: 'statusPanel.state.upToDate',
      detail: { key: 'statusPanel.detail.version', vars: { version: '2.1.345' } },
    })
    expect(row(input, 'tool:claude')?.action).toBeUndefined()
  })

  it('says the latest is unknown, neutral and uncounted, never up to date, without network', () => {
    const input = withClaude({ latest: { version: null, behind: false, updateCommand: 'claude update' } })
    expect(row(input, 'tool:claude')).toEqual({
      id: 'tool:claude',
      label: 'claude',
      state: 'statusPanel.state.latestUnknown',
      tone: 'neutral',
      detail: { key: 'statusPanel.detail.latestUnknown', vars: { version: '2.0.14' } },
    })
    expect(statusPanelModel(input)).toMatchObject({ verdict: 'healthy', issues: 0 })
  })

  it('reads as before when there is no comparison', () => {
    expect(row(withClaude({}), 'tool:claude')).toMatchObject({ tone: 'green', state: 'statusPanel.state.ok' })
  })
})

describe('the status panel’s words', () => {
  // The product owner's standing rule for displayed copy: no em dash, and no en dash
  // standing in for one. A period, a colon or a comma.
  const DASHES = /[—–]/

  it('carry no em dash, in either language', () => {
    for (const catalogue of [en, fr] as Record<string, string>[]) {
      const keys = Object.keys(catalogue).filter((key) => key.startsWith('statusPanel.'))
      expect(keys.length).toBeGreaterThan(0)
      for (const key of keys) expect(catalogue[key], key).not.toMatch(DASHES)
    }
  })

  it('nor do the commands the panel copies', () => {
    for (const text of [MCP_SIGN_IN_PROMPT, GH_LOGIN_COMMAND]) expect(text).not.toMatch(DASHES)
  })
})

describe('the skills against the app’s release', () => {
  const withSkills = (versions: Record<string, string | null>, appVersion: string | null = '0.130.0'): StatusPanelInput => ({
    ...healthyInput(),
    setup: setup({ installedSkills: Object.keys(versions), skillVersions: versions }),
    app: { version: appVersion, status: null },
  })

  it('is up to date when every skill is on the app’s release, and lists each one', () => {
    const skills = row(withSkills({ 'magic-start': '0.130.0', 'magic-pr': '0.130.0' }), 'skills')
    expect(skills).toMatchObject({
      state: 'statusPanel.state.upToDate',
      tone: 'green',
      detail: { key: 'statusPanel.detail.skillsCurrent', vars: { count: 2, version: '0.130.0' } },
    })
    expect(skills?.items?.map((item) => [item.label, item.tone])).toEqual([['magic-start', 'green'], ['magic-pr', 'green']])
  })

  it('flags the skills behind the app, offers the reinstall, and counts it as an issue', () => {
    const input = withSkills({ 'magic-start': '0.128.4', 'magic-pr': '0.130.0' })
    expect(row(input, 'skills')).toMatchObject({
      state: 'statusPanel.state.behind',
      tone: 'orange',
      detail: { key: 'statusPanel.detail.skillsBehind', vars: { count: 1, version: '0.130.0' } },
      action: { kind: 'reinstallSkills' },
    })
    expect(row(input, 'skills')?.items?.[0]).toMatchObject({ state: 'statusPanel.state.behind', detail: { vars: { version: '0.128.4' } } })
    expect(statusPanelModel(input).issues).toBe(1)
  })

  it('does not call a skill ahead of the app behind', () => {
    expect(row(withSkills({ 'magic-start': '0.131.0' }), 'skills')).toMatchObject({ tone: 'green' })
  })

  it('stays a plain OK when the versions cannot be compared', () => {
    expect(row(withSkills({ 'magic-start': null }), 'skills')).toMatchObject({ state: 'statusPanel.state.ok', tone: 'green' })
    expect(row(withSkills({ 'magic-start': '0.130.0' }, null), 'skills')).toMatchObject({ state: 'statusPanel.state.ok', tone: 'green' })
  })

  it('lists a missing skill among the others, in red', () => {
    const input = { ...healthyInput(), setup: setup({ installedSkills: ['magic-start'], missingSkills: ['magic-pr'] }) }
    expect(row(input, 'skills')?.items?.map((item) => [item.label, item.tone])).toEqual([['magic-start', 'neutral'], ['magic-pr', 'red']])
  })

  it('puts each MCP server’s brand on its row', () => {
    expect(row(healthyInput(), 'mcp:github')?.brand).toBe('github')
  })
})
