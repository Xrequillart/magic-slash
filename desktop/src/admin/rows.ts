import type { InvitationStatus, MachineHealthReport } from '../types'
import { SETTING_GROUPS, type AdminUserSettings } from './settingsCatalog'
import type {
  AdminAgent, AdminInstallation, AdminMachineHealth, AdminOrg, AdminOrgInvitation, AdminOrgMember, AdminRepository,
  AdminSkillRun, AdminUser, AdminUserOrg, AdminUserProfile,
} from './types'

/**
 * The database's rows into the shapes of `types.ts`.
 *
 * Every column is named by hand on neither side: the shapes ARE the columns in camelCase,
 * so one rename rule covers them all and only what is not a plain rename is spelled out.
 */
export type DbRow = Record<string, unknown>

export function camelKeys(row: DbRow): DbRow {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()), value]),
  )
}

export const toUser = (row: DbRow): AdminUser =>
  ({ ...camelKeys(row), orgNames: row.org_names ?? [] }) as unknown as AdminUser

export const toInstallation = (row: DbRow): AdminInstallation => camelKeys(row) as unknown as AdminInstallation

export const toUserOrg = (row: DbRow): AdminUserOrg => camelKeys(row) as unknown as AdminUserOrg

export const toOrg = (row: DbRow): AdminOrg => camelKeys(row) as unknown as AdminOrg

export const toOrgMember = (row: DbRow): AdminOrgMember => camelKeys(row) as unknown as AdminOrgMember

export const toAgent = (row: DbRow): AdminAgent =>
  ({ ...camelKeys(row), repoNames: row.repo_names ?? [] }) as unknown as AdminAgent

export const toRepository = (row: DbRow): AdminRepository =>
  ({ ...camelKeys(row), keywords: row.keywords ?? [], hasPath: row.has_path === true }) as unknown as AdminRepository

export const toSkillRun = (row: DbRow): AdminSkillRun => camelKeys(row) as unknown as AdminSkillRun

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The objects of a list. Anything else in it, or no list at all, is nothing. */
const records = <T>(value: unknown): T[] => (Array.isArray(value) ? value.filter(isRecord) : []) as T[]

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/** A version is compared piece by piece, so one that is no text is no version. */
const versioned = <T extends { version: string | null }>(value: unknown): T[] =>
  records<T>(value).map((item) => ({ ...item, version: textOrNull(item.version) }))

/**
 * A report as this app knows it, out of one another version may have written. What is not
 * there becomes unknown, which is what null means everywhere in a report, and never a throw:
 * the Mac with the odd report is the one somebody is trying to help.
 */
function toReport(value: unknown): MachineHealthReport {
  const report = isRecord(value) ? value : {}
  const gh = isRecord(report.gh) ? report.gh : {}
  const mcp = isRecord(report.mcp) ? report.mcp : {}
  const update = isRecord(report.skillsUpdate) ? report.skillsUpdate : {}
  return {
    macosVersion: textOrNull(report.macosVersion),
    appVersion: textOrNull(report.appVersion),
    tools: versioned(report.tools),
    gh: { signedIn: (gh.signedIn ?? null) as boolean | null },
    mcp: {
      registryReadable: mcp.registryReadable === true,
      checkOk: (mcp.checkOk ?? null) as boolean | null,
      servers: records(mcp.servers),
    },
    skillsUpdate: {
      finished: update.finished === true,
      error: (update.error ?? null) as MachineHealthReport['skillsUpdate']['error'],
    },
    skills: versioned(report.skills),
    repositories: records(report.repositories),
  }
}

export const toMachineHealth = (row: DbRow): AdminMachineHealth =>
  ({ ...camelKeys(row), report: toReport(row.report) }) as unknown as AdminMachineHealth

/**
 * One account and its settings, which the function returns as one flat row. A setting the
 * database does not return yet (the app is ahead of it) reads as never chosen.
 */
export function toUserProfile(row: DbRow): AdminUserProfile {
  const flat = camelKeys(row)
  const settings = Object.fromEntries(
    SETTING_GROUPS.flatMap((group) => group.fields.map((field) => [field, flat[field] ?? null])),
  ) as unknown as AdminUserSettings
  const { userId, email, createdAt, lastSignInAt, name, role } = flat as unknown as AdminUserProfile
  return { userId, email, createdAt, lastSignInAt, name, role, settings }
}

/**
 * The database cannot store "expired" on its own: nothing runs when the date passes. Every
 * reader works it out, here as in `main/cloud/org.ts`.
 */
export function toInvitation(row: DbRow, now: number): AdminOrgInvitation {
  const invitation = camelKeys(row) as unknown as AdminOrgInvitation
  const { status, expiresAt } = invitation
  const expired = status === 'pending' && expiresAt !== null && Date.parse(expiresAt) < now
  return { ...invitation, status: expired ? ('expired' satisfies InvitationStatus) : status }
}
