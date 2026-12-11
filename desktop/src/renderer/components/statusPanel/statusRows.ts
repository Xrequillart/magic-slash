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
}

export type StatusGroupId = 'prerequisites' | 'gh' | 'mcp' | 'skills' | 'app'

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
   * that could not run adds nothing to it: its rows are neutral, or the registry's.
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
  return {
    ...base,
    state: 'statusPanel.state.ok',
    tone: 'green',
    detail: p.version ? { key: 'statusPanel.detail.version', vars: { version: p.version } } : undefined,
  }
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
  const base = { id: `mcp:${server.id}`, label: MCP_SERVER_LABELS[server.id] }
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

function skillsRow(setup: SetupStatus): StatusRow {
  if (setup.missingSkills.length > 0) {
    return {
      id: 'skills',
      label: 'Magic Slash',
      state: 'statusPanel.state.missing',
      tone: 'red',
      detail: { key: 'statusPanel.detail.skillsMissing', vars: { names: setup.missingSkills.join(', ') } },
      action: { kind: 'reinstallSkills' },
    }
  }
  return {
    id: 'skills',
    label: 'Magic Slash',
    state: 'statusPanel.state.ok',
    tone: 'green',
    detail: { key: 'statusPanel.detail.skillsInstalled', vars: { count: setup.installedSkills.length } },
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
  if (setup) groups.push({ id: 'skills', label: 'statusPanel.group.skills', rows: [skillsRow(setup)] })
  if (input.app?.version) {
    groups.push({ id: 'app', label: 'statusPanel.group.app', rows: [appRow(input.app.version, input.app.status, input.app.pending ?? null)] })
  }

  const issues = groups.reduce((n, group) => n + group.rows.filter((row) => row.tone === 'red' || row.tone === 'orange').length, 0)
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
