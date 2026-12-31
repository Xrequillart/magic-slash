import type { InvitationStatus } from '../types'
import { SETTING_GROUPS, type AdminUserSettings } from './settingsCatalog'
import type {
  AdminAgent, AdminInstallation, AdminOrg, AdminOrgInvitation, AdminOrgMember, AdminRepository, AdminUser,
  AdminUserOrg, AdminUserProfile,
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
