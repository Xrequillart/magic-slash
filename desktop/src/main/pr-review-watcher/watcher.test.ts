import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PRStatusError, PRStatusSnapshot, TerminalMetadata } from '../../types'

/**
 * What a read does to the session holding the PR. The rules themselves (which event, which
 * status, which notification) are pure and tested beside their modules: this covers who
 * they apply to.
 */
const h = vi.hoisted(() => ({
  terminals: [] as { id: string; name: string; repositories: string[]; metadata: TerminalMetadata }[],
  snapshot: {} as PRStatusSnapshot | PRStatusError,
  /** Runs while GitHub is being asked. */
  during: () => {},
  history: vi.fn(),
}))

vi.mock('electron', () => ({ BrowserWindow: class {} }))
vi.mock('../config/config', () => ({ readConfig: () => ({}) }))
vi.mock('../config/activity-history', () => ({ addHistoryEntry: h.history }))
vi.mock('../github', async (original) => ({
  ...(await original<typeof import('../github')>()),
  fetchPRStatus: async () => {
    h.during()
    return h.snapshot
  },
}))
vi.mock('../pty/terminal-manager', () => ({
  getAllTerminals: () => h.terminals,
  updateTerminalMetadataFromHook: (id: string, update: Partial<TerminalMetadata>) => {
    const terminal = h.terminals.find((t) => t.id === id)!
    terminal.metadata = {
      ...terminal.metadata,
      ...update,
      repositoryMetadata: { ...terminal.metadata.repositoryMetadata, ...update.repositoryMetadata },
    }
  },
}))

import { PRReviewWatcher } from './watcher'

const PR_URL = 'https://github.com/acme/api/pull/527'

const snapshot = (over: Partial<PRStatusSnapshot> = {}): PRStatusSnapshot => ({
  status: 'pending',
  commentCount: 0,
  reviewers: [],
  updatedAt: 1,
  merged: false,
  closed: false,
  rateLimitRemaining: 5000,
  state: 'open',
  checks: [],
  checksSummary: { total: 0, passed: 0, failed: 0, running: 0, skipped: 0 },
  commentCounts: { inline: 0, conversation: 0, reviewSummaries: 0 },
  commentAuthors: [],
  headSha: 'abc',
  reviewerList: [],
  title: 'Round once',
  unresolvedThreads: [],
  unresolvedThreadCount: 0,
  ...over,
})

const changesRequested = () => snapshot({
  status: 'changes-requested',
  updatedAt: 2,
  reviewers: ['bob'],
  reviewerList: [{ login: 'bob', verdict: 'changes_requested', submittedAt: new Date().toISOString() }],
  latestFeedback: { at: Date.now(), author: 'bob' },
  latestReview: { at: Date.now(), author: 'bob' },
})

const merged = () => snapshot({ status: 'approved', updatedAt: 3, merged: true, state: 'merged' })

function session(type: TerminalMetadata['type'], status: TerminalMetadata['status']) {
  h.terminals = [{
    id: 'a', name: 'Claude 1', repositories: ['/api'],
    metadata: { type, status, repositoryMetadata: { '/api': { prUrl: PR_URL } } },
  }]
}

const metadata = () => h.terminals[0].metadata
const actions = () => h.history.mock.calls.map(([entry]) => entry.action)

describe('a read of the PR', () => {
  const notify = vi.fn()
  let watcher: PRReviewWatcher
  const read = async (next: PRStatusSnapshot | PRStatusError) => {
    h.snapshot = next
    await watcher.tick({ prUrl: PR_URL })
  }

  beforeEach(() => {
    vi.clearAllMocks()
    h.during = () => {}
    watcher = new PRReviewWatcher(() => null, notify)
  })

  it("moves, records and announces the author's own session", async () => {
    session('coder', 'PR created')
    await read(snapshot())
    await read(changesRequested())
    expect(metadata().status).toBe('changes requested')
    expect(notify).toHaveBeenCalledTimes(1)
    await read(merged())
    expect(metadata().status).toBe('PR merged')
  })

  it.each(['reviewing', 'reviewed'] as const)('only refreshes the card of a %s session', async (status) => {
    session('reviewer', status)
    await read(snapshot())
    expect(metadata().repositoryMetadata?.['/api'].prTitle).toBe('Round once')

    await read(changesRequested())
    expect(metadata().repositoryMetadata?.['/api'].prReviewStatus).toBe('changes-requested')
    await read(snapshot({ status: 'approved', updatedAt: 4, latestFeedback: { at: Date.now() + 5, author: 'carol' } }))
    await read(merged())

    expect(metadata().repositoryMetadata?.['/api'].prState).toBe('merged')
    expect(metadata().status).toBe(status)
    expect(actions()).toEqual([])
    expect(notify).not.toHaveBeenCalled()
  })

  it('fills a card that starts again from the URL alone, on a PR already read', async () => {
    session('reviewer', 'reviewing')
    await read(snapshot())
    metadata().repositoryMetadata = { '/api': { prUrl: PR_URL } }
    await read(snapshot())
    expect(metadata().repositoryMetadata?.['/api'].prTitle).toBe('Round once')
  })

  it.each([
    ['an answer', () => snapshot()],
    ['a failure', (): PRStatusError => ({ error: 'network', message: 'offline' })],
  ])('keeps what a review wrote on the entry during the read, on %s', async (_name, next) => {
    session('reviewer', 'reviewing')
    const review = {
      source: 'pr' as const,
      requirements: [],
      result: { state: 'draft' as const, verdict: 'comment' as const, comments: [] },
      receivedAt: 43,
    }
    h.during = () => {
      metadata().repositoryMetadata = { '/api': { prUrl: PR_URL, reviewStartedAt: 42, review } }
    }
    await read(next())
    expect(metadata().repositoryMetadata?.['/api'].reviewStartedAt).toBe(42)
    expect(metadata().repositoryMetadata?.['/api'].review).toEqual(review)
  })

  it('leaves alone an entry that moved to another PR during the read', async () => {
    session('reviewer', 'reviewing')
    const other = { prUrl: 'https://github.com/acme/api/pull/528' }
    h.during = () => {
      metadata().repositoryMetadata = { '/api': other }
    }
    await read(snapshot())
    expect(metadata().repositoryMetadata?.['/api']).toEqual(other)
  })

  describe('a push since the review of a reviewer session (#406)', () => {
    const SHA_A = 'a'.repeat(40)
    const SHA_B = 'b'.repeat(40)
    const SHA_C = 'c'.repeat(40)
    const reviewed = (headSha: string) => {
      session('reviewer', 'reviewed')
      metadata().repositoryMetadata = {
        '/api': {
          prUrl: PR_URL,
          review: {
            source: 'pr',
            requirements: [],
            result: { state: 'posted', verdict: 'comment', headSha, comments: [] },
            receivedAt: 1,
          },
        },
      }
    }
    const entry = () => metadata().repositoryMetadata?.['/api']

    it('records the head, counts the push, keeps the status, and announces it once', async () => {
      reviewed(SHA_A)
      await read(snapshot({ headSha: SHA_A, commitOids: [SHA_A] }))
      expect(entry()?.prHeadSha).toBe(SHA_A)
      expect(entry()).not.toHaveProperty('prPushSinceReview')

      await read(snapshot({ headSha: SHA_C, updatedAt: 2, author: 'paul', commitOids: [SHA_A, SHA_B, SHA_C] }))
      expect(entry()?.prPushSinceReview).toEqual({ from: SHA_A, count: 2 })
      expect(entry()).not.toHaveProperty('commitOids')
      expect(metadata().status).toBe('reviewed')
      expect(notify).toHaveBeenCalledTimes(1)
      expect(notify.mock.calls[0][1]).toContain('paul')

      // A comment on the same head is not a push.
      await read(snapshot({ headSha: SHA_C, updatedAt: 3, author: 'paul', commitOids: [SHA_A, SHA_B, SHA_C], commentCount: 1 }))
      expect(notify).toHaveBeenCalledTimes(1)
    })

    it('gives no count after a force-push', async () => {
      reviewed(SHA_A)
      await read(snapshot({ headSha: SHA_A, commitOids: [SHA_A] }))
      await read(snapshot({ headSha: SHA_C, updatedAt: 2, commitOids: [SHA_B, SHA_C] }))
      expect(entry()?.prPushSinceReview).toEqual({ from: SHA_A })
      expect(notify).toHaveBeenCalledTimes(1)
    })

    it('announces nothing on the first read, nor while a review is under way', async () => {
      reviewed(SHA_A)
      await read(snapshot({ headSha: SHA_C, commitOids: [SHA_A, SHA_C] }))
      expect(entry()?.prPushSinceReview).toEqual({ from: SHA_A, count: 1 })
      expect(notify).not.toHaveBeenCalled()

      metadata().status = 'reviewing'
      await read(snapshot({ headSha: SHA_B, updatedAt: 2, commitOids: [SHA_A, SHA_C, SHA_B] }))
      expect(notify).not.toHaveBeenCalled()
    })
  })
})
