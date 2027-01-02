import type { InvitationStatus, MachineHealthReport, MembershipRole } from '../types'
import type { AdminUserSettings } from './settingsCatalog'

/**
 * What the back-office reads, as the renderer holds it. Every one of these comes from an
 * `admin_*` function of the database, which checks on its own that the caller is a
 * platform admin: the entry being hidden in the app is comfort, never the lock.
 */

export interface AdminUser {
  userId: string
  email: string | null
  createdAt: string | null
  lastSignInAt: string | null
  /** From `profiles`; null for a user who never filled one in. */
  name: string | null
  role: string | null
  deviceCount: number
  latestAppVersion: string | null
  latestLastSeenAt: string | null
  orgCount: number
  orgNames: string[]
  repoCount: number
  agentCount: number
  activeAgentCount: number
}

export interface AdminInstallation {
  userId: string
  email: string | null
  deviceId: string
  deviceName: string | null
  appVersion: string
  platform: string | null
  arch: string | null
  lastSeenAt: string
  appVersionUpdatedAt: string | null
}

/** What one Mac says of itself. It may have no installation row, and the other way round. */
export interface AdminMachineHealth {
  userId: string
  deviceId: string
  report: MachineHealthReport
  checkedAt: string
}

/** The last run of one skill. Bound to the person: a run does not say which Mac it was on. */
export interface AdminSkillRun {
  skill: string
  occurredAt: string
  /** Null for a run still open, or never closed. */
  endedAt: string | null
  /** Null when nothing said how it ended, which is not a success. */
  outcome: 'success' | 'failed' | 'cancelled' | null
}

export interface AdminUserProfile {
  userId: string
  email: string | null
  createdAt: string | null
  lastSignInAt: string | null
  name: string | null
  role: string | null
  settings: AdminUserSettings
}

/** One organization as one of its members sees it: the role and the date are theirs. */
export interface AdminUserOrg {
  orgId: string
  name: string
  role: MembershipRole
  archivedAt: string | null
  createdAt: string | null
}

export interface AdminOrg {
  orgId: string
  name: string
  createdBy: string | null
  /** Null once the creator's account is deleted, which the organization survives. */
  createdByEmail: string | null
  archivedAt: string | null
  createdAt: string | null
  memberCount: number
  adminCount: number
  repoCount: number
  agentCount: number
  pendingInvitationCount: number
}

export interface AdminOrgMember {
  userId: string
  email: string | null
  name: string | null
  role: MembershipRole
  createdAt: string | null
}

/** Never carries the token: the function that lists them does not return it. */
export interface AdminOrgInvitation {
  id: string
  email: string
  role: MembershipRole
  status: InvitationStatus
  invitedByEmail: string | null
  expiresAt: string | null
  acceptedAt: string | null
  createdAt: string | null
}

export interface AdminAgent {
  id: string
  name: string
  ticketId: string | null
  status: string | null
  branchName: string | null
  baseBranch: string | null
  orgId: string | null
  shared: boolean
  archivedAt: string | null
  createdAt: string | null
  repoNames: string[]
}

export interface AdminRepository {
  id: string
  name: string
  orgId: string | null
  orgName: string | null
  keywords: string[]
  /** Whether at least one of their machines has bound it to a folder. */
  hasPath: boolean
  createdAt: string | null
}

/** Everything the three lists are drawn from, read together. */
export interface AdminOverview {
  users: AdminUser[]
  orgs: AdminOrg[]
  installations: AdminInstallation[]
}

export interface AdminUserRecord {
  /** Null when the account no longer exists. */
  profile: AdminUserProfile | null
  installations: AdminInstallation[]
  orgs: AdminUserOrg[]
  agents: AdminAgent[]
  repositories: AdminRepository[]
  machineHealth: AdminMachineHealth[]
  /** A skill never run is absent. */
  skillRuns: AdminSkillRun[]
}

export interface AdminOrgRecord {
  members: AdminOrgMember[]
  invitations: AdminOrgInvitation[]
  /** Runs per skill, all time. A skill never run is absent rather than zero. */
  skills: Record<string, number>
}
