import type { MembershipRole } from '../../types'
import type { AdminOrgRecord, AdminOverview, AdminUserRecord } from '../../admin/types'
import {
  toAgent, toInstallation, toInvitation, toMachineHealth, toOrg, toOrgMember, toRepository, toSkillRun, toUser,
  toUserOrg, toUserProfile, type DbRow,
} from '../../admin/rows'
import { getAuthedClient } from './auth'

/**
 * The back-office's reads and writes. No table is touched directly: each call is an
 * `admin_*` function that checks `is_platform_admin()` before answering, so what this
 * file does cannot widen what an account may see.
 *
 * A FAILED READ THROWS, with the database's own message. An empty list would say "nobody",
 * which is a different answer and the wrong one to act on.
 */
async function call(fn: string, args?: Record<string, unknown>): Promise<unknown> {
  const client = await getAuthedClient()
  if (!client) throw new Error('Cloud features are not available')
  const { data, error } = await client.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data
}

async function rows(fn: string, args?: Record<string, unknown>): Promise<DbRow[]> {
  return ((await call(fn, args)) ?? []) as DbRow[]
}

/** Whether the signed-in account runs the platform. Anything but a clear yes is a no. */
export async function isPlatformAdmin(): Promise<boolean> {
  try {
    return (await call('is_platform_admin')) === true
  } catch {
    return false
  }
}

export async function readOverview(): Promise<AdminOverview> {
  const [users, orgs, installations] = await Promise.all([
    rows('admin_list_users'),
    rows('admin_list_orgs'),
    rows('admin_list_installations', { p_user_id: null }),
  ])
  return { users: users.map(toUser), orgs: orgs.map(toOrg), installations: installations.map(toInstallation) }
}

export async function readUser(userId: string): Promise<AdminUserRecord> {
  const args = { p_user_id: userId }
  const [profile, installations, orgs, agents, repositories, machineHealth, skillRuns] = await Promise.all([
    rows('admin_get_user', args),
    rows('admin_list_installations', args),
    rows('admin_list_user_orgs', args),
    rows('admin_list_user_agents', args),
    rows('admin_list_user_repositories', args),
    rows('admin_list_machine_health', args),
    rows('admin_list_user_skill_runs', args),
  ])
  return {
    profile: profile[0] ? toUserProfile(profile[0]) : null,
    installations: installations.map(toInstallation),
    orgs: orgs.map(toUserOrg),
    agents: agents.map(toAgent),
    repositories: repositories.map(toRepository),
    machineHealth: machineHealth.map(toMachineHealth),
    skillRuns: skillRuns.map(toSkillRun),
  }
}

export async function readOrg(orgId: string): Promise<AdminOrgRecord> {
  const args = { p_org_id: orgId }
  const [members, invitations, skills] = await Promise.all([
    rows('admin_list_org_members', args),
    rows('admin_list_org_invitations', args),
    rows('admin_org_skill_counts', args),
  ])
  const now = Date.now()
  return {
    members: members.map(toOrgMember),
    invitations: invitations.map((row) => toInvitation(row, now)),
    skills: Object.fromEntries(skills.map((row) => [row.skill as string, row.total as number])),
  }
}

// The three writes throw the database's message too: "cannot remove or demote the last
// admin while other members remain" is the reason, and the reader needs that one.

export async function setMembershipRole(orgId: string, userId: string, role: MembershipRole): Promise<void> {
  await call('admin_set_membership_role', { p_org_id: orgId, p_user_id: userId, p_role: role })
}

export async function setOrgArchived(orgId: string, archived: boolean): Promise<void> {
  await call('admin_set_org_archived', { p_org_id: orgId, p_archived: archived })
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  await call('admin_revoke_invitation', { p_invitation_id: invitationId })
}
