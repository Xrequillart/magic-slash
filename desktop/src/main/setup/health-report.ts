import type {
  MachineHealthReport,
  McpServerHealth,
  McpServerId,
  McpServerStatus,
  PrerequisiteId,
  PrerequisiteStatus,
  SetupHealthSnapshot,
  SkillsUpdateErrorCode,
} from '../../types'
import { SKILLS } from '../../workflow/skills'
import type { SkillsUpdateState } from '../skills-updater'

/**
 * WHAT A MAC'S HEALTH REPORT HOLDS (#415), and the one place that decides it.
 *
 * The report leaves the machine, and everything it is made from holds things that must not:
 * a repository's path, the `gh` account, the URL or the command of an MCP server, an error
 * message quoting a folder. So this is a WHITELIST, written as one:
 *
 * - FIELD BY FIELD, never a spread. A field added tomorrow to `PrerequisiteStatus` or to
 *   `McpServerState` stays here until somebody writes its name below.
 * - EVERY STRING IS CHECKED, even those the types already promise. An id or a state is one of
 *   a closed set, a version matches a strict pattern, a repository id is a uuid. What does
 *   not pass becomes null, or its row is left out. A type is erased at run time, and two of
 *   these strings are cut out of a command's output or a file's text.
 * - BOUNDED. Lists are capped so that a report always fits the size check of the table
 *   (`machine_health_reports_report_size_check`): one refused for its size would be refused
 *   at every launch, and say nothing.
 * - SORTED, so that the same state always gives the same text: that is what the reporter
 *   compares to decide whether there is anything to send.
 *
 * PURE: no fs, no electron. What has to be read from the disk is read by health-facts.ts.
 */

/** The size check of the table, in bytes of the jsonb's text. */
export const REPORT_MAX_BYTES = 32_768

/** Far above any real configuration, and what keeps the report under the size above. */
export const MAX_REPOSITORIES = 200

/** One shipped skill, as found on disk. */
export interface SkillFile {
  name: string
  /** Null when the system would not say (a permission, a disk error). */
  installed: boolean | null
  /** Its SKILL.md, whole: only the version in its title is taken from it. */
  content: string | null
}

/** One configured repository, as found on this Mac. */
export interface RepositoryFolder {
  /** `repositories.id`. Absent for an entry the cloud does not know yet, which is left out. */
  id: string | undefined
  hasPath: boolean
  folderExists: boolean | null
}

export interface HealthReportInputs {
  macosVersion: string
  appVersion: string
  prerequisites: PrerequisiteStatus[]
  /** The last answer of the background setup check. */
  health: SetupHealthSnapshot
  skillFiles: SkillFile[]
  /** The last finished `updateSkills()` run, null while none has finished. */
  skillsUpdate: SkillsUpdateState | null
  repositories: RepositoryFolder[]
}

// Records rather than arrays: an id or a state added to the type does not compile until it
// is here too, where an array would quietly drop it from every report.
const TOOL_IDS: Record<PrerequisiteId, true> = { claude: true, node: true, git: true, jq: true, gh: true }
const MCP_IDS: Record<McpServerId, true> = { atlassian: true, github: true, slack: true }
const REGISTRATIONS: Record<McpServerStatus['state'], true> = { configured: true, missing: true, legacy: true }
const HEALTH_STATES: Record<McpServerHealth['state'], true> = { connected: true, 'needs-auth': true, failed: true, unknown: true }
const ERROR_CODES: Record<SkillsUpdateErrorCode, true> = { network: true, http: true, disk: true, unknown: true }

/** `value` if it is one of the set, else null. `hasOwn`, or `constructor` would pass. */
function known<T extends string>(set: Record<T, true>, value: unknown): T | null {
  return typeof value === 'string' && Object.hasOwn(set, value) ? (value as T) : null
}

/** An error code; one that is not ours still says that something failed. */
function errorCode(value: unknown): SkillsUpdateErrorCode | null {
  if (value === null || value === undefined) return null
  return known(ERROR_CODES, value) ?? 'unknown'
}

/** A boolean, or null for anything else. */
function flag(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

/**
 * Two or three numbers and nothing else. Anchored at both ends and short, so that no banner,
 * path or key can ride along, and not four numbers, which would let an IP address through.
 */
const VERSION = /^\d{1,5}\.\d{1,5}(?:\.\d{1,5})?$/

function version(value: unknown): string | null {
  return typeof value === 'string' && VERSION.test(value) ? value : null
}

/** `# magic-slash v0.156.0 - /start`: the title every shipped SKILL.md carries. */
const SKILL_TITLE = /^# magic-slash v(\d{1,5}\.\d{1,5}\.\d{1,5}) - /m

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Plain code-unit order: a locale's would make the same state read differently on two Macs. */
function byKey<T>(key: (item: T) => string): (a: T, b: T) => number {
  return (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)
}

function tools(statuses: PrerequisiteStatus[]): MachineHealthReport['tools'] {
  const rows: MachineHealthReport['tools'] = []
  for (const status of statuses) {
    const id = known(TOOL_IDS, status.id)
    if (!id) continue
    // A probe that ran out of time did not find the tool absent: it found nothing out.
    const installed = status.checkFailed ? null : flag(status.installed)
    // A minimum to hold, and no version to hold it against: unknown, not "recent enough".
    const undecided = installed === null || (installed && status.minVersion !== null && status.version === null)
    rows.push({
      id,
      installed,
      version: installed ? version(status.version) : null,
      outdated: undecided ? null : flag(status.outdated),
    })
  }
  return rows.sort(byKey((row) => row.id))
}

function mcp(snapshot: SetupHealthSnapshot['mcp']): MachineHealthReport['mcp'] {
  if (!snapshot) return { registryReadable: false, checkOk: null, servers: [] }
  const servers: MachineHealthReport['mcp']['servers'] = []
  for (const server of snapshot.servers) {
    const id = known(MCP_IDS, server.id)
    if (!id) continue
    servers.push({
      id,
      // Nobody could look: unknown, where `state` says `missing`.
      registration: server.status.registryUnreadable ? null : known(REGISTRATIONS, server.status.state),
      // Its state alone. `name`, `target` and `detail` are the CLI's words, and may be a
      // connector of the person's own, a URL or an error.
      health: known(HEALTH_STATES, server.health?.state),
    })
  }
  return {
    registryReadable: !snapshot.servers.some((server) => server.status.registryUnreadable),
    checkOk: flag(snapshot.report?.ok),
    servers: servers.sort(byKey((row) => row.id)),
  }
}

/**
 * From OUR list, not from what is on disk: that folder is shared with the person's own
 * skills, and walking it is how one of their names would end up in here.
 */
function skills(files: SkillFile[], update: HealthReportInputs['skillsUpdate']): MachineHealthReport['skills'] {
  return SKILLS.map((name) => {
    const file = files.find((candidate) => candidate.name === name)
    return {
      name,
      installed: flag(file?.installed),
      version: version(file?.content?.match(SKILL_TITLE)?.[1]),
      error: errorCode(update?.skillErrors[name]),
    }
  }).sort(byKey((row) => row.name))
}

function repositories(folders: RepositoryFolder[]): MachineHealthReport['repositories'] {
  const rows: MachineHealthReport['repositories'] = []
  for (const folder of folders) {
    if (typeof folder.id !== 'string' || !UUID.test(folder.id)) continue
    const hasPath = folder.hasPath === true
    rows.push({ id: folder.id, hasPath, folderExists: hasPath ? flag(folder.folderExists) : null })
  }
  // Sorted BEFORE the cap, so that the ones kept do not depend on the order they came in.
  return rows.sort(byKey((row) => row.id)).slice(0, MAX_REPOSITORIES)
}

export function buildHealthReport(inputs: HealthReportInputs): MachineHealthReport {
  const { gh } = inputs.health
  return {
    macosVersion: version(inputs.macosVersion),
    appVersion: version(inputs.appVersion),
    tools: tools(inputs.prerequisites),
    // Whether, never who: `gh.account` is a name.
    gh: { signedIn: !gh || gh.checkFailed ? null : flag(gh.loggedIn) },
    mcp: mcp(inputs.health.mcp),
    skillsUpdate: {
      finished: inputs.skillsUpdate !== null,
      error: errorCode(inputs.skillsUpdate?.treeError),
    },
    skills: skills(inputs.skillFiles, inputs.skillsUpdate),
    repositories: repositories(inputs.repositories),
  }
}
