import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Hoisted above the import of the module under test: `getGitHubToken()` spawns
// `gh auth token` through execFileSync, which must never run in the suite.
vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}))

import { execFileSync } from 'child_process'
import { clearGitHubTokenCache } from './github'
import {
  fetchPRStatusGraphQL,
  PR_COMMENTS_QUERY,
  PR_STATUS_QUERY,
  PUSHED_COMMITS_READ_CAP,
  REPLIES_READ_CAP,
  THREADS_READ_CAP,
  type GQLPullRequest,
} from './github-graphql'
import { discussionKey, isPRStatusError } from '../types'
import type { PRStatusError, PRStatusSnapshot } from '../types'

const mockExec = execFileSync as unknown as ReturnType<typeof vi.fn>
const mockFetch = vi.fn()

/** A minimal Response stand-in: only what the module actually reads. */
function graphQLResponse(
  body: unknown,
  { status = 200, headers = {} as Record<string, string> } = {},
): unknown {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name] ?? null },
    json: async () => body,
  }
}

/** A realistic PR: one passing check, one failing, one running, one skipped, plus bots. */
function basePR(): GQLPullRequest {
  return {
    state: 'OPEN',
    isDraft: false,
    mergeable: 'MERGEABLE',
    updatedAt: '2025-01-01T10:00:00Z',
    author: { login: 'xavier' },
    headRefOid: 'abc123def456',
    commits: {
      nodes: [
        {
          commit: {
            statusCheckRollup: {
              state: 'FAILURE',
              contexts: {
                nodes: [
                  { name: 'build', status: 'COMPLETED', conclusion: 'SUCCESS', detailsUrl: 'https://ci/build' },
                  { name: 'lint', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'https://ci/lint' },
                  { name: 'e2e', status: 'IN_PROGRESS', conclusion: null, detailsUrl: 'https://ci/e2e' },
                  { name: 'optional', status: 'COMPLETED', conclusion: 'SKIPPED', detailsUrl: null },
                  { context: 'vercel/preview', state: 'SUCCESS', targetUrl: 'https://vercel/preview' },
                ],
              },
            },
          },
        },
      ],
    },
    reviews: {
      nodes: [
        { author: { login: 'alice' }, state: 'APPROVED', submittedAt: '2025-01-01T09:00:00Z', body: 'LGTM' },
        { author: { login: 'greptile' }, state: 'COMMENTED', submittedAt: '2025-01-01T09:30:00Z', body: '' },
      ],
    },
    reviewThreads: {
      nodes: [
        { comments: { totalCount: 3, nodes: [{ author: { login: 'greptile' } }] } },
        { comments: { totalCount: 2, nodes: [{ author: { login: 'alice' } }] } },
      ],
    },
    comments: {
      totalCount: 4,
      nodes: [{ author: { login: 'claude-bot' } }, { author: { login: 'alice' } }],
    },
  }
}

function payload(overrides: Partial<GQLPullRequest> = {}, rateLimit: { remaining: number } = { remaining: 4987 }) {
  return { data: { rateLimit, repository: { pullRequest: { ...basePR(), ...overrides } } } }
}

function snapshotOf(result: PRStatusSnapshot | PRStatusError): PRStatusSnapshot {
  if (isPRStatusError(result)) throw new Error(`expected a snapshot, got ${JSON.stringify(result)}`)
  return result
}

describe('fetchPRStatusGraphQL', () => {
  beforeEach(() => {
    mockExec.mockReset()
    mockExec.mockReturnValue('gho_testtoken\n')
    clearGitHubTokenCache()
    mockFetch.mockReset()
    vi.stubGlobal('fetch', mockFetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearGitHubTokenCache()
  })

  it('queries the newest reviews and comments, never the oldest', () => {
    // `first:` returns the OLDEST entries and the bots post late — that is the very
    // defect this query exists to close, so the paging direction is asserted.
    expect(PR_STATUS_QUERY).toContain('comments(last:20)')
    expect(PR_STATUS_QUERY).toContain('reviewThreads(last:50)')
    expect(PR_STATUS_QUERY).not.toContain('reviews(first:')
    // Note: `comments(first:1)` inside reviewThreads is deliberate and unrelated —
    // it reads each thread's ORIGINATING comment to attribute the thread.
  })

  it('takes a full page of reviews, because they decide the verdict', () => {
    // Reviews are not counted, they are REDUCED to a status: `aggregatePRStatus`
    // keeps the latest review per reviewer, so a reviewer falling outside the
    // window makes an approved PR read back as pending. Counts can be truncated
    // safely; verdicts cannot.
    expect(PR_STATUS_QUERY).toContain('reviews(last:100)')
    expect(PR_STATUS_QUERY).toContain('pageInfo { hasPreviousPage startCursor }')
  })

  describe('review pagination', () => {
    type ReviewNode = NonNullable<NonNullable<GQLPullRequest['reviews']>['nodes']>[number]

    /** A first page that declares older reviews behind it. */
    function truncated(nodes: ReviewNode[], cursor = 'CUR1') {
      return payload({ reviews: { pageInfo: { hasPreviousPage: true, startCursor: cursor }, nodes } })
    }

    /** An older page, as returned by REVIEWS_PAGE_QUERY (reviews only). */
    function olderPage(nodes: ReviewNode[], hasPreviousPage = false) {
      return {
        data: {
          rateLimit: { remaining: 4980 },
          repository: {
            pullRequest: { reviews: { pageInfo: { hasPreviousPage, startCursor: null }, nodes } },
          },
        },
      }
    }

    it('does not paginate when the first page is the whole history', async () => {
      // The common case must stay at exactly one request — that is an acceptance
      // criterion, and pagination must not quietly cost every PR a second call.
      mockFetch.mockResolvedValue(graphQLResponse(payload()))
      await fetchPRStatusGraphQL('o', 'r', 1)
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it('walks older pages and recovers a verdict that fell out of the window', async () => {
      // alice approved long ago; 100+ later reviews pushed her out of the first page.
      // Without pagination the PR reads back as `commented` instead of `approved`.
      mockFetch
        .mockResolvedValueOnce(graphQLResponse(truncated([
          { author: { login: 'greptile' }, state: 'COMMENTED', submittedAt: '2025-01-02T09:00:00Z', body: 'x' },
        ])))
        .mockResolvedValueOnce(graphQLResponse(olderPage([
          { author: { login: 'alice' }, state: 'APPROVED', submittedAt: '2025-01-01T08:00:00Z', body: 'LGTM' },
        ])))

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('o', 'r', 1))
      expect(mockFetch).toHaveBeenCalledTimes(2)
      expect(snapshot.status).toBe('approved')
      expect(snapshot.reviewers).toContain('alice')
    })

    it('passes the start cursor as `before` when walking back', async () => {
      mockFetch
        .mockResolvedValueOnce(graphQLResponse(truncated([], 'CURSOR_X')))
        .mockResolvedValueOnce(graphQLResponse(olderPage([])))

      await fetchPRStatusGraphQL('o', 'r', 1)
      const secondBody = JSON.parse(mockFetch.mock.calls[1][1].body)
      expect(secondBody.variables.before).toBe('CURSOR_X')
      expect(secondBody.query).toContain('before:$before')
    })

    it('keeps the snapshot when an older page fails, rather than blanking the card', async () => {
      // An incomplete history is still usable; an error here would empty a card
      // over an edge case the user cannot act on.
      mockFetch
        .mockResolvedValueOnce(graphQLResponse(truncated([
          { author: { login: 'alice' }, state: 'APPROVED', submittedAt: '2025-01-02T09:00:00Z', body: 'ok' },
        ])))
        .mockRejectedValue(new Error('socket hang up'))

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('o', 'r', 1))
      expect(snapshot.status).toBe('approved')
    })

    it('retries a transient page failure once before giving up', async () => {
      // Abandoning a page can drop a reviewer's latest verdict, so a blip on one
      // request must not be the end of the walk.
      mockFetch
        .mockResolvedValueOnce(graphQLResponse(truncated([
          { author: { login: 'greptile' }, state: 'COMMENTED', submittedAt: '2025-01-02T09:00:00Z', body: 'x' },
        ])))
        .mockRejectedValueOnce(new Error('socket hang up'))
        .mockResolvedValueOnce(graphQLResponse(olderPage([
          { author: { login: 'alice' }, state: 'APPROVED', submittedAt: '2025-01-01T08:00:00Z', body: 'LGTM' },
        ])))

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('o', 'r', 1))
      // 1 first page + 1 failed page + 1 successful retry.
      expect(mockFetch).toHaveBeenCalledTimes(3)
      expect(snapshot.status).toBe('approved')
    })

    it('does not retry a rate-limited page', async () => {
      // Rate limiting is a state, not a blip: an immediate second call fails the
      // same way and spends budget GitHub just said we do not have.
      mockFetch
        .mockResolvedValueOnce(graphQLResponse(truncated([])))
        .mockResolvedValue(graphQLResponse({ errors: [{ type: 'RATE_LIMITED', message: 'quota' }] }))

      await fetchPRStatusGraphQL('o', 'r', 1)
      // 1 first page + 1 rate-limited page, and no retry after it.
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it('stops after the page ceiling instead of looping forever', async () => {
      // Every page keeps claiming another one behind it, cursor included: without a
      // ceiling this walks until the rate limit stops it.
      mockFetch.mockResolvedValue(graphQLResponse(truncated([], 'C')))

      await fetchPRStatusGraphQL('o', 'r', 1)
      // 1 initial + at most MAX_REVIEW_PAGES (10) follow-ups.
      expect(mockFetch.mock.calls.length).toBe(11)
    })
  })

  it('maps a full response into a snapshot', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload()))

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.state).toBe('open')
    expect(snapshot.merged).toBe(false)
    expect(snapshot.closed).toBe(false)
    expect(snapshot.status).toBe('approved')
    expect(snapshot.reviewers).toEqual(expect.arrayContaining(['alice', 'greptile']))
    expect(snapshot.headSha).toBe('abc123def456')
    expect(snapshot.rollupState).toBe('FAILURE')
    expect(snapshot.mergeable).toBe(true)
    expect(snapshot.updatedAt).toBe(new Date('2025-01-01T10:00:00Z').getTime())

    expect(snapshot.checks).toEqual([
      { name: 'build', state: 'passed', url: 'https://ci/build' },
      { name: 'lint', state: 'failed', url: 'https://ci/lint' },
      { name: 'e2e', state: 'running', url: 'https://ci/e2e' },
      { name: 'optional', state: 'skipped' },
      { name: 'vercel/preview', state: 'passed', url: 'https://vercel/preview' },
    ])
    expect(snapshot.checksSummary).toEqual({ total: 5, passed: 2, failed: 1, running: 1, skipped: 1 })

    // inline = sum of the review threads' own totals (3 + 2), conversation =
    // comments.totalCount (4), reviewSummaries = reviews with a non-empty body (1).
    expect(snapshot.commentCounts).toEqual({ inline: 5, conversation: 4, reviewSummaries: 1 })
    // Backward-compatible total, the one fed to prReviewCommentCount.
    expect(snapshot.commentCount).toBe(10)

    expect(snapshot.commentAuthors).toEqual(['alice', 'greptile', 'claude-bot'])

    expect(mockFetch).toHaveBeenCalledTimes(1)
    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('https://api.github.com/graphql')
    expect(init.method).toBe('POST')
    // The thread's newest comment is what dates a reply, next to its first one.
    expect(JSON.parse(init.body).query).toContain('latestComment: comments(last:1)')
    expect(JSON.parse(init.body).variables).toEqual({ owner: 'acme', repo: 'web', number: 42 })
  })

  it('reads the budget from rateLimit, not from a REST header', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload()))

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.rateLimitRemaining).toBe(4987)
  })

  it('caps commentAuthors at 8 deduped logins', async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ author: { login: `bot-${i}` } }))
    mockFetch.mockResolvedValue(graphQLResponse(payload({ comments: { totalCount: 15, nodes: many } })))

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.commentAuthors).toHaveLength(8)
    expect(new Set(snapshot.commentAuthors).size).toBe(8)
  })

  it('does not let a DISMISSED review arriving last undo an earlier APPROVED', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse(
        payload({
          reviews: {
            nodes: [
              { author: { login: 'alice' }, state: 'APPROVED', submittedAt: '2025-01-01T09:00:00Z', body: 'LGTM' },
              { author: { login: 'bob' }, state: 'DISMISSED', submittedAt: '2025-01-01T09:45:00Z', body: '' },
            ],
          },
        }),
      ),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.status).toBe('approved')
    expect(snapshot.reviewers).not.toContain('bob')
  })

  it('excludes reviews written by the PR author', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse(
        payload({
          reviews: {
            nodes: [
              { author: { login: 'xavier' }, state: 'APPROVED', submittedAt: '2025-01-01T09:00:00Z', body: 'shipping' },
            ],
          },
          reviewThreads: { nodes: [] },
          comments: { totalCount: 0, nodes: [] },
        }),
      ),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.status).toBe('pending')
    expect(snapshot.reviewers).toEqual([])
  })

  it('dates the newest feedback by someone other than the author, across reviews, threads and comments', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse(
        payload({
          reviews: {
            nodes: [
              { author: { login: 'alice' }, state: 'COMMENTED', submittedAt: '2025-01-01T09:00:00Z', body: '' },
              // A PENDING review has no timestamp yet.
              { author: { login: 'bob' }, state: 'PENDING', submittedAt: null, body: '' },
            ],
          },
          reviewThreads: {
            nodes: [
              {
                comments: { totalCount: 2, nodes: [{ author: { login: 'alice' } }] },
                latestComment: { nodes: [{ author: { login: 'bob' }, createdAt: '2025-01-01T11:00:00Z' }] },
              },
            ],
          },
          comments: {
            totalCount: 2,
            nodes: [
              { author: { login: 'alice' }, createdAt: '2025-01-01T10:00:00Z' },
              // The author's own reply is newer, and is not news to them.
              { author: { login: 'xavier' }, createdAt: '2025-01-01T12:00:00Z' },
            ],
          },
        }),
      ),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.latestFeedback).toEqual({ at: Date.parse('2025-01-01T11:00:00Z'), author: 'bob' })
  })

  it('reports no feedback when only the author has spoken', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse(
        payload({
          reviews: { nodes: [] },
          reviewThreads: { nodes: [] },
          comments: { totalCount: 1, nodes: [{ author: { login: 'xavier' }, createdAt: '2025-01-01T12:00:00Z' }] },
        }),
      ),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.latestFeedback).toBeUndefined()
  })

  it('names who has the last word on an unresolved thread, the author excluded', async () => {
    const thread = (isResolved: boolean, login: string) => ({
      isResolved,
      path: 'src/a.ts',
      comments: { totalCount: 1, nodes: [{ author: { login: 'alice' } }] },
      latestComment: { nodes: [{ author: { login }, createdAt: '2025-01-01T11:00:00Z' }] },
    })
    const readThreads = async (nodes: ReturnType<typeof thread>[]) => {
      mockFetch.mockResolvedValue(graphQLResponse(payload({ reviewThreads: { nodes } })))
      return snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).unansweredBy
    }
    expect(await readThreads([thread(false, 'alice'), thread(false, 'alice'), thread(true, 'bob')])).toEqual(['alice'])
    expect(await readThreads([thread(false, 'xavier')])).toBeUndefined()
    // A bot's last word waits for nobody, whichever way GitHub names it.
    expect(await readThreads([thread(false, 'greptile-apps[bot]')])).toBeUndefined()
  })

  it('lists the threads the PR author answered after the first comment, by their discussion key (#406)', async () => {
    const link = (id: number) => `https://github.com/acme/web/pull/42#discussion_r${id}`
    const thread = (id: number, total: number, replies: string[], url: string | null = link(id)) => ({
      isResolved: false,
      path: 'src/a.ts',
      comments: { totalCount: total, nodes: [{ author: { login: 'alice' }, url }] },
      replies: { nodes: replies.map(login => ({ author: { login } })) },
    })
    mockFetch.mockResolvedValue(graphQLResponse(payload({
      reviewThreads: {
        nodes: [
          thread(1, 2, ['alice', 'Xavier']),
          // An earlier reply, not the last word, still counts.
          thread(2, 3, ['alice', 'xavier', 'alice']),
          thread(3, 2, ['alice', 'bob']),
          // A long thread: the first comment is not among the replies read.
          thread(4, 9, ['xavier', 'alice', 'alice', 'alice', 'alice']),
          thread(5, 2, ['alice', 'xavier'], null),
        ],
      },
    })))
    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))
    expect(snapshot.repliedThreadUrls).toEqual(['discussion_r1', 'discussion_r2', 'discussion_r4'])
    expect(snapshot.unreadReplyThreadUrls).toEqual([])
  })

  it('leaves the answer unknown on a long thread whose replies read are not the author\'s (#406)', async () => {
    const link = (id: number) => `https://github.com/acme/web/pull/42#discussion_r${id}`
    const thread = (id: number, total: number, replies: string[]) => ({
      isResolved: false,
      path: 'src/a.ts',
      comments: { totalCount: total, nodes: [{ author: { login: 'alice' }, url: link(id) }] },
      replies: { nodes: replies.map(login => ({ author: { login } })) },
    })
    mockFetch.mockResolvedValue(graphQLResponse(payload({
      reviewThreads: {
        nodes: [
          // 11 comments, the 5 newest read: the author's answer may sit among the older ones.
          thread(1, 11, ['alice', 'bob', 'alice', 'bob', 'alice']),
          // Every reply read: a plain "no reply".
          thread(2, 6, ['alice', 'bob', 'alice', 'bob', 'alice']),
        ],
      },
    })))
    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))
    expect(snapshot.repliedThreadUrls).toEqual([])
    expect(snapshot.unreadReplyThreadUrls).toEqual(['discussion_r1'])
  })

  it('never counts the first comment as a reply, even by the author (#406)', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload({
      reviewThreads: {
        nodes: [{
          comments: { totalCount: 1, nodes: [{ author: { login: 'xavier' }, url: 'https://github.com/acme/web/pull/42#discussion_r9' }] },
          replies: { nodes: [{ author: { login: 'xavier' } }] },
        }],
      },
    })))
    expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).repliedThreadUrls).toEqual([])
  })

  it('lists the newest commits\' oids, oldest first (#406)', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload({
      pushed: { nodes: [{ commit: { oid: 'a1' } }, null, { commit: { oid: '' } }, { commit: { oid: 'b2' } }] },
    })))
    expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).commitOids).toEqual(['a1', 'b2'])
    expect(PR_STATUS_QUERY).toContain(`pushed: commits(last:${PUSHED_COMMITS_READ_CAP}){ nodes { commit { oid } } }`)
    expect(PR_STATUS_QUERY).toContain('comments(first:1){ totalCount nodes { author{login} url } }')
    expect(PR_STATUS_QUERY).toContain(`replies: comments(last:${REPLIES_READ_CAP}){ nodes { author{login} } }`)
  })

  it('dates the latest human review apart from bots and conversation comments', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse(
        payload({
          reviews: {
            nodes: [
              { author: { __typename: 'User', login: 'alice' }, state: 'COMMENTED', submittedAt: '2025-01-01T09:00:00Z', body: '' },
              { author: { __typename: 'Bot', login: 'copilot' }, state: 'COMMENTED', submittedAt: '2025-01-01T13:00:00Z', body: '' },
            ],
          },
          reviewThreads: {
            nodes: [
              {
                comments: { totalCount: 1, nodes: [{ author: { login: 'bob' } }] },
                latestComment: { nodes: [{ author: { __typename: 'User', login: 'bob' }, createdAt: '2025-01-01T10:00:00Z' }] },
              },
              {
                comments: { totalCount: 1, nodes: [{ author: { login: 'sonar[bot]' } }] },
                latestComment: { nodes: [{ author: { login: 'sonar[bot]' }, createdAt: '2025-01-01T14:00:00Z' }] },
              },
            ],
          },
          comments: {
            totalCount: 1,
            // A deploy bot's conversation comment, and the newest of all.
            nodes: [{ author: { login: 'vercel' }, createdAt: '2025-01-01T15:00:00Z' }],
          },
        }),
      ),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.latestReview).toEqual({ at: Date.parse('2025-01-01T10:00:00Z'), author: 'bob' })
    // The notification stamp still sees everyone.
    expect(snapshot.latestFeedback).toEqual({ at: Date.parse('2025-01-01T15:00:00Z'), author: 'vercel' })
  })

  it('keeps only the newest run of a job per workflow, whatever event triggered it', async () => {
    const mep = (databaseId: number, event: string, conclusion: string) => ({
      databaseId,
      name: 'check-mep-config-reviewer',
      status: 'COMPLETED',
      conclusion,
      detailsUrl: `https://ci/mep/${databaseId}`,
      checkSuite: { workflowRun: { event, workflow: { name: 'Protect MEP config' } } },
    })
    mockFetch.mockResolvedValue(
      graphQLResponse(
        payload({
          commits: {
            nodes: [
              {
                commit: {
                  statusCheckRollup: {
                    state: 'SUCCESS',
                    contexts: {
                      nodes: [
                        mep(1, 'pull_request', 'SUCCESS'),
                        mep(2, 'pull_request_review', 'FAILURE'),
                        mep(4, 'pull_request_review', 'SUCCESS'),
                        mep(3, 'pull_request_review', 'FAILURE'),
                        { databaseId: 5, name: 'Greptile Review', status: 'COMPLETED', conclusion: 'SUCCESS', checkSuite: { workflowRun: null } },
                      ],
                    },
                  },
                },
              },
            ],
          },
        }),
      ),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.checks).toEqual([
      { name: 'check-mep-config-reviewer', state: 'passed', url: 'https://ci/mep/4' },
      { name: 'Greptile Review', state: 'passed' },
    ])
    expect(snapshot.checksSummary).toEqual({ total: 2, passed: 2, failed: 0, running: 0, skipped: 0 })
  })

  it('folds a run not yet linked to its workflow into the row of its job', async () => {
    const run = (databaseId: number, name: string, workflow: string | null, status: string, conclusion: string | null) => ({
      databaseId,
      name,
      status,
      conclusion,
      checkSuite: { workflowRun: workflow ? { event: 'pull_request', workflow: { name: workflow } } : null },
    })
    mockFetch.mockResolvedValue(
      graphQLResponse(
        payload({
          commits: {
            nodes: [
              {
                commit: {
                  statusCheckRollup: {
                    state: 'PENDING',
                    contexts: {
                      nodes: [
                        run(1, 'check-mep-config-reviewer', 'Protect MEP config', 'COMPLETED', 'SUCCESS'),
                        run(2, 'check-mep-config-reviewer', null, 'QUEUED', null),
                        // Two workflows have a `build` job: an unlinked one keeps its own row.
                        run(3, 'build', 'Web', 'COMPLETED', 'SUCCESS'),
                        run(4, 'build', 'Lambda', 'COMPLETED', 'SUCCESS'),
                        run(5, 'build', null, 'QUEUED', null),
                      ],
                    },
                  },
                },
              },
            ],
          },
        }),
      ),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.checks.map((check) => [check.name, check.state])).toEqual([
      ['check-mep-config-reviewer', 'running'],
      ['build', 'passed'],
      ['build', 'passed'],
      ['build', 'running'],
    ])
  })

  it('tolerates a head commit with no checks at all', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse(payload({ commits: { nodes: [{ commit: { statusCheckRollup: null } }] } })),
    )

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.checks).toEqual([])
    expect(snapshot.checksSummary).toEqual({ total: 0, passed: 0, failed: 0, running: 0, skipped: 0 })
    expect(snapshot.rollupState).toBeUndefined()
  })

  it('tolerates an empty commits connection', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload({ commits: { nodes: [] } })))

    expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).checks).toEqual([])
  })

  it('leaves mergeable undefined while GitHub answers UNKNOWN', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload({ mergeable: 'UNKNOWN' })))

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.mergeable).toBeUndefined()
    expect('mergeable' in snapshot).toBe(false)
  })

  it('reports CONFLICTING as a real conflict', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload({ mergeable: 'CONFLICTING' })))

    expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).mergeable).toBe(false)
  })

  it('maps a draft PR', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload({ isDraft: true })))

    expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).state).toBe('draft')
  })

  it('maps a merged PR, keeping the REST-era merged+closed pair', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload({ state: 'MERGED' })))

    const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

    expect(snapshot.state).toBe('merged')
    expect(snapshot.merged).toBe(true)
    expect(snapshot.closed).toBe(true)
  })

  it('maps HTTP 200 + errors[NOT_FOUND] to not-found', async () => {
    // The critical case: a token without the `repo` scope gets a 200, a null
    // repository and no exception at all. Mapping HTTP codes alone leaves a mute card.
    mockFetch.mockResolvedValue(
      graphQLResponse({
        data: { rateLimit: { remaining: 4999 }, repository: null },
        errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a Repository with the name acme/web.' }],
      }),
    )

    const result = await fetchPRStatusGraphQL('acme', 'web', 42)

    expect(isPRStatusError(result)).toBe(true)
    expect(result).toMatchObject({ error: 'not-found' })
  })

  it('maps HTTP 200 + errors[FORBIDDEN] to forbidden', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse({ data: null, errors: [{ type: 'FORBIDDEN', message: 'Resource not accessible' }] }),
    )

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({ error: 'forbidden' })
  })

  it('maps HTTP 200 + errors[RATE_LIMITED] to rate-limited, with the reset as retryAtMs', async () => {
    const resetEpochSeconds = 1893456000
    mockFetch.mockResolvedValue(
      graphQLResponse(
        { data: null, errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] },
        { headers: { 'X-RateLimit-Reset': String(resetEpochSeconds) } },
      ),
    )

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({
      error: 'rate-limited',
      retryAtMs: resetEpochSeconds * 1000,
    })
  })

  it('prefers Retry-After, expressed as an absolute deadline', async () => {
    const now = 1_700_000_000_000
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(now)
    mockFetch.mockResolvedValue(
      graphQLResponse(
        { data: null, errors: [{ type: 'RATE_LIMITED', message: 'slow down' }] },
        { headers: { 'Retry-After': '60' } },
      ),
    )

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({
      error: 'rate-limited',
      retryAtMs: now + 60_000,
    })

    nowSpy.mockRestore()
  })

  it('omits retryAtMs when GitHub sends no hint', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse({ data: null, errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] }),
    )

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toEqual({
      error: 'rate-limited',
      message: 'API rate limit exceeded',
    })
  })

  it('keeps the snapshot when errors[] only names an unmapped field', async () => {
    mockFetch.mockResolvedValue(
      graphQLResponse({
        ...payload(),
        errors: [{ type: 'SOMETHING_ELSE', message: 'partial failure on an unrelated field' }],
      }),
    )

    expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).state).toBe('open')
  })

  it('maps HTTP 401 to no-token', async () => {
    mockFetch.mockResolvedValue(graphQLResponse({ message: 'Bad credentials' }, { status: 401 }))

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({ error: 'no-token' })
  })

  it('maps a 5xx to network', async () => {
    mockFetch.mockResolvedValue(graphQLResponse({ message: 'Server Error' }, { status: 502 }))

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({ error: 'network' })
  })

  it('maps a rejected fetch to network', async () => {
    mockFetch.mockRejectedValue(new Error('getaddrinfo ENOTFOUND api.github.com'))

    const result = await fetchPRStatusGraphQL('acme', 'web', 42)

    expect(result).toMatchObject({ error: 'network' })
    expect((result as PRStatusError).message).toContain('ENOTFOUND')
  })

  it('maps a 200 with neither pull request nor errors to not-found', async () => {
    mockFetch.mockResolvedValue(graphQLResponse({ data: { repository: null } }))

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({ error: 'not-found' })
  })

  it('returns no-token without emitting any request when gh has no token', async () => {
    mockExec.mockReturnValue('')
    clearGitHubTokenCache()

    expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({ error: 'no-token' })
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('memoises the token instead of spawning `gh` on every request', async () => {
    mockFetch.mockResolvedValue(graphQLResponse(payload()))

    await fetchPRStatusGraphQL('acme', 'web', 42)
    await fetchPRStatusGraphQL('acme', 'web', 43)
    await fetchPRStatusGraphQL('acme', 'web', 44)

    expect(mockExec).toHaveBeenCalledTimes(1)
  })

  it('re-reads the token once a 401 has invalidated the memo', async () => {
    mockFetch.mockResolvedValue(graphQLResponse({ message: 'Bad credentials' }, { status: 401 }))
    await fetchPRStatusGraphQL('acme', 'web', 42)

    mockFetch.mockResolvedValue(graphQLResponse(payload()))
    await fetchPRStatusGraphQL('acme', 'web', 42)

    expect(mockExec).toHaveBeenCalledTimes(2)
  })

  describe('what the card draws beyond the verdict', () => {
    it('asks for it in the same single query', () => {
      expect(PR_STATUS_QUERY).toContain('title state isDraft')
      expect(PR_STATUS_QUERY).toContain('additions deletions changedFiles')
      expect(PR_STATUS_QUERY).toContain('startedAt completedAt')
      expect(PR_STATUS_QUERY).toContain('checkSuite { createdAt')
      expect(PR_STATUS_QUERY).toContain('context state targetUrl createdAt')
      expect(PR_STATUS_QUERY).toContain('deployments(last:5)')
      expect(PR_STATUS_QUERY).toContain('latestStatus { state environmentUrl }')
      expect(PR_STATUS_QUERY).toContain('reviewRequests(first:20)')
      expect(PR_STATUS_QUERY).toContain('... on Bot { login avatarUrl }')
      // A team's members or avatar would need more scope than the request itself.
      expect(PR_STATUS_QUERY).toContain('... on Team { slug name }')
      expect(PR_STATUS_QUERY).toContain('author{__typename login avatarUrl}')
      expect(PR_STATUS_QUERY).toContain('isResolved path line originalLine')
    })

    it('times each check, and flags the queued ones', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse(
          payload({
            commits: {
              nodes: [{
                commit: {
                  statusCheckRollup: {
                    state: 'PENDING',
                    contexts: {
                      nodes: [
                        {
                          name: 'lint', status: 'COMPLETED', conclusion: 'FAILURE',
                          startedAt: '2025-01-01T10:00:00Z', completedAt: '2025-01-01T10:00:48Z',
                          checkSuite: { createdAt: '2025-01-01T09:59:00Z' },
                        },
                        {
                          name: 'test (macos)', status: 'QUEUED', conclusion: null, startedAt: null,
                          checkSuite: { createdAt: '2025-01-01T09:59:00Z' },
                        },
                        {
                          name: 'typecheck', status: 'IN_PROGRESS', conclusion: null,
                          startedAt: '2025-01-01T10:01:00Z', completedAt: null,
                        },
                        { context: 'ci/legacy', state: 'PENDING', createdAt: '2025-01-01T10:02:00Z' },
                        { context: 'ci/done', state: 'SUCCESS', createdAt: '2025-01-01T10:03:00Z' },
                      ],
                    },
                  },
                },
              }],
            },
          }),
        ),
      )

      const { checks, checksSummary } = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

      expect(checks).toEqual([
        { name: 'lint', state: 'failed', startedAt: '2025-01-01T10:00:00Z', completedAt: '2025-01-01T10:00:48Z' },
        // Queued is still `running` to every bucket; the flag and the queue time are extra.
        { name: 'test (macos)', state: 'running', queued: true, startedAt: '2025-01-01T09:59:00Z' },
        { name: 'typecheck', state: 'running', startedAt: '2025-01-01T10:01:00Z' },
        { name: 'ci/legacy', state: 'running', startedAt: '2025-01-01T10:02:00Z' },
        // A finished commit status is dated by its finish only: no duration at all.
        { name: 'ci/done', state: 'passed' },
      ])
      expect(checksSummary).toEqual({ total: 5, passed: 1, failed: 1, running: 3, skipped: 0 })
    })

    it('maps the diff size', async () => {
      mockFetch.mockResolvedValue(graphQLResponse(payload({ additions: 214, deletions: 51, changedFiles: 9 })))

      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).diff).toEqual({
        additions: 214,
        deletions: 51,
        changedFiles: 9,
      })
    })

    it('maps the title, trimmed', async () => {
      mockFetch.mockResolvedValue(graphQLResponse(payload({ title: '  feat(desktop): the PR card  ' })))

      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).title).toBe('feat(desktop): the PR card')
    })

    it('asks who the viewer is, and reads the newest THREADS_READ_CAP threads', () => {
      expect(PR_STATUS_QUERY).toContain('viewer { login }')
      expect(PR_STATUS_QUERY).toContain(`reviewThreads(last:${THREADS_READ_CAP})`)
      expect(THREADS_READ_CAP).toBe(50)
    })

    it('maps the author, and says the viewer opened it when the logins match', async () => {
      mockFetch.mockResolvedValue(graphQLResponse({ ...payload(), data: { ...payload().data, viewer: { login: 'Xavier' } } }))
      const mine = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))
      expect(mine.author).toBe('xavier')
      // Logins are case-insensitive on GitHub.
      expect(mine.authoredByViewer).toBe(true)
    })

    it('says someone else opened it when the viewer is another login', async () => {
      mockFetch.mockResolvedValue(graphQLResponse({ ...payload(), data: { ...payload().data, viewer: { login: 'alice' } } }))
      const theirs = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))
      expect(theirs.author).toBe('xavier')
      expect(theirs.authoredByViewer).toBe(false)
    })

    it('claims nothing about the viewer when either login is unknown', async () => {
      mockFetch.mockResolvedValue(graphQLResponse(payload()))
      const noViewer = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))
      expect(noViewer.author).toBe('xavier')
      expect(noViewer.authoredByViewer).toBeUndefined()

      mockFetch.mockResolvedValue(
        graphQLResponse({ ...payload({ author: null }), data: { ...payload({ author: null }).data, viewer: { login: 'xavier' } } }),
      )
      const noAuthor = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))
      expect(noAuthor.author).toBeUndefined()
      expect(noAuthor.authoredByViewer).toBeUndefined()
    })

    it('leaves the title absent when GitHub gave none or an empty one', async () => {
      mockFetch.mockResolvedValue(graphQLResponse(payload({ title: null })))
      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).title).toBeUndefined()

      mockFetch.mockResolvedValue(graphQLResponse(payload({ title: '   ' })))
      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).title).toBeUndefined()
    })

    it('leaves the diff absent when GitHub did not give it', async () => {
      mockFetch.mockResolvedValue(graphQLResponse(payload()))

      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).diff).toBeUndefined()
    })

    it('lists each reviewer with their avatar and verdict, pending requests included', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse(
          payload({
            reviews: {
              nodes: [
                { author: { login: 'alice', avatarUrl: 'https://a/alice' }, state: 'APPROVED', submittedAt: '2025-01-01T09:00:00Z', body: '' },
                { author: { login: 'bob', avatarUrl: 'https://a/bob' }, state: 'CHANGES_REQUESTED', submittedAt: '2025-01-01T09:10:00Z', body: 'no' },
                { author: { login: 'carol', avatarUrl: 'https://a/carol' }, state: 'COMMENTED', submittedAt: '2025-01-01T09:20:00Z', body: 'hm' },
                // The author's own review is not a verdict.
                { author: { login: 'xavier', avatarUrl: 'https://a/xavier' }, state: 'COMMENTED', submittedAt: '2025-01-01T09:30:00Z', body: 'reply' },
              ],
            },
            reviewRequests: {
              nodes: [
                // Re-requested after commenting: the request is newer than the comment.
                { requestedReviewer: { __typename: 'User', login: 'carol', avatarUrl: 'https://a/carol' } },
                { requestedReviewer: { __typename: 'User', login: 'dave', avatarUrl: 'https://a/dave' } },
                { requestedReviewer: { __typename: 'Team', slug: 'frontend', name: 'Frontend' } },
                { requestedReviewer: null },
              ],
            },
          }),
        ),
      )

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

      expect(snapshot.reviewerList).toEqual([
        { login: 'alice', avatarUrl: 'https://a/alice', verdict: 'approved', submittedAt: '2025-01-01T09:00:00Z' },
        { login: 'bob', avatarUrl: 'https://a/bob', verdict: 'changes_requested', submittedAt: '2025-01-01T09:10:00Z' },
        { login: 'carol', avatarUrl: 'https://a/carol', verdict: 'pending' },
        { login: 'dave', avatarUrl: 'https://a/dave', verdict: 'pending' },
        { login: 'frontend', verdict: 'pending' },
      ])
      expect(snapshot.reviewRequestsUnavailable).toBeUndefined()
      // The PR-wide verdict is untouched by the re-request.
      expect(snapshot.status).toBe('changes-requested')
    })

    it('marks the viewer among the reviewers, reviewed or awaited, but never a team', async () => {
      const read = async (over: Parameters<typeof payload>[0]) => {
        const body = payload(over)
        mockFetch.mockResolvedValue(graphQLResponse({ ...body, data: { ...body.data, viewer: { login: 'Alice' } } }))
        return snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).reviewerList
      }
      const review = { author: { login: 'alice' }, state: 'APPROVED', submittedAt: '2025-01-01T09:00:00Z', body: '' }
      expect(await read({ reviews: { nodes: [review, { ...review, author: { login: 'bob' } }] } })).toEqual([
        { login: 'alice', isViewer: true, verdict: 'approved', submittedAt: '2025-01-01T09:00:00Z' },
        { login: 'bob', verdict: 'approved', submittedAt: '2025-01-01T09:00:00Z' },
      ])
      const none = { nodes: [] }
      expect(await read({ reviews: none, reviewRequests: { nodes: [{ requestedReviewer: { __typename: 'User', login: 'alice' } }] } }))
        .toEqual([{ login: 'alice', isViewer: true, verdict: 'pending' }])
      expect(await read({ reviews: none, reviewRequests: { nodes: [{ requestedReviewer: { __typename: 'Team', slug: 'alice' } }] } }))
        .toEqual([{ login: 'alice', verdict: 'pending' }])
    })

    it('maps the two branches, and leaves them out when GitHub gives none', async () => {
      expect(PR_STATUS_QUERY).toContain('headRefName baseRefName')
      mockFetch.mockResolvedValue(graphQLResponse(payload({ headRefName: 'feature/pay-88', baseRefName: 'main' })))
      const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))
      expect([snapshot.headBranch, snapshot.baseBranch]).toEqual(['feature/pay-88', 'main'])
      mockFetch.mockResolvedValue(graphQLResponse(payload()))
      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).headBranch).toBeUndefined()
    })

    it('counts and locates the unresolved threads', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse(
          payload({
            reviewThreads: {
              nodes: [
                { isResolved: false, path: 'src/a.ts', line: 12, comments: { totalCount: 1, nodes: [] } },
                { isResolved: true, path: 'src/b.ts', line: 3, comments: { totalCount: 1, nodes: [] } },
                // Outdated: `line` is gone, the original line is what survives.
                { isResolved: false, path: 'src/c.ts', line: null, originalLine: 40, comments: { totalCount: 1, nodes: [] } },
                // A file-level comment has no line at all.
                { isResolved: false, path: 'README.md', line: null, originalLine: null, comments: { totalCount: 1, nodes: [] } },
              ],
            },
          }),
        ),
      )

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

      expect(snapshot.unresolvedThreadCount).toBe(3)
      expect(snapshot.unresolvedThreads).toEqual([
        { path: 'src/a.ts', line: 12 },
        { path: 'src/c.ts', line: 40 },
        { path: 'README.md' },
      ])
    })

    it('caps the listed threads at 20 but counts them all', async () => {
      const nodes = Array.from({ length: 30 }, (_, i) => ({
        isResolved: false, path: `f${i}.ts`, line: i + 1, comments: { totalCount: 1, nodes: [] },
      }))
      mockFetch.mockResolvedValue(graphQLResponse(payload({ reviewThreads: { nodes } })))

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

      expect(snapshot.unresolvedThreads).toHaveLength(20)
      expect(snapshot.unresolvedThreadCount).toBe(30)
      expect(snapshot.unresolvedThreadCountIncomplete).toBeUndefined()
    })

    it('asks whether older threads exist than the ones read', () => {
      expect(PR_STATUS_QUERY).toContain(`reviewThreads(last:${THREADS_READ_CAP}){ pageInfo { hasPreviousPage } nodes {`)
    })

    it('flags the unresolved count as a floor when older threads were not read', async () => {
      const nodes = [{ isResolved: false, path: 'a.ts', line: 1, comments: { totalCount: 1, nodes: [] } }]
      mockFetch.mockResolvedValue(
        graphQLResponse(payload({ reviewThreads: { pageInfo: { hasPreviousPage: true }, nodes } })),
      )

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

      expect(snapshot.unresolvedThreadCount).toBe(1)
      expect(snapshot.unresolvedThreadCountIncomplete).toBe(true)
    })

    it('does not flag the count when every thread was read', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse(payload({ reviewThreads: { pageInfo: { hasPreviousPage: false }, nodes: [] } })),
      )

      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).unresolvedThreadCountIncomplete).toBeUndefined()
    })

    it('links the preview of the head commit', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse(
          payload({
            commits: {
              nodes: [{
                commit: {
                  statusCheckRollup: null,
                  deployments: {
                    nodes: [{ environment: 'Preview', latestStatus: { state: 'SUCCESS', environmentUrl: 'https://web-abc.vercel.app' } }],
                  },
                },
              }],
            },
          }),
        ),
      )

      expect(snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42)).preview).toEqual({
        state: 'ready',
        url: 'https://web-abc.vercel.app',
      })
    })

    it('serves the rest of the card when GitHub refuses the review requests', async () => {
      // A token without `read:org` asking for a team request: data AND an error, and
      // the error is FORBIDDEN — which, anywhere else, blanks the card.
      const body = payload({
        reviews: { nodes: [{ author: { login: 'alice' }, state: 'APPROVED', submittedAt: '2025-01-01T09:00:00Z', body: '' }] },
        reviewRequests: { nodes: [{ requestedReviewer: null }] },
      })
      mockFetch.mockResolvedValue(
        graphQLResponse({
          ...body,
          errors: [{
            type: 'FORBIDDEN',
            message: 'Resource not accessible by integration',
            path: ['repository', 'pullRequest', 'reviewRequests', 'nodes', 0, 'requestedReviewer'],
          }],
        }),
      )

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

      expect(snapshot.state).toBe('open')
      expect(snapshot.status).toBe('approved')
      expect(snapshot.reviewerList).toEqual([{ login: 'alice', verdict: 'approved', submittedAt: '2025-01-01T09:00:00Z' }])
      // Unknown, not "nobody is awaited".
      expect(snapshot.reviewRequestsUnavailable).toBe(true)
    })

    it('serves the rest of the card when GitHub refuses the deployments', async () => {
      const body = payload({ additions: 1, deletions: 2, changedFiles: 3 })
      mockFetch.mockResolvedValue(
        graphQLResponse({
          ...body,
          errors: [{
            type: 'FORBIDDEN',
            message: 'Resource not accessible by integration',
            path: ['repository', 'pullRequest', 'commits', 'nodes', 0, 'commit', 'deployments'],
          }],
        }),
      )

      const snapshot = snapshotOf(await fetchPRStatusGraphQL('acme', 'web', 42))

      expect(snapshot.preview).toBeUndefined()
      expect(snapshot.diff).toEqual({ additions: 1, deletions: 2, changedFiles: 3 })
    })

    it('still names a FORBIDDEN that is not confined to an optional part', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse({
          ...payload(),
          errors: [{ type: 'FORBIDDEN', message: 'nope', path: ['repository', 'pullRequest', 'reviews'] }],
        }),
      )

      expect(await fetchPRStatusGraphQL('acme', 'web', 42)).toMatchObject({ error: 'forbidden' })
    })
  })
})

describe('PR_COMMENTS_QUERY', () => {
  it('asks for the markdown source and for the newest of each connection', () => {
    // `body` is the markdown source and `bodyText` GitHub's lossy flattening of it — the
    // panel is the only reader and renders the first as markdown, so the second must not
    // come back in its place. A word-boundary match rather than `toContain('body')`,
    // which `bodyText` alone would satisfy without the field being there.
    expect(PR_COMMENTS_QUERY).toMatch(/\bbody\b/)
    expect(PR_COMMENTS_QUERY).not.toContain('bodyText')
    expect(PR_COMMENTS_QUERY).toContain('comments(last:30)')
    expect(PR_COMMENTS_QUERY).toContain('reviewThreads(last:50)')
    expect(PR_COMMENTS_QUERY).not.toContain('comments(first:')
  })

  it('names every author by login and avatar', () => {
    // The review-comment cards draw the author's face; the main window's CSP allows
    // `img-src https:`, unlike the popover's. All three connections ask for it.
    expect(PR_COMMENTS_QUERY).not.toContain('author{login}')
    expect(PR_COMMENTS_QUERY.match(/author\{login avatarUrl\}/g)).toHaveLength(3)
  })

  it('asks for what makes a thread a thread', () => {
    // The grouping in `pr-review-threads.ts` is only as good as these four fields:
    // without them a reply is indistinguishable from the comment it answers.
    expect(PR_COMMENTS_QUERY).toContain('id isResolved isOutdated path line')
    expect(PR_COMMENTS_QUERY).toContain('replyTo{id}')
    expect(PR_COMMENTS_QUERY).toContain('pullRequestReview{id}')
  })

  it('asks for what survives a truncation', () => {
    // `line` is null on an outdated thread and `last:20` cuts a long exchange, so
    // both rows the card draws — the location and the reply count — need a second
    // field to stay correct.
    expect(PR_COMMENTS_QUERY).toContain('originalLine')
    expect(PR_COMMENTS_QUERY).toContain('comments(last:20){ totalCount')
  })

  it('asks for the diff a thread hangs on, at the level that has it', () => {
    // `diffHunk` exists on `PullRequestReviewComment` and NOT on
    // `PullRequestReviewThread`: at thread level it is a schema error, which GitHub
    // answers before running anything — the whole query is rejected and every thread
    // is lost. So it must sit inside the thread's `comments` sub-selection, which is
    // what the ordering of these two assertions pins.
    const threadLevel = PR_COMMENTS_QUERY.indexOf('id isResolved isOutdated')
    const commentsLevel = PR_COMMENTS_QUERY.indexOf('comments(last:20)')
    const hunk = PR_COMMENTS_QUERY.indexOf('diffHunk')
    expect(hunk).toBeGreaterThan(commentsLevel)
    expect(commentsLevel).toBeGreaterThan(threadLevel)
  })

  it('asks for both ends of a multi-line range, and for the side it is measured on', () => {
    // A comment left on a range reports its foot in `line` and its head in
    // `startLine`; `diffSide` says which file's numbering both are in. Without the
    // three, the panel can only highlight the last line of what was commented on, and
    // a comment on a deleted line would be highlighted against the wrong file.
    expect(PR_COMMENTS_QUERY).toContain('startLine')
    expect(PR_COMMENTS_QUERY).toContain('originalStartLine')
    expect(PR_COMMENTS_QUERY).toContain('diffSide')
  })
})

describe('discussionKey (#406)', () => {
  it('keeps the discussion fragment of a review comment link, and nothing else', () => {
    expect(discussionKey('https://github.com/acme/web/pull/42#discussion_r123')).toBe('discussion_r123')
    expect(discussionKey('https://github.com/acme/web/pull/42#pullrequestreview-9')).toBeUndefined()
    expect(discussionKey('https://github.com/acme/web/pull/42#discussion_r12x')).toBeUndefined()
    expect(discussionKey(null)).toBeUndefined()
    expect(discussionKey(undefined)).toBeUndefined()
  })
})
