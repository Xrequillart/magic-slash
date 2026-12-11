import { LIMIT_THRESHOLDS, progressTone } from '@ds/desktop/progressTones'
import type { MessageKey } from '../../../i18n'
import type { UpdateStatus } from '../../../preload'
import type {
  GhCliStatus,
  McpHealthReport,
  McpServerId,
  McpServerState,
  PrerequisiteId,
  PrerequisiteStatus,
  SetupStatus,
  TerminalUsage,
} from '../../../types'
import { mcpServerView } from '../../pages/Config/mcpServerView'

/**
 * THE MAGIC SLASH STATUS PANEL, READ — what the title bar's status sheet says about the
 * machine, row by row, and what each row offers to do about it.
 *
 * PURE, and that is the point of it being a file: the root suite runs in node, with no
 * React and no design system, and every decision this panel makes is here where it can be
 * held — which rows show, which tone each wears, which repair each offers. The container
 * (`StatusPanelMenu`) does the IPC and the clicks; the drawing is `StatusPanel` in
 * `@ds/desktop`. Words leave as message keys, so the language is the renderer's.
 *
 * ── FOUR SOURCES, NONE OF THEM ENOUGH ON ITS OWN ─────────────────────────────────
 *
 * `getSetupStatus()` knows the tools and the skills, and the MCP registry (what is
 * DECLARED in ~/.claude.json). `claude mcp list`, kept as the last report, is the only one
 * to know whether a server ANSWERS, and the registry alone reads an Atlassian that needs
 * signing in again as fine. So the report wins when there is one, through `mcpServerView`,
 * the reading the Connections tab already makes; without one, a row says "registered" and
 * not "connected". `checkGhCli()` is the `gh` sign-in.
 *
 * ── A CHECK THAT FAILED IS SAID, NOT PAPERED OVER ────────────────────────────────
 *
 * A `claude mcp list` that could not run leaves an empty report, and every server would
 * quietly fall back to the registry's word. The verdict says `failed` instead, so a green
 * row under it is read as "registered", which is all it is.
 *
 * ── THE QUOTA IS SHOWN, NEVER COUNTED (#381) ─────────────────────────────────────
 *
 * The Claude plan's 5h and 7d limits sit in the panel because "can the skills run right
 * now?" is the question it answers, and an exhausted quota is a no. But nothing on this
 * machine can repair it, and the badge is the count of things to repair: a quota at 90%
 * turns its own row red and leaves the verdict and the badge alone. It is also the one
 * reading the title bar does not have (it holds no terminals), so counting it would make
 * the badge and the open panel disagree.
 *
 * ── NOR IS A CLAUDE CLI BEHIND NPM (#382) ────────────────────────────────────────
 *
 * The `claude` row compares the installed CLI with npm's latest: orange when behind, with
 * the update command to copy. Orange, and not counted: nothing in the app runs the update,
 * and the CLI releases almost daily with an installer that updates itself, so it would keep
 * the badge lit for a fault that fixes itself. ONLY that state of that row opts out; a
 * `claude` missing or too old is red and counts like any other. A registry that could not
 * be read says "latest unknown", neutral, never "up to date".
 */

/** The tones a row wears: the `Status` pill's, four of them. */
export type StatusRowTone = 'green' | 'orange' | 'red' | 'neutral'

/** A sentence to translate, with its placeholders. */
export interface StatusText {
  key: MessageKey
  vars?: Record<string, string | number>
}

/**
 * What a row's button does — LOGICAL, the container turns it into a `RepairAction`.
 *
 * - `install`: the app runs the installer (`installPrerequisite`).
 * - `provision`: the app registers the MCP server (`provisionMcp`); `migrate` over an
 *   entry of the user's, `register` over an absence.
 * - `reinstallSkills`: the app copies the skills again.
 * - `copy`: a command the app cannot run for you, to paste where it can be run.
 * - `open`: a page, in the system browser.
 * - `installUpdate`: the app installs the downloaded release and restarts.
 */
export type StatusRowAction =
  | { kind: 'install'; prerequisite: PrerequisiteId }
  | { kind: 'provision'; server: McpServerId; verb: 'register' | 'migrate' }
  | { kind: 'reinstallSkills' }
  | { kind: 'copy'; command: string }
  | { kind: 'open'; url: string; label: MessageKey }
  | { kind: 'installUpdate' }

export interface StatusRow {
  /** Stable across renders: the tool's or the server's own id. */
  id: string
  /** The thing's name. Not translated: `jq`, `GitHub`, a proper noun or a command. */
  label: string
  /** The `Status` pill's word, and its tone. */
  state: MessageKey
  tone: StatusRowTone
  /** The line under the name: a version, or what is wrong. */
  detail?: StatusText
  action?: StatusRowAction
  /**
   * The plan's rate limits, on the quota row only: which limit, how much of it is gone,
   * and when it turns over (unix SECONDS, raw). Raw because "resets in 2h14" needs a
   * translator and a clock, both the container's; this file stays free of either.
   */
  limits?: StatusRowLimit[]
  /** The tool's logo beside the name: the MCP servers', which are brands. */
  brand?: McpServerId
  /**
   * One line per part, folded under the row: each skill and its version. The row's own
   * state is their summary; these say which one.
   */
  items?: StatusRowItem[]
}

/** One part of a row, listed under it: a skill and its version. */
export interface StatusRowItem {
  id: string
  /** A name, not translated: `magic-start`. */
  label: string
  state: MessageKey
  tone: StatusRowTone
  /** The line beside the name: its version. */
  detail?: StatusText
}

/** One plan rate limit: the 5h session or the 7d week. */
export interface StatusRowLimit {
  id: 'session' | 'weekly'
  /** 0 to 100, as the statusLine reported it. The bar clamps. */
  percent: number
  resetsAt?: number
}

export type StatusGroupId = 'prerequisites' | 'gh' | 'mcp' | 'skills' | 'quota' | 'app'

export interface StatusGroup {
  id: StatusGroupId
  label: MessageKey
  rows: StatusRow[]
}

export type StatusVerdict = 'healthy' | 'degraded' | 'failed'

export interface StatusPanelModel {
  verdict: StatusVerdict
  /** The verdict in one sentence. */
  message: StatusText
  /**
   * Rows in red or orange: the count of things to fix, and the title bar's badge. A check
   * that could not run adds nothing to it: its rows are neutral, or the registry's. Nor
   * does the quota, whatever its tone (#381), nor a `claude` CLI only behind npm (#382).
   */
  issues: number
  groups: StatusGroup[]
  /** When `claude mcp list` last answered, or null when the MCP rows are the registry's. */
  mcpCheckedAt: number | null
}

export interface StatusPanelInput {
  /** Null while loading, or when the check never came back (`setupFailed`). */
  setup: SetupStatus | null
  setupFailed?: boolean
  /** What `getMcpServers` / `checkMcpHealth` answered. Null before either has. */
  mcp: { servers: McpServerState[]; report: McpHealthReport | null } | null
  /** `checkGhCli()`, or null before it answered. */
  gh: GhCliStatus | null
  /**
   * The app itself: the version running, the updater's last status, and the release
   * downloaded and waiting, which a later check's status does not erase (#380). No group
   * while the version is unknown.
   */
  app?: { version: string | null; status: UpdateStatus | null; pending?: string | null }
  /**
   * The Claude plan quota (#381): the last usage an agent reported that carried a limit
   * (`latestUsage`), undefined before any did. Absent from the input, no group at all:
   * the title bar's badge passes none, having no terminals, and counts the same.
   */
  quota?: { usage?: TerminalUsage }
}

/**
 * WHAT IS COPIED FOR A SERVER THAT NEEDS SIGNING IN AGAIN. The app cannot start an MCP
 * OAuth; Claude Code can, from `/mcp`. Pasted into the chat of an agent, the app sends it
 * to the TUI and switches to the terminal, where the dialog is (`AgentPane`'s
 * `opensInTerminal`); pasted into a terminal session, it is the same command.
 */
export const MCP_SIGN_IN_PROMPT = '/mcp'

/** `gh auth login` is interactive and opens a browser: the app suggests it, never runs it. */
export const GH_LOGIN_COMMAND = 'gh auth login'

/** Where a claude.ai connector is signed in: the account's own settings, not this machine. */
export const CLAUDE_AI_CONNECTORS_URL = 'https://claude.ai/settings/connectors'

/** Proper nouns, the same in every language. */
const MCP_SERVER_LABELS: Record<McpServerId, string> = { atlassian: 'Atlassian', github: 'GitHub', slack: 'Slack' }

/**
 * A tool that is absent or too old: install it if the app can, else the command to copy,
 * else the page to read. The three answers `SetupHealthCard` gives, in its order.
 */
function prerequisiteRepair(p: PrerequisiteStatus): StatusRowAction | undefined {
  if (p.installable) return { kind: 'install', prerequisite: p.id }
  if (p.installCommand) return { kind: 'copy', command: p.installCommand }
  if (p.docsUrl) return { kind: 'open', url: p.docsUrl, label: 'statusPanel.action.getIt' }
  return undefined
}

function prerequisiteRow(p: PrerequisiteStatus): StatusRow {
  const base = { id: `tool:${p.id}`, label: p.id }
  if (!p.installed) {
    // `gh` is not required: its absence costs `/magic:resolve` its threaded replies and
    // the GitHub MCP server its token. Still a fault, said in its own words.
    return {
      ...base,
      state: 'statusPanel.state.missing',
      tone: 'red',
      detail: { key: p.required ? 'statusPanel.detail.missing' : 'statusPanel.detail.missingOptional' },
      action: prerequisiteRepair(p),
    }
  }
  if (p.outdated) {
    return {
      ...base,
      state: 'statusPanel.state.outdated',
      tone: 'red',
      detail: { key: 'statusPanel.detail.outdated', vars: { version: p.version ?? '?', min: p.minVersion ?? '?' } },
      action: prerequisiteRepair(p),
    }
  }
  if (p.latest) return cliLatestRow(base, p.version, p.latest)
  return {
    ...base,
    state: 'statusPanel.state.ok',
    tone: 'green',
    detail: p.version ? { key: 'statusPanel.detail.version', vars: { version: p.version } } : undefined,
  }
}

/** An installed `claude` against npm's latest (#382): behind, current, or unknown. */
function cliLatestRow(
  base: { id: string; label: string },
  version: string | null,
  latest: NonNullable<PrerequisiteStatus['latest']>,
): StatusRow {
  const installed = version ?? '?'
  if (latest.behind && latest.version) {
    return {
      ...base,
      state: 'statusPanel.state.updateAvailable',
      tone: 'orange',
      detail: { key: 'statusPanel.detail.cliBehind', vars: { version: installed, latest: latest.version } },
      action: { kind: 'copy', command: latest.updateCommand },
    }
  }
  if (latest.version) {
    return { ...base, state: 'statusPanel.state.upToDate', tone: 'green', detail: { key: 'statusPanel.detail.version', vars: { version: installed } } }
  }
  return { ...base, state: 'statusPanel.state.latestUnknown', tone: 'neutral', detail: { key: 'statusPanel.detail.latestUnknown', vars: { version: installed } } }
}

/**
 * The `gh` sign-in. No row while `gh` itself is missing: the prerequisite row already
 * says so, and "signed out" under "not installed" would count the same fault twice.
 */
function ghRow(gh: GhCliStatus): StatusRow | null {
  // A check that could not run says nothing either way: a neutral row that says so, which
  // the badge does not count (#379). Before the `installed` test, which it leaves unknown.
  if (gh.checkFailed) {
    return {
      id: 'gh:auth',
      label: 'github.com',
      state: 'statusPanel.state.checkFailed',
      tone: 'neutral',
      detail: { key: 'statusPanel.detail.ghCheckFailed' },
    }
  }
  if (!gh.installed) return null
  if (gh.loggedIn) {
    return {
      id: 'gh:auth',
      label: 'github.com',
      state: 'statusPanel.state.signedIn',
      tone: 'green',
      detail: gh.account
        ? { key: 'statusPanel.detail.ghAccount', vars: { account: gh.account } }
        : { key: 'statusPanel.detail.ghSignedIn' },
    }
  }
  return {
    id: 'gh:auth',
    label: 'github.com',
    state: 'statusPanel.state.signedOut',
    tone: 'red',
    detail: { key: 'statusPanel.detail.ghSignedOut' },
    action: { kind: 'copy', command: GH_LOGIN_COMMAND },
  }
}

/**
 * SLACK ONLY WHEN IT IS THERE. A machine without Slack runs every skill, and a red row for
 * it would be a fault nobody has. "There" is registered on this machine, or a claude.ai
 * connector that answers: one that is not signed in, with nothing here, is a connector
 * the user never set up for this, not a broken Slack.
 */
function isShown(server: McpServerState): boolean {
  if (server.required) return true
  return server.status.state !== 'missing' || server.health?.state === 'connected'
}

function mcpRow(server: McpServerState): StatusRow {
  const view = mcpServerView(server)
  const base = { id: `mcp:${server.id}`, label: MCP_SERVER_LABELS[server.id], brand: server.id }
  switch (view.state) {
    case 'connected':
      return { ...base, state: 'statusPanel.state.connected', tone: 'green' }
    case 'connected-claude-ai':
      return { ...base, state: 'statusPanel.state.connectedClaudeAi', tone: 'green', detail: { key: 'statusPanel.detail.mcpClaudeAi' } }
    // Registered, not checked yet: green, as the plan has it. The note under the verdict
    // says the MCP rows are the registry's until a check, so green here reads "declared".
    case 'installed':
      return { ...base, state: 'statusPanel.state.registered', tone: 'green', detail: { key: 'statusPanel.detail.mcpUnchecked' } }
    case 'needs-auth':
    case 'failed': {
      const fault = {
        ...base,
        state: view.state === 'needs-auth' ? 'statusPanel.state.needsAuth' : 'statusPanel.state.failed',
        tone: 'red',
      } as const
      // A claude.ai connector is signed in on claude.ai: `/mcp` on this machine would not
      // reach it.
      if (view.claudeAi) {
        return {
          ...fault,
          detail: { key: 'statusPanel.detail.mcpNeedsAuthClaudeAi' },
          action: { kind: 'open', url: CLAUDE_AI_CONNECTORS_URL, label: 'statusPanel.action.openClaudeAi' },
        }
      }
      const action: StatusRowAction = { kind: 'copy', command: MCP_SIGN_IN_PROMPT }
      if (view.state === 'needs-auth') return { ...fault, detail: { key: 'statusPanel.detail.mcpNeedsAuth' }, action }
      return {
        ...fault,
        detail: view.detail
          ? { key: 'statusPanel.detail.mcpFailedWhy', vars: { detail: view.detail } }
          : { key: 'statusPanel.detail.mcpFailed' },
        action,
      }
    }
    // The user's own entry at another address: offered, never rewritten behind their back
    // (main/setup/mcp.ts). Orange, because it may well work.
    case 'legacy':
      return {
        ...base,
        state: 'statusPanel.state.legacy',
        tone: 'orange',
        detail: { key: 'statusPanel.detail.mcpLegacy' },
        action: { kind: 'provision', server: server.id, verb: 'migrate' },
      }
    case 'missing':
      return {
        ...base,
        state: 'statusPanel.state.notRegistered',
        tone: 'red',
        detail: { key: 'statusPanel.detail.mcpMissing' },
        action: { kind: 'provision', server: server.id, verb: 'register' },
      }
  }
}

/**
 * The MCP servers to show. The list `getMcpServers` gives when it answered — Atlassian is
 * already off it when its integration is — else the registry inside the setup status,
 * which is all the panel has. Atlassian is dropped here as well when the setup says the
 * integration is off: two sources, one rule.
 */
function mcpServers(input: StatusPanelInput): McpServerState[] {
  const integrations = input.setup?.integrations
  const servers = input.mcp
    ? input.mcp.servers
    : (input.setup?.mcpServers ?? []).map((status) => ({ id: status.id, required: true, status, health: null }))
  return servers.filter((server) => {
    if (server.id === 'atlassian' && integrations?.atlassian === false) return false
    if (server.id === 'github' && integrations?.github === false) return false
    return isShown(server)
  })
}

/**
 * `a` against `b`, numerically, segment by segment: -1, 0 or 1. The skills and the app
 * share one release number, `X.Y.Z`; a suffix (`-beta`) is ignored.
 */
function compareVersions(a: string, b: string): number {
  const segments = (v: string) => v.split(/[-+]/)[0].split('.').map((s) => parseInt(s, 10) || 0)
  const pa = segments(a)
  const pb = segments(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d < 0 ? -1 : 1
  }
  return 0
}

/**
 * One skill: missing, behind the app's release, current, or of an unknown version.
 * Behind only strictly: the skills update from the repository and may run AHEAD of an app
 * that has not restarted on its own update yet, which is not a fault.
 */
function skillItem(name: string, setup: SetupStatus, appVersion: string | null): StatusRowItem {
  const base = { id: `skill:${name}`, label: name }
  if (setup.missingSkills.includes(name)) {
    return { ...base, state: 'statusPanel.state.missing', tone: 'red' }
  }
  const version = setup.skillVersions?.[name] ?? null
  if (!version) return { ...base, state: 'statusPanel.state.installedSkill', tone: 'neutral' }
  const detail: StatusText = { key: 'statusPanel.detail.version', vars: { version } }
  if (!appVersion) return { ...base, state: 'statusPanel.state.installedSkill', tone: 'neutral', detail }
  if (compareVersions(version, appVersion) < 0) return { ...base, state: 'statusPanel.state.behind', tone: 'orange', detail }
  return { ...base, state: 'statusPanel.state.upToDate', tone: 'green', detail }
}

function skillsRow(setup: SetupStatus, appVersion: string | null): StatusRow {
  const names = [...setup.installedSkills, ...setup.missingSkills.filter((s) => !setup.installedSkills.includes(s))]
  const items = names.map((name) => skillItem(name, setup, appVersion))
  const base = { id: 'skills', label: 'Magic Slash', items }
  if (setup.missingSkills.length > 0) {
    return {
      ...base,
      state: 'statusPanel.state.missing',
      tone: 'red',
      detail: { key: 'statusPanel.detail.skillsMissing', vars: { names: setup.missingSkills.join(', ') } },
      action: { kind: 'reinstallSkills' },
    }
  }
  const behind = items.filter((item) => item.state === 'statusPanel.state.behind')
  if (behind.length > 0 && appVersion) {
    return {
      ...base,
      state: 'statusPanel.state.behind',
      tone: 'orange',
      detail: { key: 'statusPanel.detail.skillsBehind', vars: { count: behind.length, version: appVersion } },
      action: { kind: 'reinstallSkills' },
    }
  }
  const allCurrent = appVersion !== null && items.length > 0 && items.every((item) => item.tone === 'green')
  return {
    ...base,
    state: allCurrent ? 'statusPanel.state.upToDate' : 'statusPanel.state.ok',
    tone: 'green',
    detail: allCurrent
      ? { key: 'statusPanel.detail.skillsCurrent', vars: { count: items.length, version: appVersion } }
      : { key: 'statusPanel.detail.skillsInstalled', vars: { count: setup.installedSkills.length } },
  }
}

/**
 * THE APP'S OWN UPDATE. A release downloaded and postponed with "Later" waits on disk for
 * the next quit, and nothing else says so: orange, counted, with the restart. "Up to date"
 * only when the updater said so; anything else (a check or a transfer under way, a check
 * that failed, no answer yet) is neutral, the running version and nothing claimed.
 */
function appRow(version: string, status: UpdateStatus | null, pending: string | null): StatusRow {
  const base = { id: 'app', label: 'Magic Slash Desktop' }
  const ready = pending ?? (status?.type === 'downloaded' ? status.version : null)
  if (ready) {
    return {
      ...base,
      state: 'statusPanel.state.updateReady',
      tone: 'orange',
      detail: { key: 'statusPanel.detail.updateReady', vars: { version: ready } },
      action: { kind: 'installUpdate' },
    }
  }
  const detail: StatusText = { key: 'statusPanel.detail.version', vars: { version } }
  if (status?.type === 'not-available') return { ...base, state: 'statusPanel.state.upToDate', tone: 'green', detail }
  return { ...base, state: 'statusPanel.state.installed', tone: 'neutral', detail }
}

/**
 * THE CLAUDE PLAN QUOTA (#381). The numbers the sidebar usage card draws, from the same
 * pick (`latestUsage`): a bar per limit the statusLine carried, the 5h first.
 *
 * Its tone is the WORSE of the two, on `RateLimitBar`'s own thresholds, so the pill and
 * the bars under it cannot disagree: green below 65, orange from 65, red from 85. Before
 * any agent has reported a limit (or on an API account, which has none) the app does not
 * know, and says so in a neutral row rather than drawing two empty bars as if at 0%.
 */
function quotaRow(usage: TerminalUsage | undefined): StatusRow {
  const base = { id: 'quota', label: 'Claude' }
  const limits: StatusRowLimit[] = []
  if (typeof usage?.fiveHourPercent === 'number') {
    limits.push({ id: 'session', percent: usage.fiveHourPercent, resetsAt: usage.fiveHourResetsAt })
  }
  if (typeof usage?.sevenDayPercent === 'number') {
    limits.push({ id: 'weekly', percent: usage.sevenDayPercent, resetsAt: usage.sevenDayResetsAt })
  }
  if (limits.length === 0) {
    return { ...base, state: 'statusPanel.state.quotaUnknown', tone: 'neutral', detail: { key: 'statusPanel.detail.quotaUnknown' } }
  }
  // No clamp needed: a server reporting 103 is past the danger threshold all the same.
  const worst = Math.max(...limits.map((limit) => limit.percent))
  switch (progressTone(worst, LIMIT_THRESHOLDS)) {
    case 'danger':
      return { ...base, state: 'statusPanel.state.quotaCritical', tone: 'red', limits }
    case 'warning':
      return { ...base, state: 'statusPanel.state.quotaHigh', tone: 'orange', limits }
    default:
      return { ...base, state: 'statusPanel.state.quotaOk', tone: 'green', limits }
  }
}

/**
 * The groups that count toward the badge and the verdict: all but the quota. See the
 * header: nothing here repairs a quota, and the title bar, which counts, cannot see one.
 * Filtered by GROUP rather than by a flag on the row, so no other row can opt out of the
 * count by accident.
 */
const UNCOUNTED_GROUPS: ReadonlySet<StatusGroupId> = new Set(['quota'])

/**
 * The one row-level exception (#382): the "update available" state, which only the
 * `claude` row wears. Its red states (missing, too old) still count. See the header for why.
 */
function isCounted(row: StatusRow): boolean {
  if (row.tone !== 'red' && row.tone !== 'orange') return false
  return row.state !== 'statusPanel.state.updateAvailable'
}

export function statusPanelModel(input: StatusPanelInput): StatusPanelModel {
  const groups: StatusGroup[] = []
  const { setup, gh } = input

  if (setup) {
    groups.push({ id: 'prerequisites', label: 'statusPanel.group.prerequisites', rows: setup.prerequisites.map(prerequisiteRow) })
  }
  const ghAuth = gh ? ghRow(gh) : null
  if (ghAuth) groups.push({ id: 'gh', label: 'statusPanel.group.gh', rows: [ghAuth] })
  const servers = mcpServers(input)
  if (servers.length > 0) groups.push({ id: 'mcp', label: 'statusPanel.group.mcp', rows: servers.map(mcpRow) })
  if (setup) groups.push({ id: 'skills', label: 'statusPanel.group.skills', rows: [skillsRow(setup, input.app?.version ?? null)] })
  // Before the app: what the skills need comes first, the app's own update last.
  if (input.quota) groups.push({ id: 'quota', label: 'statusPanel.group.quota', rows: [quotaRow(input.quota.usage)] })
  if (input.app?.version) {
    groups.push({ id: 'app', label: 'statusPanel.group.app', rows: [appRow(input.app.version, input.app.status, input.app.pending ?? null)] })
  }

  const issues = groups
    .filter((group) => !UNCOUNTED_GROUPS.has(group.id))
    .reduce((n, group) => n + group.rows.filter(isCounted).length, 0)
  const report = input.mcp?.report ?? null

  let verdict: StatusVerdict
  let message: StatusText
  if (input.setupFailed) {
    verdict = 'failed'
    message = { key: 'statusPanel.verdict.setupFailed' }
  } else if (report && !report.ok) {
    verdict = 'failed'
    message = { key: 'statusPanel.verdict.mcpCheckFailed' }
  } else if (gh?.checkFailed) {
    verdict = 'failed'
    message = { key: 'statusPanel.verdict.ghCheckFailed' }
  } else if (issues > 0) {
    verdict = 'degraded'
    message = issues === 1
      ? { key: 'statusPanel.verdict.degradedOne' }
      : { key: 'statusPanel.verdict.degradedMany', vars: { count: issues } }
  } else {
    verdict = 'healthy'
    message = { key: 'statusPanel.verdict.healthy' }
  }

  return { verdict, message, issues, groups, mcpCheckedAt: report?.ok ? report.checkedAt : null }
}
