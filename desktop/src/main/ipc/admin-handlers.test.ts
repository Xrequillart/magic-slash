import { beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map<string, (event: unknown, args?: unknown) => Promise<unknown>>()

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, fn: (event: unknown, args?: unknown) => Promise<unknown>) => {
      handlers.set(channel, fn)
    },
  },
}))

const rpc = vi.fn()
const getAuthedClient = vi.fn(async (): Promise<unknown> => ({ rpc }))
vi.mock('../cloud/auth', () => ({ getAuthedClient: () => getAuthedClient() }))

import { setupAdminHandlers } from './admin-handlers'

const ORG = '11111111-1111-4111-8111-111111111111'
const USER = '22222222-2222-4222-8222-222222222222'

const invoke = (channel: string, args?: unknown) => handlers.get(channel)!({}, args)

beforeEach(() => {
  handlers.clear()
  rpc.mockReset().mockResolvedValue({ data: [], error: null })
  getAuthedClient.mockReset().mockResolvedValue({ rpc })
  setupAdminHandlers()
})

describe('admin:isPlatformAdmin', () => {
  it('is true only on a clear yes', async () => {
    rpc.mockResolvedValue({ data: true, error: null })
    expect(await invoke('admin:isPlatformAdmin')).toBe(true)
    rpc.mockResolvedValue({ data: null, error: null })
    expect(await invoke('admin:isPlatformAdmin')).toBe(false)
    rpc.mockResolvedValue({ data: null, error: { message: 'offline' } })
    expect(await invoke('admin:isPlatformAdmin')).toBe(false)
  })

  it('is false when nobody is signed in', async () => {
    getAuthedClient.mockResolvedValue(null)
    expect(await invoke('admin:isPlatformAdmin')).toBe(false)
  })
})

describe('reads', () => {
  it('reports a failed read instead of an empty platform', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'forbidden' } })
    await expect(invoke('admin:overview')).rejects.toThrow('forbidden')
  })

  it('refuses an id that is not one before asking anything', async () => {
    await expect(invoke('admin:user', { userId: 'nope' })).rejects.toThrow('Invalid user id')
    await expect(invoke('admin:org')).rejects.toThrow('Invalid organization id')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('says a deleted account is gone', async () => {
    expect(await invoke('admin:user', { userId: USER })).toMatchObject({ profile: null, orgs: [] })
  })

  it('reads the health of the Macs and the last runs of one person', async () => {
    rpc.mockImplementation(async (fn: string) => ({
      data: {
        admin_list_machine_health: [{ user_id: USER, device_id: 'd1', checked_at: '2026-12-30T00:00:00Z', report: { appVersion: '0.156.0' } }],
        admin_list_user_skill_runs: [{ skill: 'magic-pr', occurred_at: '2026-12-30T00:00:00Z', ended_at: null, outcome: 'failed' }],
      }[fn] ?? [],
      error: null,
    }))
    expect(await invoke('admin:user', { userId: USER })).toMatchObject({
      machineHealth: [{ deviceId: 'd1', report: { appVersion: '0.156.0' } }],
      skillRuns: [{ skill: 'magic-pr', outcome: 'failed' }],
    })
    expect(rpc).toHaveBeenCalledWith('admin_list_machine_health', { p_user_id: USER })
  })

  it('counts the runs by skill', async () => {
    rpc.mockImplementation(async (fn: string) => ({
      data: fn === 'admin_org_skill_counts' ? [{ skill: 'magic-pr', total: 4 }] : [],
      error: null,
    }))
    expect(await invoke('admin:org', { orgId: ORG })).toMatchObject({ skills: { 'magic-pr': 4 } })
  })
})

describe('writes', () => {
  it('passes the role on, and the database refusal back', async () => {
    await invoke('admin:setRole', { orgId: ORG, userId: USER, role: 'admin' })
    expect(rpc).toHaveBeenCalledWith('admin_set_membership_role', { p_org_id: ORG, p_user_id: USER, p_role: 'admin' })
    rpc.mockResolvedValue({ data: null, error: { message: 'last admin' } })
    await expect(invoke('admin:setRole', { orgId: ORG, userId: USER, role: 'user' })).rejects.toThrow('last admin')
  })

  it('refuses an unknown role and a missing archive flag', async () => {
    await expect(invoke('admin:setRole', { orgId: ORG, userId: USER, role: 'owner' })).rejects.toThrow('Invalid role')
    await expect(invoke('admin:setOrgArchived', { orgId: ORG })).rejects.toThrow('Invalid archived flag')
    await expect(invoke('admin:revokeInvitation', { invitationId: 'x' })).rejects.toThrow('Invalid invitation id')
    expect(rpc).not.toHaveBeenCalled()
  })
})
