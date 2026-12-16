import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { RepositoryMetadata } from '../../types'

// Mock the authed client + session store so the realtime module exercises only
// its own lifecycle logic (no network, no socket). vi.hoisted shares mutable
// state the factories (hoisted above imports) can read per test.
const h = vi.hoisted(() => {
  const channel = {
    on: vi.fn(),
    subscribe: vi.fn(),
  }
  // `on` and `subscribe` return the channel for chaining.
  channel.on.mockReturnValue(channel)
  channel.subscribe.mockReturnValue(channel)

  const authSubscription = { unsubscribe: vi.fn() }
  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn().mockResolvedValue(undefined),
    realtime: { setAuth: vi.fn() },
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: authSubscription } })),
    },
  }
  const state = {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    client: client as any,
    token: 'access-token' as string | undefined,
  }
  return { channel, authSubscription, client, state }
})

vi.mock('./auth', () => ({
  getAuthedClient: vi.fn(async () => h.state.client),
}))

vi.mock('./session-store', () => ({
  loadSession: () => (h.state.token ? { access_token: h.state.token } : null),
}))

import {
  startOrgAgentsRealtime,
  stopOrgAgentsRealtime,
  isOrgAgentsRealtimeActive,
  setRealtimeEmitters,
  mapOrgAgentRow,
} from './realtime'
import type { OrgAgentRow } from './realtime'

let changes: unknown[]
let statuses: unknown[]

beforeEach(async () => {
  vi.clearAllMocks()
  h.channel.on.mockReturnValue(h.channel)
  h.channel.subscribe.mockReturnValue(h.channel)
  h.state.client = {
    channel: vi.fn(() => h.channel),
    removeChannel: vi.fn().mockResolvedValue(undefined),
    realtime: { setAuth: vi.fn() },
    auth: { onAuthStateChange: vi.fn(() => ({ data: { subscription: h.authSubscription } })) },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any
  h.state.token = 'access-token'
  changes = []
  statuses = []
  setRealtimeEmitters(
    (c) => changes.push(c),
    (s) => statuses.push(s),
  )
  // Ensure a clean channel between tests.
  await stopOrgAgentsRealtime()
})

describe('startOrgAgentsRealtime', () => {
  it('authorizes the socket then subscribes to every agent RLS lets through', async () => {
    await startOrgAgentsRealtime()

    expect(h.state.client.realtime.setAuth).toHaveBeenCalledWith('access-token')
    expect(h.state.client.channel).toHaveBeenCalledWith('org-agents')
    expect(h.channel.on).toHaveBeenCalledWith(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'agents' },
      expect.any(Function),
    )
    expect(h.channel.subscribe).toHaveBeenCalled()
    expect(isOrgAgentsRealtimeActive()).toBe(true)
  })

  it('is a no-op when already subscribed', async () => {
    await startOrgAgentsRealtime()
    await startOrgAgentsRealtime()
    expect(h.state.client.channel).toHaveBeenCalledTimes(1)
  })

  it('serializes concurrent starts so no channel is orphaned', async () => {
    // The connectivity poller can fire a start while one is already in flight.
    // Without serialization they interleave across the getAuthedClient await
    // and each opens a channel, leaking the first. The lock must collapse these
    // into a single subscription.
    await Promise.all([
      startOrgAgentsRealtime(),
      startOrgAgentsRealtime(),
    ])
    expect(h.state.client.channel).toHaveBeenCalledTimes(1)
    expect(isOrgAgentsRealtimeActive()).toBe(true)
  })

  it('does nothing when there is no session token', async () => {
    h.state.token = undefined
    await startOrgAgentsRealtime()
    expect(h.state.client.channel).not.toHaveBeenCalled()
    expect(isOrgAgentsRealtimeActive()).toBe(false)
  })

  it('maps channel status to live / reconnecting', async () => {
    await startOrgAgentsRealtime()
    const statusCb = h.channel.subscribe.mock.calls[0][0] as (s: string) => void
    statusCb('SUBSCRIBED')
    statusCb('CHANNEL_ERROR')
    statusCb('TIMED_OUT')
    expect(statuses).toEqual(['live', 'reconnecting', 'reconnecting'])
  })

  it('forwards INSERT/UPDATE with a mapped agent and DELETE with the row id', async () => {
    await startOrgAgentsRealtime()
    const changeCb = h.channel.on.mock.calls[0][2] as (payload: unknown) => void

    changeCb({
      eventType: 'INSERT',
      new: { id: 'uuid-1', owner_id: 'u1', name: 'Agent A', ticket_id: 'T-1', status: 'in progress', repositories: ['/repo'], updated_at: '2026-07-24T00:00:00Z' },
    })
    changeCb({ eventType: 'DELETE', old: { id: 'uuid-1' } })

    expect(changes).toEqual([
      {
        eventType: 'INSERT',
        id: 'uuid-1',
        agent: {
          id: 'uuid-1',
          ownerId: 'u1',
          orgId: null,
          name: 'Agent A',
          ticketId: 'T-1',
          status: 'in progress',
          repositories: ['/repo'],
          updatedAt: '2026-07-24T00:00:00Z',
        },
      },
      { eventType: 'DELETE', id: 'uuid-1' },
    ])
  })

  it('reports an archived agent as a removal, not as an update', async () => {
    // Closing an agent archives the row, so it reaches the socket as an UPDATE.
    // Every consumer's contract for "gone" is DELETE.
    await startOrgAgentsRealtime()
    const changeCb = h.channel.on.mock.calls[0][2] as (payload: unknown) => void

    changeCb({
      eventType: 'UPDATE',
      new: { id: 'uuid-1', owner_id: 'u1', name: 'Agent A', repositories: [], archived_at: '2026-07-27T10:00:00Z' },
    })

    expect(changes).toEqual([{ eventType: 'DELETE', id: 'uuid-1' }])
  })

  it('still maps a normal UPDATE when archived_at is null', async () => {
    await startOrgAgentsRealtime()
    const changeCb = h.channel.on.mock.calls[0][2] as (payload: unknown) => void

    changeCb({
      eventType: 'UPDATE',
      new: { id: 'uuid-1', owner_id: 'u1', name: 'Agent A', repositories: [], archived_at: null },
    })

    expect(changes).toEqual([
      {
        eventType: 'UPDATE',
        id: 'uuid-1',
        agent: { id: 'uuid-1', ownerId: 'u1', orgId: null, name: 'Agent A', repositories: [] },
      },
    ])
  })

  it('releases the slot when subscribe() throws, so a later start retries', async () => {
    // No WebSocket transport / dead socket: subscribe() blows up. Keeping the
    // slot "claimed" here would make the connectivity poller's
    // !isOrgAgentsRealtimeActive() guard skip every retry — the app would stay on
    // "Reconnecting…" for the rest of the session.
    h.channel.subscribe.mockImplementationOnce(() => {
      throw new Error('WebSocket not available')
    })

    await startOrgAgentsRealtime()
    expect(isOrgAgentsRealtimeActive()).toBe(false)

    await startOrgAgentsRealtime()
    expect(h.state.client.channel).toHaveBeenCalledTimes(2)
    expect(isOrgAgentsRealtimeActive()).toBe(true)
  })

  it('tears the channel down when it never reports SUBSCRIBED within the deadline', async () => {
    vi.useFakeTimers()
    try {
      await startOrgAgentsRealtime()
      expect(isOrgAgentsRealtimeActive()).toBe(true)

      // Socket connected but the join never lands: nothing ever calls back.
      await vi.advanceTimersByTimeAsync(15_000)
      expect(isOrgAgentsRealtimeActive()).toBe(false)
      expect(h.state.client.removeChannel).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps a live channel past the deadline', async () => {
    vi.useFakeTimers()
    try {
      await startOrgAgentsRealtime()
      const statusCb = h.channel.subscribe.mock.calls[0][0] as (s: string) => void
      statusCb('SUBSCRIBED')

      await vi.advanceTimersByTimeAsync(15_000)
      expect(isOrgAgentsRealtimeActive()).toBe(true)
      expect(h.state.client.removeChannel).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('subscribes without an org filter, so every org the user belongs to streams', async () => {
    await startOrgAgentsRealtime()

    // No filter can express "any org I belong to"; the table's RLS says exactly
    // that and Realtime enforces it on the socket.
    const binding = h.channel.on.mock.calls[0][1] as Record<string, unknown>
    expect(binding).toEqual({ event: '*', schema: 'public', table: 'agents' })
  })
})

describe('stopOrgAgentsRealtime', () => {
  it('removes the channel, unsubscribes the auth listener, and releases the slot', async () => {
    await startOrgAgentsRealtime()
    await stopOrgAgentsRealtime()

    expect(h.state.client.removeChannel).toHaveBeenCalledWith(h.channel)
    expect(h.authSubscription.unsubscribe).toHaveBeenCalled()
    expect(isOrgAgentsRealtimeActive()).toBe(false)
  })

  it('is safe to call when nothing is subscribed', async () => {
    await expect(stopOrgAgentsRealtime()).resolves.toBeUndefined()
  })
})

describe('mapOrgAgentRow', () => {
  it('carries the kind of session, which the notifications tell a reviewer by', () => {
    const row = { id: 'u', owner_id: null, name: 'A', ticket_id: null, status: 'reviewing', repositories: [] }
    expect(mapOrgAgentRow({ ...row, type: 'reviewer' }).type).toBe('reviewer')
    expect(mapOrgAgentRow({ ...row, type: null }).type).toBeUndefined()
  })

  it('leaves a reviewer without a ticket, whichever column carries it', () => {
    const row = { id: 'u', owner_id: null, name: 'A', ticket_id: 'T-1', status: 'reviewing', repositories: [], metadata: { ticketId: 'T-1' } }
    expect(mapOrgAgentRow({ ...row, type: 'reviewer' }).ticketId).toBeUndefined()
    expect(mapOrgAgentRow({ ...row, type: 'coder' }).ticketId).toBe('T-1')
  })

  it('prefers top-level columns and falls back to metadata for ticket/status', () => {
    expect(
      mapOrgAgentRow({
        id: 'uuid-2',
        owner_id: null,
        name: 'B',
        ticket_id: null,
        status: null,
        repositories: 'not-an-array' as unknown as string[],
        metadata: { ticketId: 'T-9', status: 'committed' },
        updated_at: null,
      }),
    ).toEqual({
      id: 'uuid-2',
      ownerId: null,
      orgId: null,
      name: 'B',
      ticketId: 'T-9',
      status: 'committed',
      repositories: [],
      prReviews: undefined,
      updatedAt: undefined,
    })
  })

  it('carries metadata.title, which the Team page shows instead of the terminal name', () => {
    const agent = mapOrgAgentRow({
      id: 'uuid-3',
      owner_id: 'u1',
      name: 'Claude 3',
      ticket_id: 'T-1',
      status: null,
      repositories: [],
      metadata: { title: 'Archive agents instead of deleting them' },
    })
    expect(agent.title).toBe('Archive agents instead of deleting them')
  })

  it('leaves title undefined when the owner never set one (empty string default)', () => {
    const agent = mapOrgAgentRow({
      id: 'uuid-4',
      owner_id: 'u1',
      name: 'Claude 4',
      ticket_id: null,
      status: null,
      repositories: [],
      metadata: { title: '' },
    })
    expect(agent.title).toBeUndefined()
  })

  // A minimal, valid row helper so each prReviews case only spells out the
  // metadata under test.
  const rowWithMeta = (metadata: OrgAgentRow['metadata']): OrgAgentRow => ({
    id: 'uuid-pr',
    owner_id: 'u1',
    name: 'PR Agent',
    ticket_id: 'T-1',
    status: 'in progress',
    repositories: ['/repo'],
    metadata,
    updated_at: '2026-07-24T00:00:00Z',
  })

  describe('prReviews distilled from metadata.repositoryMetadata', () => {
    it('distills a repo carrying a PR into a full prReviews entry', () => {
      const agent = mapOrgAgentRow(
        rowWithMeta({
          repositoryMetadata: {
            '/home/alice/api': {
              prUrl: 'https://github.com/org/api/pull/7',
              prReviewStatus: 'changes-requested',
              prReviewers: ['bob', 'carol'],
              prMerged: false,
              prClosed: false,
            },
          },
        }),
      )
      expect(agent.prReviews).toEqual([
        {
          repo: '/home/alice/api',
          prUrl: 'https://github.com/org/api/pull/7',
          status: 'changes-requested',
          reviewers: ['bob', 'carol'],
          merged: false,
          closed: false,
        },
      ])
    })

    it('carries merged/closed flags through for a merged PR', () => {
      const agent = mapOrgAgentRow(
        rowWithMeta({
          repositoryMetadata: {
            '/home/alice/web': {
              prUrl: 'https://github.com/org/web/pull/3',
              prReviewStatus: 'approved',
              prMerged: true,
              prClosed: true,
            },
          },
        }),
      )
      expect(agent.prReviews).toEqual([
        {
          repo: '/home/alice/web',
          prUrl: 'https://github.com/org/web/pull/3',
          status: 'approved',
          reviewers: undefined,
          merged: true,
          closed: true,
        },
      ])
    })

    it('includes a repo with a review status but no PR url', () => {
      const agent = mapOrgAgentRow(
        rowWithMeta({ repositoryMetadata: { '/repo': { prReviewStatus: 'pending' } } }),
      )
      expect(agent.prReviews).toEqual([{ repo: '/repo', status: 'pending' }])
    })

    it('keeps only PR-carrying repos and drops those with no PR state', () => {
      const agent = mapOrgAgentRow(
        rowWithMeta({
          repositoryMetadata: {
            '/repo/with-pr': { prUrl: 'https://github.com/org/x/pull/1' },
            '/repo/no-pr': { prReviewCommentCount: 0 },
          },
        }),
      )
      expect(agent.prReviews).toEqual([
        { repo: '/repo/with-pr', prUrl: 'https://github.com/org/x/pull/1' },
      ])
    })

    it('yields undefined prReviews when the row has no metadata at all', () => {
      const agent = mapOrgAgentRow({
        id: 'x',
        owner_id: null,
        name: 'N',
        ticket_id: null,
        status: null,
        repositories: [],
        updated_at: null,
      })
      expect(agent.prReviews).toBeUndefined()
    })

    it('yields undefined prReviews when metadata has no repositoryMetadata', () => {
      const agent = mapOrgAgentRow(rowWithMeta({ ticketId: 'T-1' }))
      expect(agent.prReviews).toBeUndefined()
    })

    it('yields undefined prReviews for an empty repositoryMetadata object', () => {
      const agent = mapOrgAgentRow(rowWithMeta({ repositoryMetadata: {} }))
      expect(agent.prReviews).toBeUndefined()
    })

    it('yields undefined when every repo lacks PR state', () => {
      const agent = mapOrgAgentRow(
        rowWithMeta({ repositoryMetadata: { '/a': {}, '/b': { prReviewCommentCount: 2 } } }),
      )
      expect(agent.prReviews).toBeUndefined()
    })

    it('skips malformed (null / non-object) per-repo metadata entries', () => {
      const agent = mapOrgAgentRow(
        rowWithMeta({
          repositoryMetadata: {
            '/bad-null': null as unknown as RepositoryMetadata,
            '/bad-string': 'nope' as unknown as RepositoryMetadata,
            '/good': { prUrl: 'https://github.com/org/g/pull/9' },
          },
        }),
      )
      expect(agent.prReviews).toEqual([
        { repo: '/good', prUrl: 'https://github.com/org/g/pull/9' },
      ])
    })
  })
})
