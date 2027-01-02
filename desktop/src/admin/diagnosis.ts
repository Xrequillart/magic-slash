import { localeOf, t as translate, type MessageKey } from '../i18n'
import { TOOL_NEEDS } from '../toolNeeds'
import {
  OPTIONAL_MCP_SERVER_IDS, type LanguageId, type McpServerId, type PrerequisiteId, type SkillsUpdateErrorCode,
} from '../types'
import { SKILLS } from '../workflow/skills'
import { QUIET_DAYS } from './rollups'
import type { AdminInstallation, AdminMachineHealth, AdminUserRecord } from './types'
import { compareVersions, versionStanding } from './versions'

/**
 * What is wrong on one person's side, in sentences, the most serious first.
 *
 * Pure: the clock, the language and the latest release are passed in.
 *
 * NO ANSWER IS NOT A GOOD ANSWER. A null in a report means the check could not tell, so what
 * it was about is listed under `notChecked` and never left out, which would read as healthy.
 * Some nulls are no missing answer though: the folder of a repository with no path, or the
 * health of Slack, which nothing depends on.
 */

export type FindingSeverity = 'blocking' | 'warning' | 'info'

export type FindingKind =
  | 'toolMissing' | 'toolOutdated' | 'skillMissing' | 'notConnected'
  | 'appBehind' | 'skillVersion' | 'skillsUpdate' | 'repoUnbound' | 'repoFolderGone' | 'skillFailed'
  | 'noReport' | 'reportOld' | 'notChecked' | 'noMac'

export interface Finding {
  kind: FindingKind
  severity: FindingSeverity
  /** The Mac it is about. Null for what belongs to the person, such as a run. */
  deviceId: string | null
  sentence: string
  fix: string
}

export interface DiagnosisContext {
  /** The latest release, or null when it is not known: "behind" is then not checked. */
  released: string | null
  now: number
  lang: LanguageId
}

/** One Mac, from either side: each of the two rows can exist without the other. */
interface Mac {
  deviceId: string
  label: string
  installation?: AdminInstallation
  health?: AdminMachineHealth
}

type Say = (key: MessageKey, vars?: Record<string, string>) => string

const SEVERITY: Record<FindingKind, FindingSeverity> = {
  toolMissing: 'blocking', toolOutdated: 'blocking', skillMissing: 'blocking', notConnected: 'blocking',
  appBehind: 'warning', skillVersion: 'warning', skillsUpdate: 'warning', repoUnbound: 'warning',
  repoFolderGone: 'warning', skillFailed: 'warning',
  noReport: 'info', reportOld: 'info', notChecked: 'info', noMac: 'info',
}

/** A kind says one thing, except a missing connection, which says why. */
type PlainKind = Exclude<FindingKind, 'notConnected'>
type FindingMessage = PlainKind | 'notConfigured' | 'needsAuth' | 'connectionFailed'

const SEVERITY_ORDER: Record<FindingSeverity, number> = { blocking: 0, warning: 1, info: 2 }

const TOOL_NAMES: Record<PrerequisiteId, string> = {
  claude: 'Claude Code', node: 'Node.js', git: 'Git', jq: 'jq', gh: 'GitHub CLI',
}

const REQUIRED_TOOLS = (Object.keys(TOOL_NEEDS) as PrerequisiteId[]).filter((id) => TOOL_NEEDS[id].required)

const SERVER_NAMES: Record<McpServerId, string> = { github: 'GitHub', atlassian: 'Jira', slack: 'Slack' }

/** The servers the skills work through, not the extras nobody has to connect. */
const REQUIRED_SERVERS = (Object.keys(SERVER_NAMES) as McpServerId[]).filter((id) => !OPTIONAL_MCP_SERVER_IDS.includes(id))

const UPDATE_ERRORS: Record<SkillsUpdateErrorCode, MessageKey> = {
  network: 'backoffice.finding.skillsUpdate.network',
  http: 'backoffice.finding.skillsUpdate.http',
  disk: 'backoffice.finding.skillsUpdate.disk',
  unknown: 'backoffice.finding.skillsUpdate.unknown',
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Every Mac either list knows, the one used last first. */
function macsOf(record: AdminUserRecord, say: Say): Mac[] {
  const byId = new Map<string, Omit<Mac, 'label'>>()
  for (const installation of record.installations) {
    byId.set(installation.deviceId, { deviceId: installation.deviceId, installation })
  }
  for (const health of record.machineHealth) {
    byId.set(health.deviceId, { ...byId.get(health.deviceId), deviceId: health.deviceId, health })
  }
  const macs = [...byId.values()]
  const nameOf = (mac: Omit<Mac, 'label'>) => mac.installation?.deviceName || say('backoffice.device.unknown')
  const lastSeen = (mac: Omit<Mac, 'label'>) =>
    Date.parse(mac.installation?.lastSeenAt ?? mac.health?.checkedAt ?? '') || 0
  return macs
    .map((mac) => {
      const name = nameOf(mac)
      // Two Macs of the same name, or of none: a piece of their id tells them apart.
      const twin = macs.some((other) => other !== mac && nameOf(other) === name)
      const label = twin ? `${name} (${mac.deviceId.slice(0, 8)})` : name
      return { ...mac, label }
    })
    .sort((a, b) => lastSeen(b) - lastSeen(a))
}

function finding(
  say: Say, deviceId: string | null, kind: FindingKind, message: FindingMessage, vars: Record<string, string> = {},
): Finding {
  return {
    kind, severity: SEVERITY[kind], deviceId,
    sentence: say(`backoffice.finding.${message}`, vars), fix: say(`backoffice.finding.${message}.fix`, vars),
  }
}

/** What is wrong with this person's setup. Empty when everything was checked and is fine. */
export function listFindings(record: AdminUserRecord, { released, now, lang }: DiagnosisContext): Finding[] {
  const say: Say = (key, vars) => translate(key, lang, vars)
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' })

  const findings: Finding[] = []
  const macs = macsOf(record, say)
  for (const mac of macs) findings.push(...macFindings(mac, record, { released, now, say, day }))

  if (macs.length === 0) findings.push(finding(say, null, 'noMac', 'noMac'))

  for (const run of record.skillRuns) {
    if (run.outcome !== 'failed') continue
    findings.push(finding(say, null, 'skillFailed', 'skillFailed', { name: run.skill, date: day(run.occurredAt) }))
  }

  // A stable sort: within a severity, the Macs stay in the order they were used.
  return findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
}

function macFindings(
  mac: Mac,
  record: AdminUserRecord,
  { released, now, say, day }: { released: string | null; now: number; say: Say; day: (iso: string) => string },
): Finding[] {
  const findings: Finding[] = []
  const unchecked: string[] = []
  const add = (kind: PlainKind, vars: Record<string, string> = {}) => {
    findings.push(finding(say, mac.deviceId, kind, kind, { mac: mac.label, ...vars }))
  }
  /** One finding for the whole list, and none for an empty one. */
  const addList = (kind: PlainKind, names: string[]) => {
    if (names.length > 0) add(kind, { names: names.join(', ') })
  }

  const report = mac.health?.report
  if (report) {
    const missingTools: string[] = []
    for (const id of REQUIRED_TOOLS) {
      const name = TOOL_NAMES[id]
      const min = TOOL_NEEDS[id].minMajor
      const tool = report.tools.find((candidate) => candidate.id === id)
      if (tool?.installed === false) missingTools.push(name)
      else if (tool?.installed !== true) unchecked.push(name)
      else if (min !== undefined && tool.outdated === true) {
        add('toolOutdated', {
          name, version: tool.version ?? '?', min: String(min),
        })
      } else if (min !== undefined && tool.outdated !== false) unchecked.push(name)
    }
    addList('toolMissing', missingTools)

    const missingSkills = report.skills.filter((skill) => skill.installed === false).map((skill) => skill.name)
    addList('skillMissing', missingSkills)

    for (const id of REQUIRED_SERVERS) {
      const name = SERVER_NAMES[id]
      const server = report.mcp.servers.find((candidate) => candidate.id === id)
      if (id === 'atlassian') {
        // Turned off for the account, or left out of a list that has the others, which is how
        // a report says it was off on that Mac.
        if (record.profile?.settings.atlassianIntegrationEnabled === false) continue
        if (!server && report.mcp.servers.length > 0) continue
      }
      if (server?.health === 'connected') continue
      const fault = server?.registration === 'missing' ? 'notConfigured'
        : server?.health === 'needs-auth' ? 'needsAuth'
          : server?.health === 'failed' ? 'connectionFailed'
            : null
      if (fault) findings.push(finding(say, mac.deviceId, 'notConnected', fault, { mac: mac.label, name }))
      else unchecked.push(name)
    }
  }

  const appVersion = mac.installation?.appVersion ?? report?.appVersion ?? null
  const standing = released ? versionStanding(appVersion, released) : 'unknown'
  if (standing === 'behind') {
    add('appBehind', {
      version: appVersion ?? '?', latest: released ?? '?',
    })
  } else if (standing === 'unknown') unchecked.push(say('backoffice.finding.notChecked.latestVersion'))

  if (!report) {
    add('noReport', { version: appVersion ?? '?' })
  } else {
    // A skill left out is an answer missing, except from an app behind the release: it may
    // date from before that skill, and `appBehind` already says so.
    const mayPredate = released !== null && versionStanding(report.appVersion, released) === 'behind'
    const incomplete = !mayPredate && SKILLS.some((name) => !report.skills.some((skill) => skill.name === name))
    if (incomplete || report.skills.length === 0 || report.skills.some((skill) => typeof skill.installed !== 'boolean')) {
      unchecked.push(say('backoffice.finding.notChecked.skills'))
    }
    // Against the app of the SAME report: the installation row moves on its own, and can be a
    // release ahead of the skills this report describes.
    const installed = report.skills.filter((skill) => skill.installed === true)
    const expected = report.appVersion
    if (installed.some((skill) => !skill.version || !expected)) {
      unchecked.push(say('backoffice.finding.notChecked.skillVersions'))
    }
    const astray = installed.filter((skill) => skill.version && expected && compareVersions(skill.version, expected) !== 0)
    if (expected && astray.length > 0) {
      add('skillVersion', {
        version: expected, names: astray.map((skill) => `${skill.name} ${skill.version}`).join(', '),
      })
    }

    const errors = [report.skillsUpdate.error, ...report.skills.map((skill) => skill.error)].filter((code) => !!code)
    if (errors.length > 0) {
      const reasons = new Set(errors.map((code) => say(UPDATE_ERRORS[code as SkillsUpdateErrorCode] ?? UPDATE_ERRORS.unknown)))
      add('skillsUpdate', {
        reasons: [...reasons].join(', '),
      })
    } else if (!report.skillsUpdate.finished) unchecked.push(say('backoffice.finding.notChecked.skillsUpdate'))

    // From the repositories the person has today: one they left since is no longer a problem.
    const unbound: string[] = []
    const gone: string[] = []
    let unknownFolder = false
    for (const repository of record.repositories) {
      const folder = report.repositories.find((candidate) => candidate.id === repository.id)
      if (folder?.hasPath === false) unbound.push(repository.name)
      else if (folder?.hasPath === true && folder.folderExists === false) gone.push(repository.name)
      else if (folder?.hasPath !== true || folder.folderExists !== true) unknownFolder = true
    }
    addList('repoUnbound', unbound)
    addList('repoFolderGone', gone)
    if (unknownFolder) unchecked.push(say('backoffice.finding.notChecked.repos'))
  }

  // The app sends a report at launch, then only when it differs, so an old date says the state
  // has not been confirmed since, not that it was wrong.
  if (mac.health && now - Date.parse(mac.health.checkedAt) > QUIET_DAYS * DAY_MS) {
    add('reportOld', {
      date: day(mac.health.checkedAt),
    })
  }

  addList('notChecked', unchecked)
  return findings
}
