import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Agent, Config } from '../../types'
import { AVATAR_MAX_BYTES } from '../../avatar'

// Mock the cloud dependencies so CloudStore exercises only its own mapping /
// query-building logic (no network, no keychain). vi.hoisted shares mutable state
// the factories (hoisted above imports) read per test — same style as auth.test.ts
// and realtime.test.ts.
const h = vi.hoisted(() => {
  const state = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    client: null as any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    session: null as any,
    cloudEnabled: true as boolean,
  }
  return { state }
})

vi.mock('../cloud/auth', () => ({
  getAuthedClient: vi.fn(async () => h.state.client),
}))

vi.mock('../cloud/session-store', () => ({
  loadSession: () => h.state.session,
}))

vi.mock('../cloud/supabase-client', () => ({
  isCloudEnabled: () => h.state.cloudEnabled,
}))

// mapOrgAgentRow is only reached by loadOrgAgents (not under test here); mock it so
// importing CloudStore does not pull in the realtime module's socket deps.
vi.mock('../cloud/realtime', () => ({
  mapOrgAgentRow: vi.fn(),
}))

// The archive spool is a real file in the real config dir; its own behaviour is
// covered in pending-archives.test.ts. Here it is a recorder, so these tests can
// assert WHAT the store spools and settles — the write-ahead entry, and whether an
// outcome was treated as final — without touching the developer's disk.
//
// `writable` mirrors the real return value: whether the intent actually reached the
// disk. It is what entitles the store to stay quiet about a write it could not make
// now, so a test can revoke it and check the store stops being quiet.
const spool = vi.hoisted(() => ({
  enqueued: [] as { appId: string; uid: string }[],
  resolved: [] as string[],
  writable: true,
}))

vi.mock('./pending-archives', () => ({
  enqueuePendingArchive: (entry: { appId: string; uid: string }) => {
    if (!spool.writable) return false
    spool.enqueued.push(entry)
    return true
  },
  resolvePendingArchive: (appId: string) => { spool.resolved.push(appId) },
}))

import { CloudStore } from './CloudStore'
import { applySettingsDefaults } from '../config/defaults'
import { USER_SETTINGS_COLUMN_NAMES, type UserSettingsRow } from './user-settings-mapper'
import { adoptLoadedSettingsRow, resetUserSettingsSync, takeIncomingSettingsRow } from './user-settings-sync'

const emptyRow = (): UserSettingsRow =>
  Object.fromEntries(USER_SETTINGS_COLUMN_NAMES.map((column) => [column, null])) as unknown as UserSettingsRow

// ── Supabase client fake ────────────────────────────────────────────────────
//
// The real PostgREST builder is a thenable whose chain methods return the builder
// and which resolves to { data, error } when awaited. We mimic that: every chain
// method returns the same builder, and awaiting it (at any point in the chain)
// resolves to the per-table result. Insert payloads and the full call log are
// recorded so tests can assert what was sent.

type QueryResult = { data?: unknown; error?: unknown }
// A result may be a promise, which is how a test parks a query mid-chain and
// interleaves another call with it (the builder adopts whatever it is given).
type PendingResult = QueryResult | PromiseLike<QueryResult>
/**
 * The answers a table gives, in call order. An ARRAY is a queue consumed one query
 * at a time, with the last element sticking; a bare value answers every query. The
 * queue exists because one query on a table now legitimately follows another and
 * must answer differently — archiveAgentRow updates, then reads the row back when
 * the update matched nothing, and that control select is the only thing that tells
 * an already-archived agent from a lost write.
 */
type TableResults = Record<string, PendingResult | PendingResult[]>

/** The next result configured for `table`, consuming one step of a queue. */
function take(source: TableResults, table: string): PendingResult | undefined {
  const configured = source[table]
  if (!Array.isArray(configured)) return configured
  return configured.length > 1 ? configured.shift() : configured[0]
}

interface RecordedCall {
  table: string
  method: string
  args: unknown[]
}

/**
 * What the Storage half of the fake answers, keyed by method.
 *
 * Storage is NOT a table and shares no builder chain with one, so it gets its own
 * map for the same reason `resultsByRpc` does: `storage.from(bucket).upload(...)`
 * resolves straight to `{ data, error }`, the shape auth.test.ts already stubs for
 * `storage.from().remove()`.
 *
 * `download` resolves with a Blob, of which CloudStore uses exactly one method, so
 * that is all a fake blob has to carry.
 */
interface StorageResults {
  upload?: QueryResult
  remove?: QueryResult
  download?: QueryResult
}

function makeClient(
  resultsByTable: TableResults,
  // Keyed by function name. Separate from the table map because an RPC is not a
  // table and shares no builder chain with one: `client.rpc()` resolves straight
  // to { data, error }.
  resultsByRpc: Record<string, QueryResult> = {},
  // What an `upsert(...).select(...)` chain resolves to, keyed by table. Separate
  // from the read map because PostgREST returns the UPSERTED rows there, which is
  // a different set from what a plain select on the same table yields — and
  // CloudStore rebuilds its app id → uuid binding from it.
  resultsByUpsert: Record<string, PendingResult> = {},
  // What `client.storage.from(bucket).<method>()` resolves to. See StorageResults.
  resultsByStorage: StorageResults = {},
) {
  const calls: RecordedCall[] = []
  const inserts: Record<string, unknown[]> = {}
  const updates: Record<string, unknown[]> = {}
  const upserts: Record<string, unknown[]> = {}

  function builder(table: string) {
    let upserted = false
    const record = (method: string, args: unknown[]) => calls.push({ table, method, args })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = {
      select: (...args: unknown[]) => { record('select', args); return b },
      eq: (...args: unknown[]) => { record('eq', args); return b },
      gte: (...args: unknown[]) => { record('gte', args); return b },
      in: (...args: unknown[]) => { record('in', args); return b },
      is: (...args: unknown[]) => { record('is', args); return b },
      order: (...args: unknown[]) => { record('order', args); return b },
      limit: (...args: unknown[]) => { record('limit', args); return b },
      maybeSingle: (...args: unknown[]) => { record('maybeSingle', args); return b },
      // A request header, not a filter — recorded all the same so a test can say which
      // query carried it (the plan history's source, 20260923120000).
      setHeader: (...args: unknown[]) => { record('setHeader', args); return b },
      insert: (payload: unknown) => {
        record('insert', [payload])
        ;(inserts[table] ??= []).push(payload)
        return b
      },
      update: (payload: unknown) => {
        record('update', [payload])
        ;(updates[table] ??= []).push(payload)
        return b
      },
      upsert: (payload: unknown, ...args: unknown[]) => {
        record('upsert', [payload, ...args])
        ;(upserts[table] ??= []).push(payload)
        upserted = true
        return b
      },
      delete: (...args: unknown[]) => { record('delete', args); return b },
      then: (resolve: (v: QueryResult) => unknown, reject?: (e: unknown) => unknown) => {
        // An update takes its answer from the table queue like any other query: what
        // PostgREST returns for `update(...).select(...)` is the rows it MATCHED, and
        // that is simply this table's next answer.
        const result = (upserted ? resultsByUpsert[table] : undefined)
          ?? take(resultsByTable, table)
          ?? { data: [], error: null }
        return Promise.resolve(result).then(resolve, reject)
      },
    }
    return b
  }

  const from = vi.fn((table: string) => builder(table))
  const rpc = vi.fn((fn: string, args?: unknown) => {
    calls.push({ table: `rpc:${fn}`, method: 'rpc', args: [args] })
    return Promise.resolve(resultsByRpc[fn] ?? { data: [], error: null })
  })

  // Storage calls land in the SAME `calls` log as the table queries, under the
  // bucket they addressed. That is deliberate: it is what lets a test assert the
  // ORDER of two writes across the two halves of the client — setAvatar has to put
  // the object in the bucket BEFORE it points a column at it — and not merely that
  // both happened.
  const storageFrom = vi.fn((bucket: string) => {
    const method = (name: keyof StorageResults) => (...args: unknown[]) => {
      calls.push({ table: `storage:${bucket}`, method: name, args })
      return Promise.resolve(resultsByStorage[name] ?? { data: null, error: null })
    }
    return { upload: method('upload'), remove: method('remove'), download: method('download') }
  })
  const storage = { from: storageFrom }

  return { client: { from, rpc, storage }, calls, inserts, updates, upserts, from, rpc, storageFrom }
}

const UID = 'user-1'
const ORG = 'org-1'

/** Standard memberships result so context()/resolveOrgId settle on ORG. */
const membershipsOk: QueryResult = { data: [{ org_id: ORG }], error: null }

beforeEach(() => {
  h.state.session = { user: { id: UID } }
  h.state.cloudEnabled = true
  h.state.client = null
  spool.enqueued.length = 0
  spool.resolved.length = 0
  spool.writable = true
})

// ── appendUsage ─────────────────────────────────────────────────────────────

describe('appendUsage', () => {
  it('maps every field, nulls tokens, and attributes no org when the agent is unmapped', async () => {
    const { client, inserts, from } = makeClient({
      memberships: membershipsOk,
      usage_events: { error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.appendUsage({
      agentId: 'claude-1',
      model: 'Claude Opus',
      modelId: 'claude-opus-4-8',
      contextWindowSize: 200000,
      modelIds: ['claude-sonnet-4-8', 'claude-opus-4-8'],
      costUsd: 1.23,
      linesAdded: 10,
      linesRemoved: 4,
      durationMs: 5000,
      occurredAt: 1000,
    })

    expect(from).toHaveBeenCalledWith('usage_events')
    expect(inserts.usage_events).toHaveLength(1)
    const row = inserts.usage_events[0] as Record<string, unknown>
    expect(row).toMatchObject({
      // No agents loaded → the app id maps to nothing, so there is no agent to
      // derive an org from and the resolved membership must NOT stand in for one.
      // Same rule as skill_invocations; see CloudStore.eventOrgId.
      org_id: null,
      user_id: UID,
      agent_id: null,
      model: 'Claude Opus',
      model_id: 'claude-opus-4-8',
      // A model capacity, not a counter — unlike tokens, which stays null.
      context_window_size: 200000,
      // Two ids = a /model switch, so the columns above describe the last one only.
      model_ids: ['claude-sonnet-4-8', 'claude-opus-4-8'],
      cost_usd: 1.23,
      tokens: null,
      lines_added: 10,
      lines_removed: 4,
      duration_ms: 5000,
      occurred_at: new Date(1000).toISOString(),
    })
  })

  it('resolves agent_id via agentIdMap once agents are loaded', async () => {
    const agentRow = {
      id: 'uuid-agent-1',
      org_id: ORG,
      owner_id: UID,
      name: 'Agent A',
      ticket_id: null,
      description: null,
      branch_name: null,
      base_branch: null,
      status: null,
      repositories: [],
      metadata: { __app: { id: 'claude-1' } },
    }
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow], error: null },
      usage_events: { error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const agents = await store.loadAgents()
    expect(agents.map((a: Agent) => a.id)).toContain('claude-1')

    await store.appendUsage({ agentId: 'claude-1', model: 'Claude Opus', occurredAt: 1000 })

    const row = inserts.usage_events[0] as Record<string, unknown>
    expect(row.agent_id).toBe('uuid-agent-1')
    // With an agent the org IS sent — not as an attribution (the stamp_event_org
    // trigger overwrites it from the agent) but so the composite FK
    // (org_id, agent_id) is checkable. A null there would make MATCH SIMPLE skip
    // the check and let a stale map entry insert a dangling reference.
    expect(row.org_id).toBe(ORG)
  })

  it('leaves optional fields null when omitted', async () => {
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      usage_events: { error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.appendUsage({ agentId: 'claude-1', occurredAt: 1000 })

    const row = inserts.usage_events[0] as Record<string, unknown>
    expect(row).toMatchObject({
      model: null,
      // Also the shape of an outbox entry queued before these columns existed.
      model_id: null,
      context_window_size: null,
      model_ids: null,
      cost_usd: null,
      tokens: null,
      lines_added: null,
      lines_removed: null,
      duration_ms: null,
    })
  })

  it('propagates the insert error (mirrors appendHistory)', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      usage_events: { error: { message: 'insert boom' } },
    })
    h.state.client = client

    const store = new CloudStore()
    await expect(store.appendUsage({ agentId: 'claude-1' })).rejects.toThrow('appendUsage failed: insert boom')
  })

  it('is a no-op (no insert) when the client is not authed', async () => {
    const { client, from } = makeClient({ memberships: membershipsOk, usage_events: { error: null } })
    h.state.client = null // getAuthedClient() → null → eventContext() bails

    const store = new CloudStore()
    await expect(store.appendUsage({ agentId: 'claude-1' })).resolves.toBeUndefined()
    expect(from).not.toHaveBeenCalled()
    void client
  })

  // No membership is no longer a reason to drop the row: an event's org is derived
  // from its agent by trigger, so a user working on personal repos alone still
  // records their usage. Only the authed client and the actor are required.
  it('records without an organization, attributing no org', async () => {
    const { client, inserts } = makeClient({
      memberships: { data: [], error: null },
      usage_events: { error: null },
    })
    h.state.client = client

    await new CloudStore().appendUsage({ agentId: 'claude-1', costUsd: 2, occurredAt: 1000 })

    expect(inserts.usage_events).toHaveLength(1)
    expect(inserts.usage_events[0]).toMatchObject({ org_id: null, user_id: UID })
  })
})

// ── appendHistory ───────────────────────────────────────────────────────────
//
// The org rule, not the field mapping. activity_events used to send the resolved
// membership for an agentless row while skill_invocations sent null, so ONE run
// counted as the team's in the activity feed and as personal in the skills
// dashboard. These two tests are what keep the three writers agreeing.

describe('appendHistory', () => {
  const entry = { agentId: 'claude-1', agentName: 'Agent A', action: 'started' as const, repositories: [], timestamp: 1000 }

  it('attributes no org when the agent is unmapped, rather than the first membership', async () => {
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      activity_events: { error: null },
    })
    h.state.client = client

    await new CloudStore().appendHistory(entry)

    expect(inserts.activity_events).toHaveLength(1)
    expect(inserts.activity_events[0]).toMatchObject({ org_id: null, user_id: UID, agent_id: null })
  })

  it('sends the org once the agent maps, keeping the composite FK checkable', async () => {
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      agents: {
        data: [{
          id: 'uuid-agent-1', org_id: ORG, owner_id: UID, name: 'Agent A', ticket_id: null,
          description: null, branch_name: null, base_branch: null, status: null,
          repositories: [], metadata: { __app: { id: 'claude-1' } },
        }],
        error: null,
      },
      activity_events: { error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await store.appendHistory(entry)

    expect(inserts.activity_events[0]).toMatchObject({ org_id: ORG, agent_id: 'uuid-agent-1' })
  })
})

// ── agents (per-user scoping) ───────────────────────────────────────────────

describe('agents', () => {
  const agentRow = (id: string, appId: string, owner: string) => ({
    id,
    app_agent_id: appId,
    org_id: ORG,
    owner_id: owner,
    name: `Agent ${appId}`,
    ticket_id: null,
    description: null,
    branch_name: null,
    base_branch: null,
    status: null,
    repositories: [],
    metadata: { __app: { id: appId } },
  })

  it('loadAgents scopes to the owner across every org, including agents with none', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow('uuid-1', 'claude-1', UID)], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()

    // Ownership is the scope. Filtering on an org here would drop the caller's
    // agents whose repos are all personal — they have no org to match.
    const agentCalls = calls.filter((c) => c.table === 'agents' && c.method === 'eq')
    expect(agentCalls).toEqual([{ table: 'agents', method: 'eq', args: ['owner_id', UID] }])
  })

  it('loadAgents excludes archived agents, so closed work is never restored', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: { data: [], error: null },
    })
    h.state.client = client

    await new CloudStore().loadAgents()

    expect(calls).toContainEqual({ table: 'agents', method: 'is', args: ['archived_at', null] })
  })

  it('loadOrgAgents excludes archived agents from the team roster', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: { data: [], error: null },
    })
    h.state.client = client

    await new CloudStore().loadOrgAgents()

    expect(calls).toContainEqual({ table: 'agents', method: 'is', args: ['archived_at', null] })
  })

  it('saveAgents never deletes: an agent missing from the cache keeps its row', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow('uuid-1', 'claude-1', UID)], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents() // populates agentIdMap with claude-1 → uuid-1
    await store.saveAgents([]) // a cache divergence must not destroy the roster

    expect(calls.filter((c) => c.method === 'delete')).toEqual([])
  })

  it('archiveAgent stamps archived_at on the caller\'s own row only', async () => {
    const { client, calls, updates } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow('uuid-1', 'claude-1', UID)], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await store.archiveAgent('claude-1')

    const payload = (updates.agents[0] as { archived_at: string; app_agent_id: string | null })
    expect(typeof payload.archived_at).toBe('string')
    // The app id is released in the same statement. App ids are
    // `claude-${Date.now()}`, so keeping it here would let the next agent that
    // reuses one conflict onto this row and resurrect it — archived, therefore
    // invisible in every read path, yet the row every write lands on.
    expect(payload.app_agent_id).toBeNull()

    // Scoped by owner_id so closing an agent can never reach a teammate's row,
    // and by `archived_at is null` so a second close matches nothing.
    const updateIndex = calls.findIndex((c) => c.table === 'agents' && c.method === 'update')
    expect(calls.slice(updateIndex).filter((c) => c.method === 'eq')).toEqual([
      { table: 'agents', method: 'eq', args: ['owner_id', UID] },
      { table: 'agents', method: 'eq', args: ['id', 'uuid-1'] },
    ])
    expect(calls.slice(updateIndex)).toContainEqual({
      table: 'agents', method: 'is', args: ['archived_at', null],
    })
    // The update asks for the rows it matched. Without this, PostgREST answers the
    // same whether it stamped one row or none.
    expect(calls.slice(updateIndex)).toContainEqual({
      table: 'agents', method: 'select', args: ['id'],
    })
    // Confirmed by the database, so the write-ahead entry is settled.
    expect(spool.resolved).toEqual(['claude-1'])
  })

  it('archiveAgent records the close on disk before the write, and keeps it there when the write fails', async () => {
    // The entry has to exist BEFORE the round-trip: Electron does not await
    // `before-quit`, so nothing can flush a close at quit time — surviving the
    // process is the only way a close in flight is not lost. A failed write must
    // leave it alone, or the retry has nothing to retry.
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: [
        { data: [agentRow('uuid-1', 'claude-1', UID)], error: null }, // loadAgents
        { data: null, error: { message: 'offline' } }, // the archiving update
      ],
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await expect(store.archiveAgent('claude-1')).rejects.toThrow('archiveAgent failed: offline')

    expect(spool.enqueued).toEqual([{ appId: 'claude-1', uid: UID }])
    expect(spool.resolved).toEqual([])
  })

  it('archiveAgent spools the close before the write chain even starts, not after it drains', async () => {
    // "Write-ahead" has to mean ahead of the QUEUE, not merely ahead of the PATCH.
    // Spooling from inside the queued task made the entry wait on whatever the
    // agent-write chain was already holding — and that chain holds a network
    // round-trip routinely, since writeAgents() fires on every metadata mutation and
    // loadAgents rides it too. Quit in that window and nothing was ever written to
    // disk: the close is gone, with no `before-quit` hook to catch it. So the
    // invariant is about ORDER, and the assertion is made with the chain provably
    // still blocked.
    let releaseLoad: (() => void) | undefined
    const parkedLoad = new Promise<QueryResult>((resolve) => {
      releaseLoad = () => resolve({ data: [], error: null })
    })
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: [
        parkedLoad, // a loadAgents that never comes back until this test says so
        { data: [{ id: 'uuid-1' }], error: null }, // the archiving update, once unblocked
      ],
    })
    h.state.client = client

    const store = new CloudStore()
    const loading = store.loadAgents() // occupies the chain, parked mid-query
    const archiving = store.archiveAgent('claude-1')

    // Synchronously: not one microtask later, and above all not after `loading`.
    expect(spool.enqueued).toEqual([{ appId: 'claude-1', uid: UID }])
    // And still nothing settled — the write has not been attempted yet, let alone
    // confirmed. Only the intent is durable at this point, which is the whole idea.
    expect(spool.resolved).toEqual([])

    releaseLoad?.()
    await loading
    await archiving
    expect(spool.resolved).toEqual(['claude-1'])
  })

  it('archiveAgent still archives an agent the store never loaded, matching on the app id', async () => {
    // This used to return early: the id→uuid binding is process-local, so an empty
    // map describes a cold cache — a close before the first hydration, a replay
    // after a restart — far more often than a nonexistent agent. Returning quietly
    // there is exactly how a closed agent came back live on the next launch.
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      // No loadAgents here, so the archiving update is the only query on the table.
      agents: { data: [{ id: 'uuid-1' }], error: null },
    })
    h.state.client = client

    await new CloudStore().archiveAgent('claude-unknown')

    const updateIndex = calls.findIndex((c) => c.table === 'agents' && c.method === 'update')
    expect(updateIndex).toBeGreaterThanOrEqual(0)
    expect(calls.slice(updateIndex).filter((c) => c.method === 'eq')).toEqual([
      { table: 'agents', method: 'eq', args: ['owner_id', UID] },
      { table: 'agents', method: 'eq', args: ['app_agent_id', 'claude-unknown'] },
    ])
    expect(spool.resolved).toEqual(['claude-unknown'])
  })

  it('archiveAgent matches on the uuid when it knows it, so a legacy row with a null app id is still archived', async () => {
    // An older installed build upserts `onConflict: 'id'` and leaves app_agent_id
    // null, and migration 20260814090000 only backfilled the rows that existed
    // then. Matching on the app id unconditionally would find 0 rows for those and
    // report a failure for an archive that should have worked.
    const legacy = { ...agentRow('uuid-2', 'claude-2', UID), app_agent_id: null }
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: { data: [legacy], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents() // the id comes from the jsonb, and still binds to uuid-2
    await store.archiveAgent('claude-2')

    const updateIndex = calls.findIndex((c) => c.table === 'agents' && c.method === 'update')
    expect(calls.slice(updateIndex).filter((c) => c.method === 'eq')).toEqual([
      { table: 'agents', method: 'eq', args: ['owner_id', UID] },
      { table: 'agents', method: 'eq', args: ['id', 'uuid-2'] },
    ])
    expect(spool.resolved).toEqual(['claude-2'])
  })

  it('archiveAgent treats a re-close of an already archived agent as done, not as a failure', async () => {
    // The second close matches nothing — app_agent_id is already null and
    // archived_at is already set — which is indistinguishable from a lost write
    // until the row itself is read back. Toasting here would report a failure for
    // the one case where the work is provably finished.
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: [
        { data: [agentRow('uuid-1', 'claude-1', UID)], error: null }, // loadAgents
        { data: [], error: null }, // the update matches nothing
        // The control select: the row is there, and it is stamped.
        { data: { id: 'uuid-1', archived_at: '2026-08-14T09:00:00.000Z' }, error: null },
      ],
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await expect(store.archiveAgent('claude-1')).resolves.toBeUndefined()

    expect(spool.resolved).toEqual(['claude-1'])
  })

  it('archiveAgent recognises an already archived row on a cold map, which is the state every replay finds', async () => {
    // THE case the spool exists for: the first PATCH committed and its response died
    // with the process. flushPendingArchives() runs BEFORE ensureHydrated(), so the
    // replay has no id→uuid binding at all — and the row it is looking for holds a
    // null app_agent_id, so the update matches nothing. Asking for the row by uuid
    // only, as this did, means never asking on the one path that needs it: the
    // recovery would throw, toast, and report a failure for a close that worked.
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: [
        { data: [], error: null }, // the update matches nothing: the row is already stamped
        // The control select, by the jsonb copy of the app id — the archive statement
        // nulled the column but has never touched metadata.
        { data: [{ archived_at: '2026-08-14T09:00:00.000Z' }], error: null },
      ],
    })
    h.state.client = client

    // No loadAgents: a freshly started process, exactly as the flush finds it.
    await expect(new CloudStore().archiveAgent('claude-1')).resolves.toBeUndefined()

    expect(calls).toContainEqual({
      table: 'agents', method: 'eq', args: ['metadata->__app->>id', 'claude-1'],
    })
    expect(spool.resolved).toEqual(['claude-1'])
  })

  it('archiveAgent still reports a loss on a cold map when the row it finds is live', async () => {
    // The jsonb lookup must not turn every miss into a success. A row carrying this
    // app id in its metadata with a null column and no stamp is an agent an older
    // build wrote and that is still running — the archive genuinely did not happen,
    // and this is the one path that can say so.
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: [
        { data: [], error: null }, // the update matches nothing
        { data: [{ archived_at: null }], error: null }, // the control select: still live
      ],
    })
    h.state.client = client

    await expect(new CloudStore().archiveAgent('claude-1')).rejects.toThrow('no agent row matched claude-1')

    // Settled all the same: replaying this update would match exactly as many rows
    // next time, and an entry that can never resolve would hide the id from every
    // hydration for good.
    expect(spool.resolved).toEqual(['claude-1'])
  })

  it('archiveAgent throws when the update matched nothing and the row is not archived', async () => {
    // The failure this whole path exists to surface: the statement ran, changed
    // nothing, and the agent is still live. config/agents.ts turns the rejection
    // into a toast + a rehydrate, instead of the user meeting the agent again on
    // the next launch.
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: [
        { data: [agentRow('uuid-1', 'claude-1', UID)], error: null }, // loadAgents
        { data: [], error: null }, // the update matches nothing
        // The control select: the row is there, and it is NOT stamped.
        { data: { id: 'uuid-1', archived_at: null }, error: null },
      ],
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await expect(store.archiveAgent('claude-1')).rejects.toThrow('no agent row matched claude-1')

    // Dropped rather than retried: this update will match exactly as many rows next
    // time, and an entry that can never resolve would hide the id from hydration
    // for good.
    expect(spool.resolved).toEqual(['claude-1'])
  })

  it('archiveAgent keeps the close spooled when the control select itself fails, and blames the probe', async () => {
    // The probe answering `false` on ANY error made a transport failure
    // indistinguishable from a live row — so a flaky backend took the genuine-miss
    // path, deleted the durable entry and threw `no agent row matched`. That voided
    // the retry guarantee exactly when it was needed, and misattributed the cause on
    // the way out. "The row is live" is a verdict; "the probe could not run" is the
    // absence of one, and only the first may settle the entry.
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: [
        { data: [agentRow('uuid-1', 'claude-1', UID)], error: null }, // loadAgents
        { data: [], error: null }, // the update matches nothing
        // The control select never gets an answer: the connection went away between
        // the update and this read.
        { data: null, error: { message: 'fetch failed' } },
      ],
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await expect(store.archiveAgent('claude-1'))
      .rejects.toThrow('archiveAgent failed: could not confirm whether claude-1 is already archived: fetch failed')

    // Kept, so the connectivity gate replays the close once the backend answers.
    expect(spool.resolved).toEqual([])
  })

  it('archiveAgent keeps the close spooled when the cold-map probe fails, which is the state every replay starts from', async () => {
    // The same hole on the path the spool exists for. A replay runs before
    // ensureHydrated(), so it has no uuid and probes through the jsonb — and it runs
    // the instant connectivity flipped to 'ok', which is the likeliest moment for a
    // read to fail. Dropping the entry there would burn the retry on its first
    // attempt.
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: [
        { data: [], error: null }, // the update matches nothing
        { data: null, error: { message: 'upstream timeout' } }, // the jsonb probe fails
      ],
    })
    h.state.client = client

    // No loadAgents: a freshly started process, exactly as the flush finds it.
    await expect(new CloudStore().archiveAgent('claude-1'))
      .rejects.toThrow('could not confirm whether claude-1 is already archived: upstream timeout')

    expect(spool.resolved).toEqual([])
  })

  it('archiveAgent keeps the close spooled and stays quiet when there is no session to write it with', async () => {
    // Offline, signed out, or cloud disabled. The connectivity gate replays this on
    // reconnect and hydration already hides the agent, so a deferred write is not a
    // lost one — there is nothing here to report to the user.
    const { client, from } = makeClient({ memberships: membershipsOk, agents: { data: [], error: null } })
    h.state.client = null // getAuthedClient() → null → userContext() bails
    void client

    await expect(new CloudStore().archiveAgent('claude-1')).resolves.toBeUndefined()

    expect(from).not.toHaveBeenCalled()
    expect(spool.enqueued).toEqual([{ appId: 'claude-1', uid: UID }])
    expect(spool.resolved).toEqual([])
  })

  it('archiveAgent reports the close instead of deferring quietly when the spool could not take it', async () => {
    // Same no-session path as above, minus the one thing that made silence
    // acceptable there. With a read-only or full config dir nothing was written, so
    // there is no entry for the gate to replay and no pending id for hydration to
    // hide behind: staying quiet would drop the close on the floor and let the agent
    // come back with a fresh PTY at the next launch — the very bug this file fixes.
    // The toast is the only trace left, so it has to fire.
    const { client, from } = makeClient({ memberships: membershipsOk, agents: { data: [], error: null } })
    h.state.client = null
    spool.writable = false
    void client

    await expect(new CloudStore().archiveAgent('claude-1')).rejects.toThrow(/could not be spooled/)

    expect(from).not.toHaveBeenCalled()
    expect(spool.enqueued).toEqual([])
    expect(spool.resolved).toEqual([])
  })

  it('an app id reused after archiving cannot land on the archived row', async () => {
    const { client, updates, upserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow('uuid-1', 'claude-1', UID)], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await store.archiveAgent('claude-1')
    await store.saveAgents([{ id: 'claude-1', name: 'Reborn', repositories: [] } as Agent])

    // Two halves of one guarantee, and neither is a uuid the client chose: the
    // archive released the app id, and the write claims it again with no `id` of
    // its own. So the conflict target `(owner_id, app_agent_id)` matches nothing
    // — the archived row no longer holds the id — and the database inserts a new
    // row rather than reviving a closed agent.
    expect((updates.agents[0] as Record<string, unknown>).app_agent_id).toBeNull()

    const rows = upserts.agents[0] as Array<Record<string, unknown>>
    expect(rows[0]).not.toHaveProperty('id')
    expect(rows[0].app_agent_id).toBe('claude-1')
  })

  // ── identity lives in the database (issue #179) ────────────────────────────
  //
  // The app id used to be bound to a row uuid in this process's memory alone, and
  // a cache miss minted a fresh uuid for an agent that already had one — so a
  // second app instance, or a save landing mid-hydration, duplicated the whole
  // roster. Migration 20260814090000 moves the identity into a column with a
  // unique index; these tests are what keep the client writing to it.

  it('saveAgents sends no id and conflicts on the app id, not on the primary key', async () => {
    const { client, calls, upserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [], error: null },
    })
    h.state.client = client

    await new CloudStore().saveAgents([{ id: 'claude-1', name: 'Agent A', repositories: [] } as Agent])

    const rows = upserts.agents[0] as Array<Record<string, unknown>>
    // Omitted, not null: on an update the row keeps the uuid it has, and on an
    // insert the column default mints one. A client that names a primary key is
    // a client that can invent a second identity for one agent.
    expect(rows[0]).not.toHaveProperty('id')
    expect(rows[0].app_agent_id).toBe('claude-1')

    const upsert = calls.find((c) => c.table === 'agents' && c.method === 'upsert')
    expect(upsert?.args[1]).toEqual({ onConflict: 'owner_id,app_agent_id' })
  })

  it('loadAgents takes the agent id from the column, and only then from the jsonb', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: {
        data: [
          // The column is the identity; the jsonb copy is kept for readers that
          // predate it and must never override it.
          { ...agentRow('uuid-1', 'claude-1', UID), metadata: { __app: { id: 'claude-stale' } } },
          // A row written before the column existed, and not re-saved since.
          { ...agentRow('uuid-2', 'claude-2', UID), app_agent_id: null },
        ],
        error: null,
      },
    })
    h.state.client = client

    const agents = await new CloudStore().loadAgents()
    expect(agents.map((a: Agent) => a.id)).toEqual(['claude-1', 'claude-2'])

    const select = calls.find((c) => c.table === 'agents' && c.method === 'select')
    expect(select?.args[0]).toContain('app_agent_id')
  })

  it('saveAgents rebuilds the app id → uuid binding from what the upsert returned', async () => {
    const { client, inserts } = makeClient(
      {
        memberships: membershipsOk,
        agents: { data: [], error: null },
        activity_events: { error: null },
      },
      {},
      // What the database answers: the app id already had a row, and this is its
      // uuid. Nothing else in the process knows it — the store never loaded.
      { agents: { data: [{ id: 'uuid-1', app_agent_id: 'claude-1' }], error: null } },
    )
    h.state.client = client

    const store = new CloudStore()
    await store.saveAgents([{ id: 'claude-1', name: 'Agent A', repositories: [] } as Agent])
    await store.appendHistory({
      agentId: 'claude-1', agentName: 'Agent A', action: 'started', repositories: [], timestamp: 1000,
    })

    // The event attaches to the row the database resolved. Before this, a store
    // that had not hydrated attributed the event to a uuid it had invented.
    expect(inserts.activity_events[0]).toMatchObject({ agent_id: 'uuid-1' })
  })

  it('saveAgents sends one row per app id, whatever the caller passed', async () => {
    const { client, upserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.saveAgents([
      { id: 'claude-1', name: 'Stale', repositories: [] } as Agent,
      { id: 'claude-1', name: 'Fresh', repositories: [] } as Agent,
    ])

    // Postgres rejects a whole ON CONFLICT statement that would hit the same
    // conflict target twice (21000), so one duplicated cache entry would fail the
    // save of every OTHER agent too. The later entry wins — it is the more recent
    // state of the same agent.
    const rows = upserts.agents[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect(rows[0].name).toBe('Fresh')
  })

  it('a hydration in flight never hands out an empty id map', async () => {
    // The single-process half of the duplication: loadAgents used to clear the id
    // map BEFORE awaiting its links query, so everything running inside that
    // window — a save, an event — saw an EMPTY map and concluded the agents were
    // new. The map is now built locally and swapped in after the awaits, so a
    // reader gets the previous hydration's answer or this one's, never nothing.
    //
    // The links query is a gate: `opened` fires the moment CloudStore awaits it —
    // i.e. once the hydration is past the point where it used to wipe the map —
    // and it stays parked until `release`. Without that handshake the test would
    // race the two await chains and pass either way.
    let release: (() => void) | undefined
    let opened: (() => void) | undefined
    const settled = new Promise<QueryResult>((resolve) => {
      release = () => resolve({ data: [], error: null })
    })
    const awaited = new Promise<void>((resolve) => { opened = resolve })
    const links: PromiseLike<QueryResult> = {
      then: (onFulfilled, onRejected) => {
        opened?.()
        return settled.then(onFulfilled, onRejected)
      },
    }

    const results: Record<string, PendingResult> = {
      memberships: membershipsOk,
      agents: { data: [agentRow('uuid-1', 'claude-1', UID)], error: null },
      agent_repositories: { data: [], error: null },
      activity_events: { error: null },
    }
    const { client, upserts, inserts } = makeClient(
      results,
      {},
      { agents: { data: [{ id: 'uuid-1', app_agent_id: 'claude-1' }], error: null } },
    )
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()

    // A second hydration (an org switch, a reconnect), parked on its links query.
    results.agent_repositories = links
    const rehydrating = store.loadAgents()
    await awaited

    // Written inside the window. Events are not queued behind the agent writes —
    // they must not be, they are on the hot path — so this is exactly the read
    // that used to come back empty and record an unattributable event.
    await store.appendHistory({
      agentId: 'claude-1', agentName: 'Agent A', action: 'started', repositories: [], timestamp: 1000,
    })

    // And a save from the same window: config/agents.ts fires them and forgets.
    const saving = store.saveAgents([{ id: 'claude-1', name: 'Agent A', repositories: [] } as Agent])
    release?.()
    await Promise.all([rehydrating, saving])

    expect(inserts.activity_events[0]).toMatchObject({ agent_id: 'uuid-1' })

    const rows = upserts.agents[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect(rows[0]).not.toHaveProperty('id')
  })

  // ── columns vs jsonb ──────────────────────────────────────────────────────
  //
  // Every field that has a column used to be written TWICE — once in the column,
  // once inside `metadata` — while loadAgents read only the jsonb. The columns
  // were therefore write-only: nothing in the app would have noticed if they had
  // stopped being filled, which is exactly the state the bug report described.

  it('saveAgents writes each columned field to its column and leaves it out of the jsonb', async () => {
    const { client, upserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [], error: null },
      agent_repositories: { data: [], error: null },
    })
    h.state.client = client

    await new CloudStore().saveAgents([
      {
        id: 'claude-1',
        name: 'A',
        repositories: [],
        metadata: {
          ticketId: 'PROJ-1',
          description: 'desc',
          branchName: 'feature/x',
          baseBranch: 'main',
          status: 'in progress',
          title: 'kept in the jsonb',
        },
      } as Agent,
    ])

    const row = (upserts.agents[0] as Array<Record<string, unknown>>)[0]
    expect(row.ticket_id).toBe('PROJ-1')
    expect(row.description).toBe('desc')
    expect(row.branch_name).toBe('feature/x')
    expect(row.base_branch).toBe('main')
    expect(row.status).toBe('in progress')

    const meta = row.metadata as Record<string, unknown>
    // No duplication: two copies of one fact is one of them being wrong eventually.
    expect(meta).not.toHaveProperty('branchName')
    expect(meta).not.toHaveProperty('ticketId')
    expect(meta).not.toHaveProperty('status')
    expect(meta).not.toHaveProperty('description')
    expect(meta).not.toHaveProperty('baseBranch')
    // What has no column of its own still travels in the jsonb.
    expect(meta.title).toBe('kept in the jsonb')
    expect(meta.__app).toEqual({
      id: 'claude-1', tsCreate: undefined, splitPane: undefined, infoSidebarOpen: undefined,
    })
  })

  // The info panel is per agent, and `agents` is where an agent lives. It rides in the
  // jsonb beside splitPane rather than in a column of its own, so the round trip is
  // the only thing standing between "closed on this agent" and a panel that reopens on
  // the next launch.
  it('carries the info panel state through the __app jsonb, false included', async () => {
    const { client, upserts } = makeClient({ memberships: membershipsOk })
    h.state.client = client

    await new CloudStore().saveAgents([
      { id: 'claude-1', name: 'A', repositories: [], infoSidebarOpen: false },
    ])

    const row = (upserts.agents[0] as Array<Record<string, unknown>>)[0]
    const meta = row.metadata as Record<string, unknown>
    expect((meta.__app as Record<string, unknown>).infoSidebarOpen).toBe(false)
  })

  it('reads the info panel state back, and leaves an undecided agent undecided', async () => {
    const rows = [
      { ...agentRow('uuid-1', 'claude-1', UID), metadata: { __app: { id: 'claude-1', infoSidebarOpen: false } } },
      { ...agentRow('uuid-2', 'claude-2', UID), metadata: { __app: { id: 'claude-2' } } },
    ]
    const { client } = makeClient({ memberships: membershipsOk, agents: { data: rows, error: null } })
    h.state.client = client

    const agents = await new CloudStore().loadAgents()
    expect(agents[0].infoSidebarOpen).toBe(false)
    // Undefined, NOT false: an agent nobody has toggled has to keep following the app
    // setting, and a default stamped here would take that away for good.
    expect(agents[1].infoSidebarOpen).toBeUndefined()
  })

  it('loadAgents reads the columns, not the jsonb', async () => {
    const row = {
      ...agentRow('uuid-1', 'claude-1', UID),
      branch_name: 'feature/from-column',
      ticket_id: 'PROJ-9',
      status: 'in review',
      // Deliberately absent from the jsonb: this is what a row written by the
      // current code looks like.
      metadata: { __app: { id: 'claude-1' }, title: 'T' },
    }
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: { data: [row], error: null },
    })
    h.state.client = client

    const [agent] = await new CloudStore().loadAgents()
    expect(agent.metadata?.branchName).toBe('feature/from-column')
    expect(agent.metadata?.ticketId).toBe('PROJ-9')
    expect(agent.metadata?.status).toBe('in review')
    expect(agent.metadata?.title).toBe('T')
  })

  it('loadAgents falls back to the jsonb for a legacy row whose column was never filled', async () => {
    // A row written before toAgentRow mapped the columns: the value exists only in
    // the jsonb, and dropping it would lose the branch of every old agent.
    const row = {
      ...agentRow('uuid-1', 'claude-1', UID),
      branch_name: null,
      metadata: { __app: { id: 'claude-1' }, branchName: 'feature/legacy' },
    }
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: { data: [row], error: null },
    })
    h.state.client = client

    const [agent] = await new CloudStore().loadAgents()
    expect(agent.metadata?.branchName).toBe('feature/legacy')
  })

  it('an empty column does not beat a real jsonb value', async () => {
    // '' is what the app writes for an unset field, so it must lose to a real
    // value rather than shadow it — hence `||` and not `??` in fromAgentRow.
    const row = {
      ...agentRow('uuid-1', 'claude-1', UID),
      branch_name: '',
      metadata: { __app: { id: 'claude-1' }, branchName: 'feature/real' },
    }
    const { client } = makeClient({
      memberships: membershipsOk,
      agents: { data: [row], error: null },
    })
    h.state.client = client

    const [agent] = await new CloudStore().loadAgents()
    expect(agent.metadata?.branchName).toBe('feature/real')
  })

  it('saveAgents links the agent to the repositories it resolved, tolerating a link already there', async () => {
    const { client, calls, upserts } = makeClient(
      {
        memberships: membershipsOk,
        agents: { data: [], error: null },
        agent_repositories: { data: [], error: null },
      },
      {},
      { agents: { data: [{ id: 'uuid-1', app_agent_id: 'claude-1' }], error: null } },
    )
    h.state.client = client

    await new CloudStore().saveAgents([
      { id: 'claude-1', name: 'A', repositories: ['/repo'], repositoryIds: ['r1', 'r2'] } as Agent,
    ])

    const rows = upserts.agent_repositories[0] as Array<Record<string, unknown>>
    expect(rows.map((r) => r.repo_id)).toEqual(['r1', 'r2'])
    // The uuid the agents upsert returned — the link table keys on the row id,
    // which the client no longer knows until the database answers.
    expect(rows.map((r) => r.agent_id)).toEqual(['uuid-1', 'uuid-1'])
    // (agent_id, repo_id) is the primary key, so re-creating a link that exists
    // must be a no-op and not a "failed to save your agents" the user cannot act
    // on. ignoreDuplicates and not a merge: the table grants no UPDATE.
    const upsert = calls.find((c) => c.table === 'agent_repositories' && c.method === 'upsert')
    expect(upsert?.args[1]).toEqual({ onConflict: 'agent_id,repo_id', ignoreDuplicates: true })
  })

  it('saveAgents serializes concurrent writes instead of diffing the links twice', async () => {
    const { client, calls } = makeClient(
      {
        memberships: membershipsOk,
        agents: { data: [], error: null },
        agent_repositories: { data: [], error: null },
      },
      {},
      { agents: { data: [{ id: 'uuid-1', app_agent_id: 'claude-1' }], error: null } },
    )
    h.state.client = client

    const store = new CloudStore()
    const agent = { id: 'claude-1', name: 'A', repositories: ['/repo'], repositoryIds: ['r1'] } as Agent

    // What a /magic:start does: a burst of writes over a brand-new agent, fired
    // and forgotten by config/agents.ts. Unserialized, both would compute their
    // link diff against the same empty state (the digest is only set once a write
    // completes) and both would create the same row.
    await Promise.all([store.saveAgents([agent]), store.saveAgents([agent])])

    expect(calls.filter((c) => c.table === 'agent_repositories' && c.method === 'upsert')).toHaveLength(1)
  })

  it('saveAgents skips the round-trip when the links did not change', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow('uuid-1', 'claude-1', UID)], error: null },
      agent_repositories: { data: [{ agent_id: 'uuid-1', repo_id: 'r1' }], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const [agent] = await store.loadAgents()
    expect(agent.repositoryIds).toEqual(['r1'])

    const before = calls.filter((c) => c.table === 'agent_repositories').length
    await store.saveAgents([agent])

    // saveAgents runs on every metadata hook; re-reading the links each time
    // would put a query on the hot path for nothing.
    expect(calls.filter((c) => c.table === 'agent_repositories')).toHaveLength(before)
  })

  it('saveAgents never unlinks an agent whose paths simply could not be resolved', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow('uuid-1', 'claude-1', UID)], error: null },
      agent_repositories: { data: [{ agent_id: 'uuid-1', repo_id: 'r1' }], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    // Config failed to load → no path resolves → repositoryIds is empty, but the
    // agent still has paths. Treating that as "detached" would drop it out of
    // its team's view.
    await store.saveAgents([
      { id: 'claude-1', name: 'A', repositories: ['/repo'], repositoryIds: [] } as Agent,
    ])

    expect(calls.filter((c) => c.table === 'agent_repositories' && c.method === 'delete')).toEqual([])
  })

  it('saveAgents stamps the caller as owner on every upserted row', async () => {
    const { client, upserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.saveAgents([{ id: 'claude-1', name: 'Agent A', repositories: [] } as Agent])

    const rows = upserts.agents[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ owner_id: UID, name: 'Agent A' })
    // The org is derived by the backend from agent_repositories; sending one
    // would fight the trigger, and on an upsert it would overwrite the truth.
    expect(rows[0]).not.toHaveProperty('org_id')
  })
})

// ── loadOrgSkillCounts (per-org, DB-aggregated) ─────────────────────────────

describe('loadOrgSkillCounts', () => {
  /** The org the Team page's open tab asks about — deliberately NOT `ORG`. */
  const OTHER_ORG = 'org-2'

  it('asks about the org it was given, not the resolved active one', async () => {
    const { client, calls } = makeClient(
      { memberships: membershipsOk },
      { org_skill_counts: { data: [], error: null } },
    )
    h.state.client = client

    const store = new CloudStore()
    await store.loadOrgSkillCounts(OTHER_ORG)

    // The whole reason the org is a parameter: the Team page has a tab per
    // organization, and answering about the first membership instead would print one
    // org's numbers under another's name.
    expect(calls).toEqual(
      expect.arrayContaining([
        { table: 'rpc:org_skill_counts', method: 'rpc', args: [{ p_org_id: OTHER_ORG }] },
      ]),
    )
  })

  it('keys the counts by skill and coerces a bigint returned as a string', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      {
        org_skill_counts: {
          // `count(*)` is a bigint, which PostgREST may serialise either way.
          data: [
            { skill: 'magic-commit', total: 12, completed: 10, abandoned: 2, median_duration_ms: 45000 },
            { skill: 'magic-pr', total: '4', completed: '3', abandoned: '1', median_duration_ms: '120000' },
          ],
          error: null,
        },
      },
    )
    h.state.client = client

    const store = new CloudStore()
    const counts = await store.loadOrgSkillCounts(ORG)

    expect(counts).toEqual({
      'magic-commit': { total: 12, completed: 10, abandoned: 2, medianDurationMs: 45000 },
      'magic-pr': { total: 4, completed: 3, abandoned: 1, medianDurationMs: 120000 },
    })
  })

  it('keeps a null median null rather than folding it to zero', async () => {
    // No run has finished yet. "Half of them took no time at all" is a different
    // claim from "there is nothing to take a median of", and only one is true.
    const { client } = makeClient(
      { memberships: membershipsOk },
      {
        org_skill_counts: {
          data: [{ skill: 'magic-commit', total: 3, completed: 0, abandoned: 0, median_duration_ms: null }],
          error: null,
        },
      },
    )
    h.state.client = client

    const counts = await new CloudStore().loadOrgSkillCounts(ORG)

    expect(counts['magic-commit'].medianDurationMs).toBeNull()
  })

  it('does not treat every started run as a finished one', async () => {
    // The counter fires BEFORE the skill body runs, so `total` is what was STARTED.
    // Reporting it as completed is the exact over-count this breakdown exists to end.
    const { client } = makeClient(
      { memberships: membershipsOk },
      {
        org_skill_counts: {
          data: [{ skill: 'magic-pr', total: 10, completed: 6, abandoned: 3, median_duration_ms: 1000 }],
          error: null,
        },
      },
    )
    h.state.client = client

    const counts = await new CloudStore().loadOrgSkillCounts(ORG)

    // 10 started, 6 done, 3 given up, 1 still going — the three do not have to sum
    // to the total, and forcing them to would misreport whichever is in flight.
    expect(counts['magic-pr']).toEqual({ total: 10, completed: 6, abandoned: 3, medianDurationMs: 1000 })
  })

  it('leaves a never-run skill absent rather than zero', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      {
        org_skill_counts: {
          data: [{ skill: 'magic-commit', total: 1, completed: 1, abandoned: 0, median_duration_ms: 500 }],
          error: null,
        },
      },
    )
    h.state.client = client

    const store = new CloudStore()
    const counts = await store.loadOrgSkillCounts(ORG)

    // Absence is the RPC's own shape and the renderer's `?? 0` depends on it: a zero
    // written here would claim the row was read back as 0.
    expect('magic-done' in counts).toBe(false)
  })

  it('degrades to no counts when the RPC errors', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      { org_skill_counts: { data: null, error: { message: 'boom' } } },
    )
    h.state.client = client

    const store = new CloudStore()
    // A non-member gets an empty result rather than an error (the RPC is SECURITY
    // INVOKER and RLS filters), so a genuine failure must not be louder: the Team
    // page shows zeros either way instead of breaking.
    expect(await store.loadOrgSkillCounts(ORG)).toEqual({})
  })
})

// ── loadPersonalSkillCounts (own out-of-org runs) ───────────────────────────

describe('loadPersonalSkillCounts', () => {
  it('calls the personal RPC with no argument at all', async () => {
    const { client, calls } = makeClient(
      { memberships: membershipsOk },
      { personal_skill_counts: { data: [], error: null } },
    )
    h.state.client = client

    const store = new CloudStore()
    await store.loadPersonalSkillCounts()

    // No org id anywhere: these are the rows that HAVE none, and RLS restricts them
    // to their author. An org filter here could only ever exclude the right rows.
    expect(calls).toEqual(
      expect.arrayContaining([
        { table: 'rpc:personal_skill_counts', method: 'rpc', args: [undefined] },
      ]),
    )
  })

  it('keys the counts by skill and coerces a bigint returned as a string', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      {
        personal_skill_counts: {
          data: [
            { skill: 'magic-commit', total: 7, completed: 7, abandoned: 0, median_duration_ms: 30000 },
            { skill: 'magic-start', total: '2', completed: '1', abandoned: '1', median_duration_ms: null },
          ],
          error: null,
        },
      },
    )
    h.state.client = client

    const store = new CloudStore()
    expect(await store.loadPersonalSkillCounts()).toEqual({
      'magic-commit': { total: 7, completed: 7, abandoned: 0, medianDurationMs: 30000 },
      'magic-start': { total: 2, completed: 1, abandoned: 1, medianDurationMs: null },
    })
  })

  it('degrades to no counts when the RPC errors', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      { personal_skill_counts: { data: null, error: { message: 'boom' } } },
    )
    h.state.client = client

    const store = new CloudStore()
    expect(await store.loadPersonalSkillCounts()).toEqual({})
  })
})

// ── loadSkillHours (the caller's own time, every scope) ─────────────────────

describe('loadSkillHours', () => {
  const ROW = {
    total_seconds: 3600,
    week_seconds: 1800,
    first_measured_at: '2026-07-31T09:00:00.000Z',
    last_run_at: '2026-08-13T17:30:00.000Z',
    last_run_agent: 'API refactor',
  }

  it('asks for the machine timezone and no org at all', async () => {
    const { client, calls } = makeClient(
      { memberships: membershipsOk },
      { skill_hours: { data: [ROW], error: null } },
    )
    h.state.client = client

    await new CloudStore().loadSkillHours()

    // The week boundary is the RPC's to compute, and it needs the zone to compute it in.
    // No org id anywhere: this figure is the caller's across every scope, and an org
    // filter here could only ever narrow it into a different question.
    const rpc = calls.find((call) => call.table === 'rpc:skill_hours')
    expect(rpc?.args).toEqual([{ p_tz: expect.any(String) }])
  })

  it('maps the row and coerces bigints returned as strings', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      { skill_hours: { data: [{ ...ROW, total_seconds: '3600', week_seconds: '1800' }], error: null } },
    )
    h.state.client = client

    expect(await new CloudStore().loadSkillHours()).toEqual({
      totalSeconds: 3600,
      weekSeconds: 1800,
      firstMeasuredAt: ROW.first_measured_at,
      lastRunAt: ROW.last_run_at,
      lastRunAgent: 'API refactor',
    })
  })

  it('treats an absent last_run_agent as no agent to name', async () => {
    // What a database still on 20260814120000 answers with: the column does not exist,
    // so the key is missing rather than null. Both mean the same to the card.
    const { last_run_agent: _dropped, ...withoutAgent } = ROW
    const { client } = makeClient(
      { memberships: membershipsOk },
      { skill_hours: { data: [withoutAgent], error: null } },
    )
    h.state.client = client

    expect((await new CloudStore().loadSkillHours())?.lastRunAgent).toBeNull()
  })

  it('answers null when the RPC errors, not a row of zeros', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      { skill_hours: { data: null, error: { message: 'boom' } } },
    )
    h.state.client = client

    // A FAILED read and an empty history are different things to show — the card hides
    // itself on the first and explains itself on the second. Zeros here would present a
    // failure as a fact about how much work someone has done.
    expect(await new CloudStore().loadSkillHours()).toBeNull()
  })

  it('answers null when the RPC returns no row', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      { skill_hours: { data: [], error: null } },
    )
    h.state.client = client

    // The RPC aggregates without a GROUP BY precisely so a user with no runs still gets
    // one row, so an empty result is a contract that has broken rather than an empty
    // history — and must not be printed as one.
    expect(await new CloudStore().loadSkillHours()).toBeNull()
  })
})

// ── loadOrgActivity (org-wide, action-filtered) ─────────────────────────────

describe('loadOrgActivity', () => {
  const SINCE = Date.UTC(2026, 3, 1)

  it('reads the whole org — no user_id filter, since it feeds the Team page', async () => {
    const { client, calls, from } = makeClient({
      memberships: membershipsOk,
      activity_events: { data: [], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadOrgActivity(SINCE, 5000)

    expect(from).toHaveBeenCalledWith('activity_events')
    const activityCalls = calls.filter((c) => c.table === 'activity_events')
    expect(activityCalls).toEqual(
      expect.arrayContaining([
        { table: 'activity_events', method: 'eq', args: ['org_id', ORG] },
        { table: 'activity_events', method: 'gte', args: ['occurred_at', new Date(SINCE).toISOString()] },
        { table: 'activity_events', method: 'order', args: ['occurred_at', { ascending: false }] },
        { table: 'activity_events', method: 'limit', args: [5000] },
      ]),
    )
    // The whole point of this reader: team-level metrics need every member's events.
    expect(activityCalls).not.toEqual(
      expect.arrayContaining([
        { table: 'activity_events', method: 'eq', args: ['user_id', UID] },
      ]),
    )
  })

  it('filters to the flow actions, excluding the high-volume noise', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      activity_events: { data: [], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadOrgActivity(SINCE, 5000)

    const inCall = calls.find((c) => c.table === 'activity_events' && c.method === 'in')
    expect(inCall).toBeDefined()
    const [column, actions] = inCall!.args as [string, string[]]
    expect(column).toBe('action')
    expect(actions).toContain('pr_created')
    expect(actions).toContain('merged')
    expect(actions).toContain('review_addressed')
    expect(actions).toContain('reviewing')
    expect(actions).toContain('reviewed')
    // `completed` fires every Claude-Code turn and `committed` every commit; letting
    // them through would let the row cap truncate weeks of flow signal.
    expect(actions).not.toContain('completed')
    expect(actions).not.toContain('committed')
  })

  it('maps rows and keeps capped=false below the limit', async () => {
    const rows = [
      {
        id: 'evt-1',
        user_id: UID,
        agent_id: 'uuid-agent-1',
        action: 'pr_created',
        ticket_id: 'PROJ-1',
        repositories: ['/repo/a'],
        occurred_at: '2026-07-24T10:00:00Z',
      },
    ]
    const { client } = makeClient({
      memberships: membershipsOk,
      activity_events: { data: rows, error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const result = await store.loadOrgActivity(SINCE, 5000)

    expect(result.capped).toBe(false)
    expect(result.since).toBe(new Date(SINCE).toISOString())
    expect(result.events).toEqual([
      {
        id: 'evt-1',
        userId: UID,
        agentId: 'uuid-agent-1',
        action: 'pr_created',
        ticketId: 'PROJ-1',
        repositories: ['/repo/a'],
        occurredAt: '2026-07-24T10:00:00Z',
      },
    ])
  })

  it('on a capped read, trims `since` to the oldest row actually returned', async () => {
    // Rows arrive newest-first, so the last one is the oldest trustworthy point.
    // Reporting the requested window instead would let the UI draw confident
    // zeroes for weeks that were simply cut off by the cap.
    const rows = Array.from({ length: 3 }, (_, i) => ({
      id: `evt-${i}`,
      user_id: UID,
      agent_id: null,
      action: 'merged',
      ticket_id: `PROJ-${i}`,
      repositories: [],
      occurred_at: `2026-07-2${3 - i}T00:00:00Z`,
    }))
    const { client } = makeClient({
      memberships: membershipsOk,
      activity_events: { data: rows, error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const result = await store.loadOrgActivity(SINCE, 3)

    expect(result.capped).toBe(true)
    expect(result.since).toBe('2026-07-21T00:00:00Z')
  })

  it('degrades to no events when there is no auth context', async () => {
    h.state.client = null

    const store = new CloudStore()
    const result = await store.loadOrgActivity(SINCE, 5000)

    expect(result).toEqual({ events: [], capped: false, since: new Date(SINCE).toISOString() })
  })
})

// ── loadOrgUsageStats ───────────────────────────────────────────────────────

describe('loadOrgUsageStats', () => {
  it('selects usage_events scoped by org_id, newest-first, with the 5000 limit', async () => {
    const { client, calls, from } = makeClient({
      memberships: membershipsOk,
      usage_events: { data: [], error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const result = await store.loadOrgUsageStats()

    expect(result).toEqual({ rows: [], capped: false })
    expect(from).toHaveBeenCalledWith('usage_events')
    const usageCalls = calls.filter((c) => c.table === 'usage_events')
    expect(usageCalls).toEqual(
      expect.arrayContaining([
        { table: 'usage_events', method: 'eq', args: ['org_id', ORG] },
        { table: 'usage_events', method: 'order', args: ['occurred_at', { ascending: false }] },
        { table: 'usage_events', method: 'limit', args: [5000] },
      ]),
    )
  })

  it('flags capped=true when the result reaches the 5000-row limit', async () => {
    const minimalRow = {
      user_id: null, agent_id: null, model: null, cost_usd: 0,
      tokens: null, lines_added: 0, lines_removed: 0, duration_ms: 0,
      occurred_at: '2026-07-24T00:00:00Z',
    }
    const { client } = makeClient({
      memberships: membershipsOk,
      usage_events: { data: Array.from({ length: 5000 }, () => minimalRow), error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const result = await store.loadOrgUsageStats()

    expect(result.capped).toBe(true)
    expect(result.rows).toHaveLength(5000)
  })

  it('maps rows back applying toNumber coercion for string/bigint columns', async () => {
    const rows = [
      {
        user_id: UID,
        agent_id: 'uuid-agent-1',
        model: 'Claude Opus',
        cost_usd: '1.23', // PostgREST returns numeric as a string
        tokens: '4096', // bigint as a string
        lines_added: 10,
        lines_removed: 4,
        duration_ms: '5000',
        occurred_at: '2026-07-24T00:00:00Z',
      },
    ]
    const { client } = makeClient({
      memberships: membershipsOk,
      usage_events: { data: rows, error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const { rows: mapped } = await store.loadOrgUsageStats()

    expect(mapped).toHaveLength(1)
    expect(mapped[0]).toEqual({
      userId: UID,
      agentId: 'uuid-agent-1',
      model: 'Claude Opus',
      costUsd: 1.23,
      tokens: 4096,
      linesAdded: 10,
      linesRemoved: 4,
      durationMs: 5000,
      occurredAt: '2026-07-24T00:00:00Z',
    })
    // Coerced string columns are real numbers, not strings.
    expect(typeof mapped[0].costUsd).toBe('number')
    expect(typeof mapped[0].tokens).toBe('number')
    expect(typeof mapped[0].durationMs).toBe('number')
  })

  it('preserves null tokens but coerces null numerics to 0 (toNumber contract)', async () => {
    const rows = [
      {
        user_id: null,
        agent_id: null,
        model: null,
        cost_usd: null, // null numeric → 0
        tokens: null, // null tokens stay null
        lines_added: null, // ?? 0
        lines_removed: null,
        duration_ms: null, // null numeric → 0
        occurred_at: '2026-07-24T00:00:00Z',
      },
      {
        user_id: null,
        agent_id: null,
        model: null,
        cost_usd: 'not-a-number', // non-finite string → 0
        tokens: '10',
        lines_added: 2,
        lines_removed: 1,
        duration_ms: 42,
        occurred_at: '2026-07-24T01:00:00Z',
      },
    ]
    const { client } = makeClient({
      memberships: membershipsOk,
      usage_events: { data: rows, error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    const { rows: mapped } = await store.loadOrgUsageStats()

    expect(mapped[0]).toEqual({
      userId: null,
      agentId: null,
      model: null,
      costUsd: 0,
      tokens: null,
      linesAdded: 0,
      linesRemoved: 0,
      durationMs: 0,
      occurredAt: '2026-07-24T00:00:00Z',
    })
    expect(mapped[1].costUsd).toBe(0) // non-finite string coerced to 0
    expect(mapped[1].tokens).toBe(10)
    expect(mapped[1].durationMs).toBe(42)
  })

  it('returns empty rows when the client is not authed / cloud disabled', async () => {
    const { client, from } = makeClient({ memberships: membershipsOk })
    h.state.client = null

    const store = new CloudStore()
    await expect(store.loadOrgUsageStats()).resolves.toEqual({ rows: [], capped: false })
    expect(from).not.toHaveBeenCalled()
    void client
  })

  it('returns empty rows when the query errors', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      usage_events: { data: null, error: { message: 'select boom' } },
    })
    h.state.client = client

    const store = new CloudStore()
    await expect(store.loadOrgUsageStats()).resolves.toEqual({ rows: [], capped: false })
  })
})

// ── repositories ─────────────────────────────────────────────────────────────

describe('loadConfig repository keys', () => {
  const row = (id: string, name: string, orgId: string | null) => ({
    id, owner_id: UID, org_id: orgId, name,
    keywords: [], color: null, languages: null, commit: null,
    pull_request: null, resolve: null, issues: null, branches: null, worktree_files: null,
  })

  // Names are unique per SCOPE, not globally. With every org visible at once, a
  // plain record[name] = … would drop one repo with no error whatsoever.
  it('suffixes a colliding name with its organization, keeping the real name intact', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      user_settings: { data: null, error: null },
      configs: { data: { data: {} }, error: null },
      organizations: { data: [{ id: 'org-a', name: 'Acme' }, { id: 'org-b', name: 'Globex' }], error: null },
      repositories: { data: [row('r1', 'api', 'org-a'), row('r2', 'api', 'org-b')], error: null },
      repository_paths: { data: [], error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()
    const keys = Object.keys(config!.repositories)

    expect(keys).toHaveLength(2)
    expect(keys).toContain('api')
    expect(keys).toContain('api (Globex)')
    // Whatever the key, `name` stays the row's real name — writes go through it.
    expect(Object.values(config!.repositories).map((r) => r.name)).toEqual(['api', 'api'])
  })

  it('gives the bare key to the personal repo, and orders orgs by name', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      user_settings: { data: null, error: null },
      configs: { data: { data: {} }, error: null },
      organizations: { data: [{ id: 'org-a', name: 'Acme' }], error: null },
      repositories: { data: [row('r1', 'api', 'org-a'), row('r2', 'api', null)], error: null },
      repository_paths: { data: [], error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()

    // Deterministic regardless of what the database returned first, so the key
    // a skill resolved yesterday is the same one today.
    expect(config!.repositories['api'].id).toBe('r2')
    expect(config!.repositories['api (Acme)'].id).toBe('r1')
  })

  it('leaves distinct names alone', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      user_settings: { data: null, error: null },
      configs: { data: { data: {} }, error: null },
      organizations: { data: [{ id: 'org-a', name: 'Acme' }], error: null },
      repositories: { data: [row('r1', 'api', 'org-a'), row('r2', 'web', 'org-a')], error: null },
      repository_paths: { data: [], error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()
    expect(Object.keys(config!.repositories).sort()).toEqual(['api', 'web'])
  })
})

describe('listRepositories', () => {
  it('maps rows, joins the caller path, and keeps every org the user belongs to', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      repositories: {
        data: [
          { id: 'r1', owner_id: UID, org_id: null, name: 'perso', keywords: ['k'], color: '#fff', languages: { commit: 'en' }, commit: {}, pull_request: {}, resolve: {}, issues: {}, branches: {}, worktree_files: [], remote_url: 'https://github.com/me/perso' },
          { id: 'r2', owner_id: 'someone', org_id: ORG, name: 'team', keywords: [], color: null, languages: null, commit: null, pull_request: null, resolve: null, issues: null, branches: null, worktree_files: null },
          { id: 'r3', owner_id: 'someone', org_id: 'other-org', name: 'foreign', keywords: [], color: null, languages: null, commit: null, pull_request: null, resolve: null, issues: null, branches: null, worktree_files: null },
        ],
        error: null,
      },
      repository_paths: { data: [{ repo_id: 'r1', path: '/Users/me/perso' }], error: null },
    })
    h.state.client = client

    const repos = await new CloudStore().listRepositories()

    // Every repo RLS returned is kept: there is no active org to narrow to, and
    // hiding another org's repos would make them unreachable.
    expect(repos.map((r) => r.id)).toEqual(['r1', 'r2', 'r3'])
    const perso = repos.find((r) => r.id === 'r1')!
    expect(perso.path).toBe('/Users/me/perso')
    expect(perso.orgId).toBeNull()
    const team = repos.find((r) => r.id === 'r2')!
    expect(team.path).toBeNull() // caller has no local binding for the team repo
    expect(team.orgId).toBe(ORG)
  })

  // remote_url is what makes a repo clonable for a teammate who has no folder
  // for it. A column left out of the explicit select would drop it silently.
  it('reads the clone address back, and reports null for a repo that has none', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      repositories: {
        data: [
          { id: 'r1', owner_id: UID, org_id: null, name: 'perso', keywords: [], color: null, languages: null, commit: null, pull_request: null, resolve: null, issues: null, branches: null, worktree_files: null, remote_url: 'https://github.com/me/perso' },
          { id: 'r2', owner_id: UID, org_id: ORG, name: 'team', keywords: [], color: null, languages: null, commit: null, pull_request: null, resolve: null, issues: null, branches: null, worktree_files: null, remote_url: null },
        ],
        error: null,
      },
      repository_paths: { data: [], error: null },
    })
    h.state.client = client

    const repos = await new CloudStore().listRepositories()

    expect(repos.find((r) => r.id === 'r1')!.remoteUrl).toBe('https://github.com/me/perso')
    expect(repos.find((r) => r.id === 'r2')!.remoteUrl).toBeNull()
    // The select is an explicit column list: the column has to be named in it.
    const select = calls.find((c) => c.table === 'repositories' && c.method === 'select')
    expect(String(select?.args[0])).toContain('remote_url')
  })
})

describe('createRepository', () => {
  it('inserts an identity row owned by the caller and binds the local path', async () => {
    const { client, inserts, upserts } = makeClient({
      memberships: membershipsOk,
      repositories: { data: null, error: null },
      repository_paths: { data: null, error: null },
    })
    h.state.client = client

    const ownerId = await new CloudStore().createRepository({
      id: 'new-1', ownerId: null, orgId: null, name: 'demo',
      keywords: ['demo'], color: '#123', languages: { commit: 'fr' },
      commit: { format: 'angular' }, pullRequest: {}, resolve: {}, issues: {}, branches: {}, worktreeFiles: [],
      path: '/Users/me/demo',
    })

    // Returned so the caller can stamp the owner on its cached repo.
    expect(ownerId).toBe(UID)
    const row = inserts.repositories[0] as Record<string, unknown>
    expect(row.id).toBe('new-1')
    expect(row.owner_id).toBe(UID)      // owner forced to the caller
    expect(row.org_id).toBeNull()       // personal by default
    expect(row.name).toBe('demo')
    expect(row.pull_request).toEqual({}) // camelCase → snake_case column
    // The local path is bound in repository_paths, never on the identity row.
    expect(row).not.toHaveProperty('path')
    const pathRow = upserts.repository_paths[0] as Record<string, unknown>
    expect(pathRow).toMatchObject({ repo_id: 'new-1', user_id: UID, path: '/Users/me/demo' })
  })
})

describe('updateRepository', () => {
  it('updates only the shared identity (snake_cased), scoped by id, never the owner', async () => {
    const { client, updates, calls } = makeClient({
      memberships: membershipsOk,
      repositories: { data: null, error: null },
    })
    h.state.client = client

    await new CloudStore().updateRepository('r2', { name: 'renamed', pullRequest: { autoLinkTickets: true } })

    const row = updates.repositories[0] as Record<string, unknown>
    expect(row).toEqual({ name: 'renamed', pull_request: { autoLinkTickets: true } })
    expect(row).not.toHaveProperty('owner_id')
    expect(calls.some((c) => c.table === 'repositories' && c.method === 'eq' && c.args[0] === 'id' && c.args[1] === 'r2')).toBe(true)
  })

  it('maps orgId → org_id so sharing / making personal updates the scope', async () => {
    const { client, updates } = makeClient({ memberships: membershipsOk, repositories: { data: null, error: null } })
    h.state.client = client

    const store = new CloudStore()
    await store.updateRepository('r2', { orgId: ORG })     // share
    await store.updateRepository('r2', { orgId: null })    // make personal

    expect(updates.repositories[0]).toEqual({ org_id: ORG })
    expect(updates.repositories[1]).toEqual({ org_id: null })
  })
})

describe('loadRepositoryWorkflows', () => {
  it('returns each row\'s definition with its updated_at as the revision', async () => {
    const OVERLAY = { version: 1, steps: [], kinds: {} }
    const { client, calls } = makeClient({
      repository_workflows: { data: [{ repo_id: 'r1', definition: OVERLAY, updated_at: '2026-09-30T10:00:00.123456+00:00' }], error: null },
    })
    h.state.client = client

    expect(await new CloudStore().loadRepositoryWorkflows()).toEqual({
      r1: { definition: OVERLAY, revision: '2026-09-30T10:00:00.123456+00:00' },
    })
    expect(calls.find((c) => c.table === 'repository_workflows' && c.method === 'select')?.args[0]).toBe('repo_id, definition, updated_at')
  })

  it('answers null on a failed read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client } = makeClient({ repository_workflows: { data: null, error: { message: 'offline' } } })
    h.state.client = client
    expect(await new CloudStore().loadRepositoryWorkflows()).toBeNull()
  })
})

describe('saveRepositoryWorkflow', () => {
  const OVERLAY = {
    version: 2 as const,
    steps: [{ skill: 'check', mode: 'advisory' as const }],
    links: [{ from: 'commit', to: 'custom:check', kind: 'suggest' as const }],
    kinds: {},
    positions: {},
  }
  const has = (calls: RecordedCall[], method: string, ...args: unknown[]) =>
    calls.some((c) => c.table === 'repository_workflows' && c.method === method && args.every((a, i) => c.args[i] === a))

  describe('with no row expected (the default flow)', () => {
    it('inserts, never upserts, and resolves to the new revision', async () => {
      const { client, inserts, calls } = makeClient({ repository_workflows: { data: [{ repo_id: 'r1', updated_at: 't1' }], error: null } })
      h.state.client = client

      expect(await new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, null)).toBe('t1')

      expect(inserts.repository_workflows[0]).toEqual({ repo_id: 'r1', definition: OVERLAY })
      expect(has(calls, 'upsert')).toBe(false)
    })

    it('rejects as a conflict when someone created the row meanwhile (23505)', async () => {
      const { client } = makeClient({ repository_workflows: { data: null, error: { code: '23505', message: 'duplicate key' } } })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, null)).rejects.toMatchObject({ code: 'conflict' })
    })

    it('rejects as forbidden on a 42501, and when the insert returns no row', async () => {
      const denied = makeClient({ repository_workflows: { data: null, error: { code: '42501', message: 'rls' } } })
      h.state.client = denied.client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, null)).rejects.toMatchObject({ code: 'forbidden' })

      const empty = makeClient({ repository_workflows: { data: [], error: null } })
      h.state.client = empty.client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, null)).rejects.toMatchObject({ code: 'forbidden' })
    })

    it('rejects any other failure as a plain error', async () => {
      const { client } = makeClient({ repository_workflows: { data: null, error: { code: '08006', message: 'offline' } } })
      h.state.client = client
      const failure = await new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, null).catch((e) => e)
      expect(failure).toBeInstanceOf(Error)
      expect(failure.code).toBeUndefined()
    })

    it('has nothing to write going back to the default when there is still no row', async () => {
      const { client, calls } = makeClient({ repository_workflows: { data: [], error: null } })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', null, null)).resolves.toBeNull()
      expect(has(calls, 'delete')).toBe(false)
    })

    it('rejects going back to the default as a conflict when a row appeared since', async () => {
      const { client, calls } = makeClient({ repository_workflows: { data: [{ updated_at: 't9' }], error: null } })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', null, null)).rejects.toMatchObject({ code: 'conflict' })
      expect(has(calls, 'delete')).toBe(false)
    })
  })

  describe('with a row expected at a revision', () => {
    it('updates only the row still at that revision, and resolves to the new one', async () => {
      const { client, updates, calls } = makeClient({ repository_workflows: { data: [{ repo_id: 'r1', updated_at: 't2' }], error: null } })
      h.state.client = client

      expect(await new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, 't1')).toBe('t2')

      expect(updates.repository_workflows[0]).toEqual({ definition: OVERLAY })
      expect(has(calls, 'eq', 'repo_id', 'r1')).toBe(true)
      expect(has(calls, 'eq', 'updated_at', 't1')).toBe(true)
      expect(has(calls, 'upsert')).toBe(false)
    })

    it('rejects as a conflict when the update matched nothing because the row moved on', async () => {
      const { client } = makeClient({ repository_workflows: [{ data: [], error: null }, { data: [{ updated_at: 't9' }], error: null }] })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, 't1')).rejects.toMatchObject({ code: 'conflict' })
    })

    it('rejects as a conflict when the update matched nothing because the row was deleted', async () => {
      const { client } = makeClient({ repository_workflows: [{ data: [], error: null }, { data: [], error: null }] })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, 't1')).rejects.toMatchObject({ code: 'conflict' })
    })

    it('rejects as forbidden when the update matched nothing and the row is still at our revision', async () => {
      const { client } = makeClient({ repository_workflows: [{ data: [], error: null }, { data: [{ updated_at: 't1' }], error: null }] })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, 't1')).rejects.toMatchObject({ code: 'forbidden' })
    })

    it('rejects as forbidden on a 42501', async () => {
      const { client } = makeClient({ repository_workflows: { data: null, error: { code: '42501', message: 'rls' } } })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', OVERLAY, 't1')).rejects.toMatchObject({ code: 'forbidden' })
    })

    it('deletes the row still at that revision on null, which is the default flow', async () => {
      const { client, calls } = makeClient({ repository_workflows: { data: [{ repo_id: 'r1' }], error: null } })
      h.state.client = client

      await expect(new CloudStore().saveRepositoryWorkflow('r1', null, 't1')).resolves.toBeNull()

      expect(has(calls, 'delete')).toBe(true)
      expect(has(calls, 'eq', 'repo_id', 'r1')).toBe(true)
      expect(has(calls, 'eq', 'updated_at', 't1')).toBe(true)
    })

    it('takes a delete that matched nothing as done when the row is already gone', async () => {
      const { client } = makeClient({ repository_workflows: [{ data: [], error: null }, { data: [], error: null }] })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', null, 't1')).resolves.toBeNull()
    })

    it('rejects a delete that matched nothing as a conflict when the row moved on', async () => {
      const { client } = makeClient({ repository_workflows: [{ data: [], error: null }, { data: [{ updated_at: 't9' }], error: null }] })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', null, 't1')).rejects.toMatchObject({ code: 'conflict' })
    })

    it('rejects a delete that matched nothing as forbidden when the row is still at our revision', async () => {
      const { client } = makeClient({ repository_workflows: [{ data: [], error: null }, { data: [{ updated_at: 't1' }], error: null }] })
      h.state.client = client
      await expect(new CloudStore().saveRepositoryWorkflow('r1', null, 't1')).rejects.toMatchObject({ code: 'forbidden' })
    })
  })
})

describe('createRepository / setRepositoryRemoteUrl', () => {
  it('writes the clone address on creation, so it round-trips as remote_url', async () => {
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      repositories: { data: null, error: null },
      repository_paths: { data: null, error: null },
    })
    h.state.client = client

    await new CloudStore().createRepository({
      id: 'new-1', ownerId: null, orgId: null, name: 'demo',
      keywords: [], worktreeFiles: [],
      remoteUrl: 'https://github.com/acme/demo',
      path: '/Users/me/demo',
    })

    expect(inserts.repositories[0]).toMatchObject({ remote_url: 'https://github.com/acme/demo' })
  })

  it('records no address rather than an empty one when the folder has no GitHub remote', async () => {
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      repositories: { data: null, error: null },
    })
    h.state.client = client

    await new CloudStore().createRepository({
      id: 'new-2', ownerId: null, orgId: null, name: 'local-only',
      keywords: [], worktreeFiles: [], path: null,
    })

    expect(inserts.repositories[0]).toMatchObject({ remote_url: null })
  })

  // An RPC, not an UPDATE: the capture is done by whoever binds a folder, and for
  // a team repo that is an ordinary member, whom `repositories_update` rejects.
  it('contributes the address through the RPC, never through the admin-only update', async () => {
    const { client, calls, updates } = makeClient(
      { memberships: membershipsOk },
      { set_repository_remote_url: { data: true, error: null } },
    )
    h.state.client = client

    const wrote = await new CloudStore().setRepositoryRemoteUrl('r1', 'https://github.com/acme/api')

    expect(wrote).toBe(true)
    expect(calls).toContainEqual({
      table: 'rpc:set_repository_remote_url',
      method: 'rpc',
      args: [{ p_repo_id: 'r1', p_url: 'https://github.com/acme/api' }],
    })
    expect(updates.repositories).toBeUndefined()
  })

  it('reports that it did not write when the repo already has an address', async () => {
    const { client } = makeClient(
      { memberships: membershipsOk },
      { set_repository_remote_url: { data: false, error: null } },
    )
    h.state.client = client

    await expect(new CloudStore().setRepositoryRemoteUrl('r1', 'https://github.com/acme/api'))
      .resolves.toBe(false)
  })
})

describe('setRepositoryPath', () => {
  it('upserts the binding when a path is given', async () => {
    const { client, upserts } = makeClient({ memberships: membershipsOk, repository_paths: { data: null, error: null } })
    h.state.client = client
    await new CloudStore().setRepositoryPath('r1', '/Users/me/x')
    expect(upserts.repository_paths[0]).toMatchObject({ repo_id: 'r1', user_id: UID, path: '/Users/me/x' })
  })

  it('deletes the binding when the path is null/empty (unbind)', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, repository_paths: { data: null, error: null } })
    h.state.client = client
    await new CloudStore().setRepositoryPath('r1', null)
    const del = calls.filter((c) => c.table === 'repository_paths')
    expect(del.some((c) => c.method === 'delete')).toBe(true)
    expect(del.some((c) => c.method === 'eq' && c.args[0] === 'repo_id' && c.args[1] === 'r1')).toBe(true)
    expect(del.some((c) => c.method === 'eq' && c.args[0] === 'user_id' && c.args[1] === UID)).toBe(true)
  })
})

describe('loadConfig', () => {
  it('assembles repositories from the tables and never from the blob', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      configs: { data: { data: { launchMode: 'default' } }, error: null },
      repositories: {
        data: [{ id: 'r1', owner_id: UID, org_id: null, name: 'perso', keywords: ['perso'], color: null, languages: null, commit: null, pull_request: null, resolve: null, issues: null, branches: null, worktree_files: null }],
        error: null,
      },
      repository_paths: { data: [{ repo_id: 'r1', path: '/p' }], error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()
    expect(config?.launchMode).toBe('default')
    expect(Object.keys(config!.repositories)).toEqual(['perso'])
    expect(config!.repositories.perso).toMatchObject({ id: 'r1', path: '/p', needsLocalPath: false })
  })

  it('migrates legacy blob repositories into the repositories table, then strips the blob', async () => {
    const { client, inserts, upserts } = makeClient({
      memberships: membershipsOk,
      configs: { data: { data: { launchMode: 'default', repositories: { legacy: { path: '/old', keywords: ['legacy'] } } } }, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
    })
    h.state.client = client

    await new CloudStore().loadConfig()

    // The legacy repo was inserted as a personal row (org_id null, owner = caller).
    const inserted = inserts.repositories[0] as Record<string, unknown>
    expect(inserted).toMatchObject({ owner_id: UID, org_id: null, name: 'legacy' })
    // Its path was bound for the caller.
    expect(upserts.repository_paths[0]).toMatchObject({ user_id: UID, path: '/old' })
    // The blob is re-written WITHOUT repositories.
    const savedBlob = (upserts.configs[0] as { data: Record<string, unknown> }).data
    expect(savedBlob).not.toHaveProperty('repositories')
    expect(savedBlob.launchMode).toBe('default')
  })
})

// ── user settings (per-user, org-independent) ───────────────────────────────

/** A fully-NULL settings row: the user has a row but never chose anything. */
const emptySettingsRow = {
  usage_card_enabled: null,
  usage_card_minimized: null,
  usage_logs_enabled: null,
  daily_digest_enabled: null,
  split_enabled: null,
  split_active: null,
  pr_reviews_enabled: null,
  pr_reviews_poll_interval_ms: null,
  pr_reviews_auto_launch_skills: null,
  spotlight_enabled: null,
  spotlight_shortcut: null,
  auto_start_at_login: null,
  launch_mode: null,
  atlassian_integration_enabled: null,
  theme: null,
  language: null,
  sync_claude_theme: null,
}

describe('user settings', () => {
  it('maps every settings column onto the config, scoped to the current user', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
      user_settings: {
        data: {
          ...emptySettingsRow,
          usage_card_enabled: true,
          usage_card_minimized: true,
          usage_logs_enabled: true,
          daily_digest_enabled: true,
          split_enabled: true,
          split_active: false,
          pr_reviews_enabled: false,
          pr_reviews_poll_interval_ms: 120_000,
          pr_reviews_auto_launch_skills: true,
          spotlight_enabled: false,
          spotlight_shortcut: 'Alt+Shift+M',
          auto_start_at_login: true,
          launch_mode: 'acceptEdits',
          atlassian_integration_enabled: false,
          sync_claude_theme: false,
        },
        error: null,
      },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()

    expect(config).toMatchObject({
      usageCardEnabled: true,
      usageCardMinimized: true,
      usageLogsEnabled: true,
      dailyDigest: { enabled: true },
      splitEnabled: true,
      splitActive: false,
      prReviews: { enabled: false, pollIntervalMs: 120_000, autoLaunchSkills: true },
      spotlight: { enabled: false, shortcut: 'Alt+Shift+M' },
      autoStartAtLogin: true,
      launchMode: 'acceptEdits',
      integrations: { github: true, atlassian: false },
      syncClaudeTheme: false,
    })
    expect(calls.some((c) => c.table === 'user_settings' && c.method === 'eq' && c.args[0] === 'user_id' && c.args[1] === UID)).toBe(true)
  })

  it('leaves keys ABSENT for NULL columns so the app defaults still apply', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
      user_settings: { data: { ...emptySettingsRow }, error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()

    // NULL must not collapse to false: several settings treat absent as a third
    // state (autoStartAtLogin gates touching the macOS login item at all, and a
    // false there would spam a system notification on the next launch).
    expect(config).not.toHaveProperty('usageLogsEnabled')
    expect(config).not.toHaveProperty('autoStartAtLogin')
    expect(config).not.toHaveProperty('launchMode')
    expect(config).not.toHaveProperty('prReviews')
    expect(config).not.toHaveProperty('spotlight')
    expect(config).not.toHaveProperty('dailyDigest')
  })

  it('lets user_settings win over a legacy copy left in the config blob', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      configs: { data: { data: { launchMode: 'default', usageCardEnabled: true } }, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
      user_settings: { data: { ...emptySettingsRow, launch_mode: 'plan' }, error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()
    expect(config?.launchMode).toBe('plan')
    // A column the user never set falls back to whatever the legacy blob held,
    // so nothing is lost in the transition.
    expect(config?.usageCardEnabled).toBe(true)
  })

  it('ignores an invalid enum written by a newer app version', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
      user_settings: { data: { ...emptySettingsRow, launch_mode: 'someFutureMode', spotlight_shortcut: 'Control+Q', theme: 'solarized' }, error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()
    expect(config).not.toHaveProperty('launchMode')
    expect(config).not.toHaveProperty('spotlight')
    // The theme column takes any short slug so new themes need no migration,
    // which makes this the one setting a client is most likely to meet unknown.
    expect(config).not.toHaveProperty('theme')
  })

  it('reads back a theme it knows', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
      user_settings: { data: { ...emptySettingsRow, theme: 'light' }, error: null },
    })
    h.state.client = client

    expect((await new CloudStore().loadConfig())?.theme).toBe('light')
  })

  it('ignores an interface language a newer build invented', async () => {
    // The column takes any two-letter code so a new language needs no migration,
    // which makes this the second setting a client can meet unknown.
    const { client } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
      user_settings: { data: { ...emptySettingsRow, language: 'de' }, error: null },
    })
    h.state.client = client

    expect(await new CloudStore().loadConfig()).not.toHaveProperty('language')
  })

  it('reads back an interface language it knows', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      repositories: { data: [], error: null },
      repository_paths: { data: [], error: null },
      user_settings: { data: { ...emptySettingsRow, language: 'fr' }, error: null },
    })
    h.state.client = client

    expect((await new CloudStore().loadConfig())?.language).toBe('fr')
  })

  it('upserts settings keyed by user_id, mapping absent keys to NULL', async () => {
    const { client, upserts } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      user_settings: { data: null, error: null },
    })
    h.state.client = client

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const config: any = {
      version: '1',
      repositories: {},
      dailyDigest: { enabled: true },
      prReviews: { enabled: true, pollIntervalMs: 60_000 },
      spotlight: { enabled: true, shortcut: 'Control+Space' },
    }
    await new CloudStore().saveConfig(config)

    expect(upserts.user_settings[0]).toEqual({
      user_id: UID,
      usage_card_enabled: null,
      usage_card_minimized: null,
      agent_context_enabled: null,
      agent_context_minimized: null,
      usage_logs_enabled: null,
      info_sidebar_on_create: null,
      plan_sync_enabled: null,
      daily_digest_enabled: true,
      notifications_enabled: null,
      notification_agent_waiting: null,
      notification_agent_completed: null,
      notification_pr_review: null,
      notification_pr_changes_requested: null,
      split_enabled: null,
      split_active: null,
      pr_reviews_enabled: true,
      pr_reviews_poll_interval_ms: 60_000,
      // Absent within a present nested object still maps to NULL.
      pr_reviews_auto_launch_skills: null,
      spotlight_enabled: true,
      spotlight_shortcut: 'Control+Space',
      auto_start_at_login: null,
      launch_mode: null,
      default_agent_type: null,
      agent_sort: null,
      max_sessions: null,
      session_sleep_minutes: null,
      tasks_repo: null,
      plans_repo: null,
      workflow_confirm_chain: null,
      workflow_chain_limit: null,
      workflow_missing_skill: null,
      workflow_run_actions: null,
      atlassian_integration_enabled: null,
      theme: null,
      language: null,
      sync_claude_theme: null,
      code_syntax: null,
      code_font_size: null,
      default_model: null,
      confirm_agent_archive: null,
      split_new_agent_pane: null,
      default_display_mode: null,
      chat_sticky_prompt: null,
      chat_send_key: null,
      chat_tool_detail: null,
      chat_diffs: null,
      chat_timestamps: null,
      chat_prompt_color: null,
      quick_launch_repo: null,
      quick_launch_background: null,
      quick_launch_launch_mode: null,
      sidebar_compact: null,
    })
  })

  it('persists settings even when the user has no organization', async () => {
    // memberships empty → no org → the config blob cannot be written, but the
    // user-scoped settings must still land. This is the case the old org-scoped
    // blob silently dropped.
    const { client, upserts } = makeClient({
      memberships: { data: [], error: null },
      user_settings: { data: null, error: null },
    })
    h.state.client = client

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await new CloudStore().saveConfig({ version: '1', repositories: {}, launchMode: 'plan' } as any)

    expect(upserts.user_settings?.[0]).toMatchObject({ user_id: UID, launch_mode: 'plan' })
    expect(upserts.configs).toBeUndefined()
  })

  it('loads settings and personal repos when the user has no organization', async () => {
    const { client } = makeClient({
      memberships: { data: [], error: null },
      user_settings: { data: { ...emptySettingsRow, launch_mode: 'plan' }, error: null },
      repositories: {
        data: [{ id: 'r1', owner_id: UID, org_id: null, name: 'perso', keywords: ['perso'], color: null, languages: null, commit: null, pull_request: null, resolve: null, issues: null, branches: null, worktree_files: null }],
        error: null,
      },
      repository_paths: { data: [{ repo_id: 'r1', path: '/p' }], error: null },
    })
    h.state.client = client

    const config = await new CloudStore().loadConfig()
    expect(config?.launchMode).toBe('plan')
    expect(Object.keys(config!.repositories)).toEqual(['perso'])
  })
})

// ── skill invocations (one row per run) ─────────────────────────────────────

describe('recordSkillInvocation', () => {
  it('sends no org for an unmapped app id, so the run is not attributed to a team', async () => {
    const { client, inserts, from } = makeClient({
      memberships: membershipsOk,
      skill_invocations: { error: null },
    })
    h.state.client = client

    await new CloudStore().recordSkillInvocation({
      agentId: 'claude-1',
      skill: 'magic-commit',
      occurredAt: 1000,
    })

    expect(from).toHaveBeenCalledWith('skill_invocations')
    expect(inserts.skill_invocations).toHaveLength(1)
    expect(inserts.skill_invocations[0]).toMatchObject({
      // No agents loaded, so the app id maps to nothing — and with no agent_id the
      // stamp_event_org trigger keeps what arrives, which makes this value the
      // attribution rather than an FK placeholder. The resolved org would be the
      // user's first membership: an arbitrary pick nothing can ever correct, since
      // sync_event_orgs follows an agent and this row has none.
      org_id: null,
      user_id: UID,
      agent_id: null,
      skill: 'magic-commit',
      occurred_at: new Date(1000).toISOString(),
    })
  })

  it('logs a run with no agent at all (session started outside the app) as personal', async () => {
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      skill_invocations: { error: null },
    })
    h.state.client = client

    await new CloudStore().recordSkillInvocation({ skill: 'magic-commit' })

    expect(inserts.skill_invocations).toHaveLength(1)
    expect(inserts.skill_invocations[0]).toMatchObject({
      org_id: null,
      user_id: UID,
      agent_id: null,
      skill: 'magic-commit',
    })
  })

  it('still sends the org alongside a mapped agent, so the composite FK stays checkable', async () => {
    const agentRow = {
      id: 'uuid-agent-1',
      org_id: ORG,
      owner_id: UID,
      name: 'Agent A',
      ticket_id: null,
      description: null,
      branch_name: null,
      base_branch: null,
      status: null,
      repositories: [],
      metadata: { __app: { id: 'claude-1' } },
    }
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow], error: null },
      skill_invocations: { error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents() // populates agentIdMap with claude-1 → uuid-agent-1
    await store.recordSkillInvocation({ agentId: 'claude-1', skill: 'magic-commit' })

    // The trigger overwrites this org from the agent's own, so it is not an
    // attribution — it is what keeps (org_id, agent_id) CHECKABLE. A null here would
    // put a NULL in a referencing column, and MATCH SIMPLE skips the check on a NULL,
    // so a stale map entry pointing at a deleted agent would insert a dangling
    // reference instead of being rejected.
    expect(inserts.skill_invocations[0]).toMatchObject({
      org_id: ORG,
      agent_id: 'uuid-agent-1',
      skill: 'magic-commit',
    })
  })

  it('never stores the skill args', async () => {
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      skill_invocations: { error: null },
    })
    h.state.client = client

    await new CloudStore().recordSkillInvocation({ agentId: 'claude-1', skill: 'magic-plan' })

    expect(inserts.skill_invocations[0]).not.toHaveProperty('args')
  })

  it('resolves agent_id via agentIdMap once agents are loaded', async () => {
    const agentRow = {
      id: 'uuid-agent-1',
      org_id: ORG,
      owner_id: UID,
      name: 'Agent A',
      ticket_id: null,
      description: null,
      branch_name: null,
      base_branch: null,
      status: null,
      repositories: [],
      metadata: { __app: { id: 'claude-1' } },
    }
    const { client, inserts } = makeClient({
      memberships: membershipsOk,
      agents: { data: [agentRow], error: null },
      skill_invocations: { error: null },
    })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAgents()
    await store.recordSkillInvocation({ agentId: 'claude-1', skill: 'magic-pr' })

    expect((inserts.skill_invocations[0] as Record<string, unknown>).agent_id).toBe('uuid-agent-1')
  })

  // An event's org is derived from its agent by trigger, so no membership is needed
  // to record one. Requiring an org used to drop every event of a user working on
  // personal repositories alone — including one who belongs to no org at all.
  it('still records without an organization, attributing no org', async () => {
    const { client, inserts } = makeClient({
      memberships: { data: [], error: null },
      skill_invocations: { error: null },
    })
    h.state.client = client

    await new CloudStore().recordSkillInvocation({ agentId: 'claude-1', skill: 'magic-commit' })

    expect(inserts.skill_invocations).toHaveLength(1)
    expect(inserts.skill_invocations[0]).toMatchObject({ org_id: null, user_id: UID, skill: 'magic-commit' })
  })
})

// ── app installations (per-user, per-device version telemetry) ──────────────

describe('recordAppInstallation', () => {
  it('upserts the device row with the running version, on (user_id, device_id)', async () => {
    const { client, upserts, calls } = makeClient({
      memberships: membershipsOk,
      app_installations: { error: null },
    })
    h.state.client = client

    await new CloudStore().recordAppInstallation({
      deviceId: 'abc123',
      deviceName: 'macbook',
      appVersion: '0.52.1',
      platform: 'darwin',
      arch: 'arm64',
    })

    const row = upserts.app_installations[0] as Record<string, unknown>
    expect(row).toMatchObject({
      user_id: UID,
      device_id: 'abc123',
      device_name: 'macbook',
      app_version: '0.52.1',
      platform: 'darwin',
      arch: 'arm64',
    })
    expect(typeof row.last_seen_at).toBe('string')
    // first_seen_at / app_version_updated_at are left to the table's defaults and
    // trigger, so a re-launch never resets them.
    expect(row).not.toHaveProperty('first_seen_at')
    expect(row).not.toHaveProperty('app_version_updated_at')
    const upsert = calls.find((c) => c.table === 'app_installations' && c.method === 'upsert')
    expect(upsert?.args[1]).toEqual({ onConflict: 'user_id,device_id' })
  })

  it('records without requiring an organization', async () => {
    const { client, upserts } = makeClient({
      memberships: { data: [], error: null },
      app_installations: { error: null },
    })
    h.state.client = client

    await new CloudStore().recordAppInstallation({ deviceId: 'abc123', appVersion: '0.52.1' })

    expect(upserts.app_installations?.[0]).toMatchObject({
      user_id: UID,
      device_id: 'abc123',
      app_version: '0.52.1',
      device_name: null,
      platform: null,
      arch: null,
    })
  })
})

// ── health report (one row per user and device, overwritten) ────────────────

describe('saveHealthReport', () => {
  const REPORT = {
    macosVersion: '26.0.1',
    appVersion: '0.156.0',
    tools: [],
    gh: { signedIn: true },
    mcp: { registryReadable: true, checkOk: true, servers: [] },
    skillsUpdate: { finished: true, error: null },
    skills: [],
    repositories: [],
  }
  const submission = (userId = UID) => ({ userId, deviceId: 'abc123', checkedAt: Date.UTC(2027, 0, 1), report: REPORT })

  it('upserts the device row on (user_id, device_id), and says it did', async () => {
    const { client, upserts, calls } = makeClient({ memberships: { data: [], error: null }, machine_health_reports: { error: null } })
    h.state.client = client

    expect(await new CloudStore().saveHealthReport(submission())).toBe(true)

    // Exactly these columns: the timestamps belong to the table.
    expect(upserts.machine_health_reports).toEqual([
      { user_id: UID, device_id: 'abc123', checked_at: '2027-01-01T00:00:00.000Z', report: REPORT },
    ])
    const upsert = calls.find((c) => c.table === 'machine_health_reports' && c.method === 'upsert')
    expect(upsert?.args[1]).toEqual({ onConflict: 'user_id,device_id' })
  })

  it('writes nothing for an account that is no longer the signed-in one', async () => {
    const { client, upserts } = makeClient({ machine_health_reports: { error: null } })
    h.state.client = client
    expect(await new CloudStore().saveHealthReport(submission('somebody-else'))).toBe(false)
    expect(upserts.machine_health_reports).toBeUndefined()
  })

  it('answers false when signed out', async () => {
    h.state.client = null
    expect(await new CloudStore().saveHealthReport(submission())).toBe(false)
  })

  it('throws what the database refused, for the caller to log', async () => {
    const { client } = makeClient({ machine_health_reports: { error: { message: 'relation does not exist' } } })
    h.state.client = client
    await expect(new CloudStore().saveHealthReport(submission())).rejects.toThrow('saveHealthReport failed: relation does not exist')
  })
})

describe('profile', () => {
  it('loads and maps the current user profile from the profiles table', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      profiles: {
        data: { name: 'Xavier', role: 'dev', technical_level: 'expert', communication_style: 'technical', languages: ['fr'], free_text: 'likes concise answers' },
        error: null,
      },
    })
    h.state.client = client

    const profile = await new CloudStore().loadProfile()
    expect(profile).toEqual({
      name: 'Xavier',
      role: 'dev',
      technical_level: 'expert',
      communication_style: 'technical',
      languages: ['fr'],
      freeText: 'likes concise answers',
    })
    // Scoped to the current user.
    expect(calls.some((c) => c.table === 'profiles' && c.method === 'eq' && c.args[0] === 'user_id' && c.args[1] === UID)).toBe(true)
  })

  it('returns null when required fields are missing', async () => {
    const { client } = makeClient({
      memberships: membershipsOk,
      profiles: { data: { name: 'Xavier', role: null, technical_level: null, communication_style: null, languages: null, free_text: null }, error: null },
    })
    h.state.client = client
    await expect(new CloudStore().loadProfile()).resolves.toBeNull()
  })

  it('upserts the profile keyed by user_id', async () => {
    const { client, upserts } = makeClient({ memberships: membershipsOk, profiles: { data: null, error: null } })
    h.state.client = client

    await new CloudStore().saveProfile({ name: 'Xavier', role: 'dev', technical_level: 'expert', freeText: 'x' })

    expect(upserts.profiles[0]).toMatchObject({
      user_id: UID,
      name: 'Xavier',
      role: 'dev',
      technical_level: 'expert',
      communication_style: null,
      languages: [],
      free_text: 'x',
    })
  })

  /**
   * The upsert trap, and why it gets a type AND a test.
   *
   * saveProfile writes every optional column as `?? null`, and the renderer's
   * profileFromDraft() rebuilds a whole UserProfile on every interaction — so an
   * `avatar_url` added to this payload "for symmetry" would send null on each
   * pill click and delete the photo the user uploaded in the Account tab, a loss
   * that would only show up on the next launch.
   *
   * `ProfileUpsertPayload` is what stops that edit compiling. This test is what
   * holds the runtime half the type cannot see: that no key of the payload
   * actually sent reaches the avatar column, under any spelling, when the profile
   * handed in carries a photo — which is exactly what a UserProfile read back by
   * loadProfile does. The photo is written by setAvatar/removeAvatar, which name
   * that column and nothing else. Mirrored in webapp/lib/profileShape.test.ts.
   */
  it('never sends avatar_url in the profile upsert, so a profile edit cannot wipe the photo', async () => {
    const { client, upserts } = makeClient({ memberships: membershipsOk, profiles: { data: null, error: null } })
    h.state.client = client

    await new CloudStore().saveProfile({
      name: 'Xavier',
      role: 'dev',
      technical_level: 'expert',
      avatar_url: `${UID}/avatar.webp`,
    })

    const payload = upserts.profiles[0] as Record<string, unknown>
    expect(Object.keys(payload)).not.toContain('avatar_url')
    expect(Object.keys(payload).filter((k) => /avatar/i.test(k))).toEqual([])
  })
})

// ── avatar (Storage blob + profiles.avatar_url pointer) ─────────────────────
//
// The three methods each span BOTH halves of the client — an object in the
// `avatars` bucket and a column in `profiles` — and everything worth asserting
// about them is about how those two halves relate: which is written first, which
// is skipped when the other fails, and which is still cleaned up when the other
// was already gone.
//
// None of these tests configures `memberships`: a profile photo belongs to a
// person, not to an organization, so all three go through userContext(), which
// wants an authed client and a session and asks about nothing else.

describe('avatar', () => {
  /** The one path the app ever writes for this user (see desktop/src/avatar.ts). */
  const PATH = `${UID}/avatar.webp`
  /**
   * The twelve bytes a WebP always opens with: 'RIFF', a chunk length, 'WEBP'.
   *
   * A real header rather than four arbitrary bytes because setAvatar now refuses a
   * payload that is not a WebP container (see parseAvatarDataUrl in
   * desktop/src/avatar.ts) — a stand-in would be rejected before it ever reached
   * the bucket. What these tests are about is that these EXACT bytes arrive: that
   * the base64 payload was decoded, and that the `data:…;base64,` preamble was not
   * decoded along with it.
   */
  const BYTES = Buffer.from([
    0x52, 0x49, 0x46, 0x46, // 'RIFF'
    0x1a, 0x00, 0x00, 0x00, // chunk length
    0x57, 0x45, 0x42, 0x50, // 'WEBP'
  ])
  const DATA_URL = `data:image/webp;base64,${BYTES.toString('base64')}`

  /** A Blob as far as getAvatarDataUrl is concerned: one arrayBuffer(). */
  const blobOf = (bytes: Buffer) => ({ arrayBuffer: async () => new Uint8Array(bytes).buffer })

  it('uploads the object BEFORE pointing the profile row at it', async () => {
    const { client, calls } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { upload: { data: { path: PATH }, error: null } },
    )
    h.state.client = client

    await new CloudStore().setAvatar(DATA_URL)

    const upload = calls.findIndex((c) => c.table === 'storage:avatars' && c.method === 'upload')
    const pointer = calls.findIndex((c) => c.table === 'profiles' && c.method === 'upsert')
    expect(upload).toBeGreaterThanOrEqual(0)
    expect(pointer).toBeGreaterThanOrEqual(0)
    // The ORDER, not just the pair. Between the two writes the failure modes are
    // not symmetric: an orphan blob is overwritten by the next upload, while a
    // column pointing at a missing object turns every mount into a 404.
    expect(upload).toBeLessThan(pointer)
  })

  it('uploads the decoded bytes as a replaceable webp', async () => {
    const { client, calls } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { upload: { data: { path: PATH }, error: null } },
    )
    h.state.client = client

    await new CloudStore().setAvatar(DATA_URL)

    const upload = calls.find((c) => c.table === 'storage:avatars' && c.method === 'upload')
    // `upsert: true` is what makes one object per user work at all — a change
    // replaces the photo in place instead of being refused as a duplicate key —
    // and the contentType is what a later download hands back as its data URL
    // prefix, so it has to be the stored format rather than whatever was picked.
    expect(upload?.args).toEqual([
      PATH,
      BYTES,
      { upsert: true, contentType: 'image/webp', cacheControl: '0' },
    ])
  })

  /**
   * The regression this locks: an avatar that saves and then comes back as the
   * PREVIOUS one for an hour.
   *
   * `cacheControl` has to be passed EXPLICITLY, because the option storage-js picks
   * when it is absent is '3600' and it is written onto the stored object. Paired with
   * a key that never changes (one blessed object per user, pinned by the write
   * policies) that default means a change is invisible to every later read until the
   * hour is out — the user's own next launch, and the members list beside their name.
   * Nothing reports an error, because nothing failed: the bytes really were stored.
   *
   * Asserted as its own test rather than only inside the options above, so that a
   * future edit to that object literal has to answer for this specifically.
   */
  it('stores the object so that nothing may serve it from cache', async () => {
    const { client, calls } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { upload: { data: { path: PATH }, error: null } },
    )
    h.state.client = client

    await new CloudStore().setAvatar(DATA_URL)

    const upload = calls.find((c) => c.table === 'storage:avatars' && c.method === 'upload')
    const options = upload?.args[2] as { cacheControl?: string } | undefined
    expect(options?.cacheControl).toBe('0')
  })

  it('writes the pointer as an upsert of the two avatar columns only', async () => {
    const { client, calls, upserts } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { upload: { data: { path: PATH }, error: null } },
    )
    h.state.client = client

    await new CloudStore().setAvatar(DATA_URL)

    // UPSERT, not update: the Account tab is reachable without ever opening the
    // Profile tab, so there may be no `profiles` row at all — an `update` would
    // report success having matched zero rows, leaving the object in the bucket
    // with nothing referencing it and the photo gone on the next launch.
    expect(calls.some((c) => c.table === 'profiles' && c.method === 'update')).toBe(false)
    const pointer = calls.find((c) => c.table === 'profiles' && c.method === 'upsert')
    expect(pointer?.args[1]).toEqual({ onConflict: 'user_id' })
    // And only those two columns, because PostgREST writes exactly what it is
    // handed: a payload carrying more would blank the profile fields on a photo change.
    expect(upserts.profiles[0]).toEqual({ user_id: UID, avatar_url: PATH })
  })

  // The payload arrives over the preload bridge, so it is untrusted input to this
  // process. The verdicts themselves are exhaustively covered in avatar.test.ts;
  // what matters HERE is that a refused payload never reaches the bucket, and that
  // the store defers to that one parser instead of re-deciding for itself.
  it.each([
    ['a string that is not a data URL', 'https://example.com/face.png', 'unreadable'],
    ['a data URL of another format', 'data:image/png;base64,iVBORw0KGgo=', 'unreadable'],
    ['an empty payload', 'data:image/webp;base64,', 'unreadable'],
    ['base64 outside the alphabet', 'data:image/webp;base64,AAA!', 'unreadable'],
    ['bytes that are not a WebP container', 'data:image/webp;base64,iVBORw0KGgoAAAAA', 'not_webp'],
  ])('refuses %s without touching Storage', async (_label, payload, reason) => {
    const { client, calls } = makeClient({ profiles: { data: null, error: null } })
    h.state.client = client

    await expect(new CloudStore().setAvatar(payload)).rejects.toThrow(
      `setAvatar failed: the image was refused (${reason})`,
    )
    expect(calls.some((c) => c.table === 'storage:avatars')).toBe(false)
    expect(calls.some((c) => c.table === 'profiles')).toBe(false)
  })

  it('refuses an oversized payload without allocating it', async () => {
    const { client, calls } = makeClient({ profiles: { data: null, error: null } })
    h.state.client = client

    // Over the byte cap once decoded. The parser reaches that verdict from the
    // base64 length alone, which is the point: nothing here allocates 5 MB to
    // discover it.
    const payload = 'A'.repeat(Math.ceil((AVATAR_MAX_BYTES + 3) / 3) * 4)
    await expect(new CloudStore().setAvatar(`data:image/webp;base64,${payload}`)).rejects.toThrow(
      'setAvatar failed: the image was refused (too_large)',
    )
    expect(calls).toEqual([])
  })

  it('does not write the pointer row when the upload fails', async () => {
    const { client, upserts } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { upload: { data: null, error: { message: 'bucket unavailable' } } },
    )
    h.state.client = client

    await expect(new CloudStore().setAvatar(DATA_URL)).rejects.toThrow('setAvatar failed: bucket unavailable')
    // The whole reason the upload goes first: a failed one leaves the column
    // exactly as it was, still describing whatever is actually in the bucket.
    expect(upserts.profiles).toBeUndefined()
  })

  it('removeAvatar deletes the object and clears the column', async () => {
    const { client, calls, upserts } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { remove: { data: [{ name: PATH }], error: null } },
    )
    h.state.client = client

    await new CloudStore().removeAvatar()

    const remove = calls.find((c) => c.table === 'storage:avatars' && c.method === 'remove')
    expect(remove?.args).toEqual([[PATH]])
    expect(upserts.profiles[0]).toEqual({ user_id: UID, avatar_url: null })
  })

  it('clears the column even when the object was already gone', async () => {
    // Storage answers a remove of a missing key with an empty list and no error.
    // The column must still be cleared: a pointer left behind would keep the UI
    // showing a photo it can no longer fetch and can no longer delete either.
    const { client, upserts } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { remove: { data: [], error: null } },
    )
    h.state.client = client

    await new CloudStore().removeAvatar()

    expect(upserts.profiles[0]).toEqual({ user_id: UID, avatar_url: null })
  })

  it('getAvatarDataUrl downloads the object and returns it as a webp data URL', async () => {
    const { client, calls } = makeClient(
      { profiles: { data: { avatar_url: PATH }, error: null } },
      {},
      {},
      { download: { data: blobOf(BYTES), error: null } },
    )
    h.state.client = client

    await expect(new CloudStore().getAvatarDataUrl()).resolves.toBe(DATA_URL)
    const download = calls.find((c) => c.table === 'storage:avatars' && c.method === 'download')
    expect(download?.args).toEqual([PATH])
  })

  /**
   * THE `Cmd+R` REGRESSION, in one test.
   *
   * Reloading the window restarts the RENDERER, not this process, so a save made a
   * moment earlier is still known here. It has to be, because a download of the path at
   * that instant is answered by the CDN with the PREVIOUS version — which is exactly
   * what made a saved avatar revert the moment the window reloaded.
   *
   * The download mock therefore hands back DIFFERENT bytes on purpose: it stands in for
   * the stale copy production really serves, and the assertion is that we do not take
   * it.
   */
  it('getAvatarDataUrl answers with the just-saved photo, not the stale object', async () => {
    const stale = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x99, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])
    const { client } = makeClient(
      { profiles: { data: { avatar_url: PATH }, error: null } },
      {},
      {},
      { upload: { data: { path: PATH }, error: null }, download: { data: blobOf(stale), error: null } },
    )
    h.state.client = client

    const store = new CloudStore()
    await expect(store.setAvatar(DATA_URL)).resolves.toEqual({ ok: true })
    await expect(store.getAvatarDataUrl()).resolves.toBe(DATA_URL)
  })

  it('getAvatarDataUrl returns null without a download when the column is empty', async () => {
    const { client, calls } = makeClient({ profiles: { data: { avatar_url: null }, error: null } })
    h.state.client = client

    await expect(new CloudStore().getAvatarDataUrl()).resolves.toBeNull()
    // The gate matters because there is no photo for most users: without it every
    // mount would spend a failed round trip discovering that.
    expect(calls.some((c) => c.table === 'storage:avatars')).toBe(false)
  })

  it('getAvatarDataUrl returns null rather than throwing when the download fails', async () => {
    const { client } = makeClient(
      { profiles: { data: { avatar_url: PATH }, error: null } },
      {},
      {},
      { download: { data: null, error: { message: 'object not found' } } },
    )
    h.state.client = client

    // A photo that cannot be fetched right now shows as the generic-icon
    // fallback. Throwing here would take the Account tab down with it.
    await expect(new CloudStore().getAvatarDataUrl()).resolves.toBeNull()
  })

  it('reports a write it did make', async () => {
    const { client } = makeClient(
      { profiles: { data: null, error: null } },
      {},
      {},
      { upload: { data: { path: PATH }, error: null }, remove: { data: null, error: null } },
    )
    h.state.client = client

    const store = new CloudStore()
    await expect(store.setAvatar(DATA_URL)).resolves.toEqual({ ok: true })
    await expect(store.removeAvatar()).resolves.toEqual({ ok: true })
  })

  /**
   * THE READ MAY ANSWER NEUTRALLY; THE TWO WRITES MAY NOT.
   *
   * `getAvatarDataUrl` returning null with no session is the honest answer to a
   * question — there is nothing to show, and the card draws the generic face. The
   * writes are not questions. Resolving quietly told the IPC layer above that an
   * upload had completed, so it answered `{ ok: true }` and the Account tab published
   * the bytes it was holding to every surface that draws a face: the change looked
   * saved, in the card and in the sidebar, and was gone at the next read.
   *
   * `calls` staying empty is asserted alongside, because the two claims are different
   * and both matter: `offline` says no write happened, and this says none was even
   * attempted.
   */
  it('reports a write it did not make, and touches nothing, when there is no session', async () => {
    const { client, calls } = makeClient({ profiles: { data: null, error: null } })
    h.state.client = client
    h.state.session = null // userContext() bails after the client resolves

    const store = new CloudStore()
    await expect(store.setAvatar(DATA_URL)).resolves.toEqual({ ok: false, reason: 'offline' })
    await expect(store.removeAvatar()).resolves.toEqual({ ok: false, reason: 'offline' })
    // The read is the one of the three that MAY answer with nothing.
    await expect(store.getAvatarDataUrl()).resolves.toBeNull()
    expect(calls).toEqual([])
  })

  it('reports a write it did not make when there is no authed client at all', async () => {
    h.state.client = null // getAuthedClient() → null → userContext() bails

    const store = new CloudStore()
    await expect(store.setAvatar(DATA_URL)).resolves.toEqual({ ok: false, reason: 'offline' })
    await expect(store.removeAvatar()).resolves.toEqual({ ok: false, reason: 'offline' })
    await expect(store.getAvatarDataUrl()).resolves.toBeNull()
  })
})

// ── loadAvatarDataUrls (teammates' photos, keyed by user) ──────────────────
//
// A different question from getAvatarDataUrl, and the tests reflect that: nothing
// here reads `profiles`. The pointers arrive from list_org_members in the main
// process (`profiles_select` is own-rows only, so this store could not read them),
// and everything worth asserting is about the bytes — which downloads are skipped
// because the cache already has them, which failures are survivable, and what makes
// the caller's own face refresh before the TTL is up.
//
// Its own client factory rather than makeClient's: the shared one answers every
// download with the same canned result, and a roster is several different objects.

describe('loadAvatarDataUrls', () => {
  const WEBP = (tail: number) => Buffer.from([
    0x52, 0x49, 0x46, 0x46, // 'RIFF'
    0x1a, 0x00, 0x00, 0x00, // chunk length
    0x57, 0x45, 0x42, 0x50, // 'WEBP'
    tail,                   // one byte per user, so the mapping is checkable
  ])
  const urlOf = (tail: number) => `data:image/webp;base64,${WEBP(tail).toString('base64')}`
  const pathOf = (uid: string) => `${uid}/avatar.webp`

  /**
   * A client whose bucket holds exactly `bytesByPath`. Anything else 404s, which is
   * what a pointer left behind by a half-finished upload looks like from here.
   * `downloads` records every path asked for, in order — the cache assertions are
   * about that list not growing.
   */
  function makeAvatarClient(bytesByPath: Record<string, Buffer>) {
    const downloads: string[] = []
    const storage = {
      from: () => ({
        download: (path: string) => {
          downloads.push(path)
          const bytes = bytesByPath[path]
          return Promise.resolve(
            bytes
              ? { data: { arrayBuffer: async () => new Uint8Array(bytes).buffer }, error: null }
              : { data: null, error: { message: 'object not found' } },
          )
        },
        upload: () => Promise.resolve({ data: { path: '' }, error: null }),
        remove: () => Promise.resolve({ data: null, error: null }),
      }),
    }
    const from = () => ({ upsert: () => Promise.resolve({ error: null }) })
    return { client: { from, rpc: async () => ({ data: null, error: null }), storage }, downloads }
  }

  it('keys the bytes by USER, not by the path they were fetched from', async () => {
    const { client } = makeAvatarClient({ [pathOf('u1')]: WEBP(1), [pathOf('u2')]: WEBP(2) })
    h.state.client = client

    // The renderer draws rows keyed by user id and knows nothing about object paths,
    // so a result keyed the other way would have to be re-joined at the call site.
    await expect(
      new CloudStore().loadAvatarDataUrls({ u1: pathOf('u1'), u2: pathOf('u2') }),
    ).resolves.toEqual({ u1: urlOf(1), u2: urlOf(2) })
  })

  it('omits a member whose object is missing and still returns the others', async () => {
    const { client } = makeAvatarClient({ [pathOf('u1')]: WEBP(1) })
    h.state.client = client

    // One dangling pointer must not cost the whole roster its faces — and the absent
    // key is exactly what "no photo" already means to the renderer, so there is
    // nothing for it to special-case.
    await expect(
      new CloudStore().loadAvatarDataUrls({ u1: pathOf('u1'), u2: pathOf('u2') }),
    ).resolves.toEqual({ u1: urlOf(1) })
  })

  it('downloads each object once, however many times the roster is read', async () => {
    const { client, downloads } = makeAvatarClient({ [pathOf('u1')]: WEBP(1) })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAvatarDataUrls({ u1: pathOf('u1') })
    await expect(store.loadAvatarDataUrls({ u1: pathOf('u1') })).resolves.toEqual({ u1: urlOf(1) })

    // The members list is re-read on mount and after every membership write. Without
    // the cache, opening Settings twice re-fetches the whole team.
    expect(downloads).toEqual([pathOf('u1')])
  })

  it('remembers a MISS too, so a dangling pointer is not retried on every read', async () => {
    const { client, downloads } = makeAvatarClient({})
    h.state.client = client

    const store = new CloudStore()
    await store.loadAvatarDataUrls({ u1: pathOf('u1') })
    await store.loadAvatarDataUrls({ u1: pathOf('u1') })

    // Caching only the successes would leave the one path that always fails as the
    // one path fetched every single time.
    expect(downloads).toEqual([pathOf('u1')])
  })

  /**
   * THE CALLER'S OWN FACE IS KNOWN, NOT RE-FETCHED — and re-fetching is the bug.
   *
   * The object key is a constant, so nothing about the PATH says the bytes moved on,
   * and the bucket is served through a CDN that purges asynchronously. Measured against
   * production: for the first seconds after a save, a download of the path is answered
   * with the PREVIOUS version. So going back to the network here does not merely cost a
   * request — it loses a race, and caches the old face for the rest of the TTL, right
   * after the user watched themselves upload a new one.
   *
   * There is nothing to fetch. `setAvatar` was handed the bytes, the server took them,
   * and the assertion is on the VALUE rather than on a download count for that reason:
   * what matters is that the roster shows the face that was just saved.
   */
  it('shows the caller the face they just saved, without asking the bucket', async () => {
    const { client, downloads } = makeAvatarClient({ [pathOf(UID)]: WEBP(1) })
    h.state.client = client

    const store = new CloudStore()
    await expect(store.loadAvatarDataUrls({ [UID]: pathOf(UID) })).resolves.toEqual({ [UID]: urlOf(1) })
    await store.setAvatar(urlOf(9))

    await expect(store.loadAvatarDataUrls({ [UID]: pathOf(UID) })).resolves.toEqual({ [UID]: urlOf(9) })
    // One download, from before the save. The second read is answered from what the
    // save already knew.
    expect(downloads).toEqual([pathOf(UID)])
  })

  it('stops showing a face the caller just removed, without asking the bucket', async () => {
    const { client, downloads } = makeAvatarClient({ [pathOf(UID)]: WEBP(1) })
    h.state.client = client

    const store = new CloudStore()
    await store.loadAvatarDataUrls({ [UID]: pathOf(UID) })
    await store.removeAvatar()

    // The same race wearing the other sign: a re-fetch here can still be handed the
    // object that was just deleted, putting the removed face back on screen.
    await expect(store.loadAvatarDataUrls({ [UID]: pathOf(UID) })).resolves.toEqual({})
    expect(downloads).toEqual([pathOf(UID)])
  })

  it('asks for nothing when there is no session', async () => {
    const { client, downloads } = makeAvatarClient({ [pathOf('u1')]: WEBP(1) })
    h.state.client = client
    h.state.session = null

    await expect(new CloudStore().loadAvatarDataUrls({ u1: pathOf('u1') })).resolves.toEqual({})
    expect(downloads).toEqual([])
  })

  it('skips an empty path instead of asking the bucket about it', async () => {
    const { client, downloads } = makeAvatarClient({ [pathOf('u1')]: WEBP(1) })
    h.state.client = client

    await expect(
      new CloudStore().loadAvatarDataUrls({ u1: pathOf('u1'), u2: '' }),
    ).resolves.toEqual({ u1: urlOf(1) })
    expect(downloads).toEqual([pathOf('u1')])
  })
})

describe('saveConfig', () => {
  it('never stores repositories or settings in the blob but keeps the shared projection', async () => {
    const { client, upserts } = makeClient({
      memberships: membershipsOk,
      configs: { data: null, error: null },
      user_settings: { data: null, error: null },
    })
    h.state.client = client

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const config: any = {
      version: '1',
      launchMode: 'default',
      spotlight: { enabled: true, shortcut: 'Alt+M' },
      repositories: { demo: { id: 'r1', path: '/p', keywords: ['kw'], commit: { format: 'angular' } } },
    }
    await new CloudStore().saveConfig(config)

    const savedBlob = (upserts.configs[0] as { data: Record<string, unknown> }).data
    expect(savedBlob).not.toHaveProperty('repositories')
    // Settings now live in user_settings — the blob must not keep a second copy.
    expect(savedBlob).not.toHaveProperty('launchMode')
    expect(savedBlob).not.toHaveProperty('spotlight')
    expect(savedBlob.version).toBe('1')
    // Shared projection derived from the in-memory repos is still mirrored top-level.
    expect(savedBlob.repoKeywords).toEqual({ demo: ['kw'] })
    expect(savedBlob.commit).toEqual({ format: 'angular' })
  })
})

describe('savePlanSpec — the plan history', () => {
  // The revision itself is the database's (the record_revision trigger, covered by
  // supabase/tests/plan_revisions.test.sql). What the app owes it is one header, on the
  // agent's upload and nowhere else: without it the planner's rewrites read as hand edits.
  it('marks the spec upload as the agent\'s with x-magic-plan-source', async () => {
    const { client, calls } = makeClient({}, {}, { plan_sessions: { data: [{ id: 'session-1' }], error: null } })
    h.state.client = client

    await new CloudStore().savePlanSpec({ agentId: 'claude-1', specPath: '/r/.magic/spec-x.md', spec: '# Spec', specOversize: false })

    const planCalls = calls.filter((c) => c.table === 'plan_sessions')
    expect(planCalls.map((c) => c.method)).toEqual(['upsert', 'select', 'setHeader'])
    expect(planCalls[2].args).toEqual(['x-magic-plan-source', 'agent'])
  })

  // Who may see and edit the plan is the column's default on the first insert ('personal',
  // 20260924090000) and the author's choice after that. The upload must never carry it: an
  // `edit_policy` in the upsert would land in its `DO UPDATE SET` and overwrite that choice
  // on every save.
  it('never sends edit_policy, so the default applies and a later choice is kept', async () => {
    const { client, calls } = makeClient({}, {}, { plan_sessions: { data: [{ id: 'session-1' }], error: null } })
    h.state.client = client

    await new CloudStore().savePlanSpec({ agentId: 'claude-1', specPath: '/r/.magic/spec-x.md', spec: '# Spec', specOversize: false })

    const upsert = calls.find((c) => c.table === 'plan_sessions' && c.method === 'upsert')
    expect(upsert?.args[0]).not.toHaveProperty('edit_policy')
  })
})

describe('saveConfig user_settings', () => {
  /** What the database holds: a dark Mac with notifications on, every other column unset. */
  const REMOTE = { theme: 'dark', notifications_enabled: true }

  /** Load the config as hydrateConfig does: through the store, defaulted, then kept. */
  async function hydrate(store: CloudStore): Promise<Config> {
    const config = (await store.loadConfig())!
    applySettingsDefaults(config)
    adoptLoadedSettingsRow(config)
    return config
  }

  const settingsUpserts = (calls: RecordedCall[]) =>
    calls.filter((c) => c.table === 'user_settings' && c.method === 'upsert').map((c) => c.args[0])

  beforeEach(() => {
    resetUserSettingsSync()
  })

  it('writes no settings when a save follows a load with nothing changed', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, user_settings: { data: REMOTE, error: null } })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    await store.saveConfig(config)

    expect(settingsUpserts(calls)).toEqual([])
  })

  it('sends only the column the Mac changed, never the theme the phone just set', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, user_settings: { data: REMOTE, error: null } })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    // The phone has set a light theme; its event has not arrived when the Mac saves.
    config.notifications = { ...config.notifications, enabled: false }
    await store.saveConfig(config)

    expect(settingsUpserts(calls)).toEqual([{ user_id: UID, notifications_enabled: false }])
    // The phone's event, still carrying notifications on, brings the theme alone.
    expect(takeIncomingSettingsRow({ ...emptyRow(), ...REMOTE, theme: 'light' })).toEqual({ theme: 'light' })
  })

  it('never sends the old value of a column the phone changed while the write waited', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, user_settings: { data: REMOTE, error: null } })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    // The Mac saves; the phone's theme lands before the write goes out, while the
    // config handed to the save still holds the old theme.
    config.notifications = { ...config.notifications, enabled: false }
    const saving = store.saveConfig(config)
    takeIncomingSettingsRow({ ...emptyRow(), ...REMOTE, theme: 'light' })
    await saving

    expect(settingsUpserts(calls)).toEqual([{ user_id: UID, notifications_enabled: false }])
  })

  it('carries a failed write into the save queued while it was out', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      user_settings: [{ data: REMOTE, error: null }, { error: { message: 'offline' } }, { data: null, error: null }],
    })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    config.notifications = { ...config.notifications, enabled: false }
    const first = store.saveConfig(config).catch(() => undefined)
    // The theme changes while the notifications write is out.
    while (settingsUpserts(calls).length === 0) await Promise.resolve()
    const second = store.saveConfig({ ...config, theme: 'light' })
    await Promise.all([first, second])

    expect(settingsUpserts(calls)).toEqual([
      { user_id: UID, notifications_enabled: false },
      { user_id: UID, notifications_enabled: false, theme: 'light' },
    ])
  })

  it('drops a settings save made before a sign-out', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, user_settings: { data: REMOTE, error: null } })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    config.language = 'fr'
    const saving = store.saveConfig(config)
    // Signed out, and someone else signed in, before the write went out.
    resetUserSettingsSync()
    await saving

    expect(settingsUpserts(calls)).toEqual([])
  })

  it('sends a column again after its write failed', async () => {
    const { client, calls } = makeClient({
      memberships: membershipsOk,
      user_settings: [{ data: REMOTE, error: null }, { error: { message: 'offline' } }, { data: null, error: null }],
    })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    config.language = 'fr'
    await expect(store.saveConfig(config)).rejects.toThrow(/offline/)
    await store.saveConfig(config)

    expect(settingsUpserts(calls)).toEqual([
      { user_id: UID, language: 'fr' },
      { user_id: UID, language: 'fr' },
    ])
  })

  it('runs saves one at a time, the latest save carrying every change', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, user_settings: { data: REMOTE, error: null } })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    // Two quick toggles: the first write already carries both, the second has nothing left.
    const first = { ...config, language: 'fr' as const }
    const second = { ...first, theme: 'light' as const }
    await Promise.all([store.saveConfig(first), store.saveConfig(second)])

    expect(settingsUpserts(calls)).toEqual([{ user_id: UID, language: 'fr', theme: 'light' }])
  })

  it('writes no settings after their read failed, rather than defaults over the row', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, user_settings: { error: { message: 'offline' } } })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    await store.saveConfig(config)

    expect(settingsUpserts(calls)).toEqual([])
  })

  it('sends the whole row when the user has none yet', async () => {
    const { client, calls } = makeClient({ memberships: membershipsOk, user_settings: { data: null, error: null } })
    h.state.client = client
    const store = new CloudStore()
    const config = await hydrate(store)

    await store.saveConfig(config)

    const [sent] = settingsUpserts(calls) as Record<string, unknown>[]
    expect(Object.keys(sent).sort()).toEqual(['user_id', ...USER_SETTINGS_COLUMN_NAMES].sort())
  })
})
