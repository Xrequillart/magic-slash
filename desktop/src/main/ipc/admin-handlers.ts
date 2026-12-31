import { ipcMain } from 'electron'
import type { AdminOrgRecord, AdminOverview, AdminUserRecord } from '../../admin/types'
import type { MembershipRole } from '../../types'
import {
  isPlatformAdmin, readOrg, readOverview, readUser, revokeInvitation, setMembershipRole, setOrgArchived,
} from '../cloud/admin'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Refused here rather than forwarded: an id that is not one has no business in a query. */
function uuid(value: unknown, name: string): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw new Error(`Invalid ${name}`)
  return value
}

type Args = Record<string, unknown> | undefined

export function setupAdminHandlers(): void {
  ipcMain.handle('admin:isPlatformAdmin', async (): Promise<boolean> => isPlatformAdmin())

  ipcMain.handle('admin:overview', async (): Promise<AdminOverview> => readOverview())

  ipcMain.handle('admin:user', async (_event, args: Args): Promise<AdminUserRecord> =>
    readUser(uuid(args?.userId, 'user id')),
  )

  ipcMain.handle('admin:org', async (_event, args: Args): Promise<AdminOrgRecord> =>
    readOrg(uuid(args?.orgId, 'organization id')),
  )

  ipcMain.handle('admin:setRole', async (_event, args: Args): Promise<void> => {
    const orgId = uuid(args?.orgId, 'organization id')
    const userId = uuid(args?.userId, 'user id')
    if (args?.role !== 'admin' && args?.role !== 'user') throw new Error('Invalid role')
    await setMembershipRole(orgId, userId, args.role satisfies MembershipRole)
  })

  ipcMain.handle('admin:setOrgArchived', async (_event, args: Args): Promise<void> => {
    const orgId = uuid(args?.orgId, 'organization id')
    // A real boolean: a missing one read as "restore" would undo somebody's archive.
    if (typeof args?.archived !== 'boolean') throw new Error('Invalid archived flag')
    await setOrgArchived(orgId, args.archived)
  })

  ipcMain.handle('admin:revokeInvitation', async (_event, args: Args): Promise<void> =>
    revokeInvitation(uuid(args?.invitationId, 'invitation id')),
  )
}
