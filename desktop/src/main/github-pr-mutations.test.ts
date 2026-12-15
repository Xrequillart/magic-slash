import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Hoisted above the import of the module under test: `getGitHubToken()` spawns
// `gh auth token` through execFileSync, which must never run in the suite.
vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}))

import { execFileSync } from 'child_process'
import { clearGitHubTokenCache } from './github'
import {
  REPLY_TO_THREAD_MUTATION,
  RESOLVE_THREAD_MUTATION,
  replyToReviewThread,
  resolveReviewThread,
} from './github-pr-mutations'
import { isPRStatusError } from '../types'
import type { PRStatusError, PRThreadMutationResult } from '../types'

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

function errorOf(result: PRThreadMutationResult): PRStatusError {
  if (!isPRStatusError(result)) throw new Error(`expected an error, got ${JSON.stringify(result)}`)
  return result
}

const THREAD = 'PRRT_kwDOAbc123'

describe('github-pr-mutations', () => {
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

  describe('replyToReviewThread', () => {
    it('posts the reply and answers the new comment id', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse({ data: { addPullRequestReviewThreadReply: { comment: { id: 'PRRC_new' } } } }),
      )

      const result = await replyToReviewThread(THREAD, 'Fixed in 3f2a1c.')

      expect(result).toEqual({ ok: true, commentId: 'PRRC_new' })
      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe('https://api.github.com/graphql')
      expect(init.method).toBe('POST')
      expect(init.headers.Authorization).toBe('Bearer gho_testtoken')
      expect(init.signal).toBeDefined()
      const sent = JSON.parse(init.body)
      expect(sent.query).toBe(REPLY_TO_THREAD_MUTATION)
      expect(sent.variables).toEqual({ threadId: THREAD, body: 'Fixed in 3f2a1c.' })
    })

    it('treats a 200 without the new comment as a failure', async () => {
      mockFetch.mockResolvedValue(graphQLResponse({ data: { addPullRequestReviewThreadReply: null } }))

      expect(errorOf(await replyToReviewThread(THREAD, 'hi')).error).toBe('network')
    })

    it('maps a GraphQL FORBIDDEN, sent with HTTP 200, to forbidden', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse({
          data: { addPullRequestReviewThreadReply: null },
          errors: [{ type: 'FORBIDDEN', message: 'Resource not accessible by integration' }],
        }),
      )

      const err = errorOf(await replyToReviewThread(THREAD, 'hi'))
      expect(err.error).toBe('forbidden')
      expect(err.message).toBe('Resource not accessible by integration')
    })

    it('fails on an unmapped GraphQL error even when data came back', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse({
          data: { addPullRequestReviewThreadReply: { comment: { id: 'PRRC_new' } } },
          errors: [{ message: 'Something odd' }],
        }),
      )

      const err = errorOf(await replyToReviewThread(THREAD, 'hi'))
      expect(err).toEqual({ error: 'network', message: 'Something odd' })
    })

    it('returns no-token without a request when gh has no token', async () => {
      mockExec.mockImplementation(() => { throw new Error('gh: command not found') })
      clearGitHubTokenCache()

      expect(errorOf(await replyToReviewThread(THREAD, 'hi')).error).toBe('no-token')
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('resolveReviewThread', () => {
    it('resolves when GitHub reports the thread resolved', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse({ data: { resolveReviewThread: { thread: { id: THREAD, isResolved: true } } } }),
      )

      expect(await resolveReviewThread(THREAD)).toEqual({ ok: true })
      const sent = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(sent.query).toBe(RESOLVE_THREAD_MUTATION)
      expect(sent.variables).toEqual({ threadId: THREAD })
    })

    it('treats a thread still reported open as a failure', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse({ data: { resolveReviewThread: { thread: { id: THREAD, isResolved: false } } } }),
      )

      expect(errorOf(await resolveReviewThread(THREAD)).error).toBe('network')
    })

    it('treats a missing payload as a failure', async () => {
      mockFetch.mockResolvedValue(graphQLResponse({ data: null }))

      expect(errorOf(await resolveReviewThread(THREAD)).error).toBe('network')
    })

    it('maps a GraphQL NOT_FOUND to not-found', async () => {
      mockFetch.mockResolvedValue(
        graphQLResponse({ data: null, errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a node' }] }),
      )

      expect(errorOf(await resolveReviewThread(THREAD)).error).toBe('not-found')
    })

    it('clears the token cache on a 401 so the next call re-reads gh', async () => {
      mockFetch.mockResolvedValue(graphQLResponse({ message: 'Bad credentials' }, { status: 401 }))

      const err = errorOf(await resolveReviewThread(THREAD))
      expect(err).toEqual({ error: 'no-token', message: 'Bad credentials' })

      mockExec.mockClear()
      mockFetch.mockResolvedValue(
        graphQLResponse({ data: { resolveReviewThread: { thread: { id: THREAD, isResolved: true } } } }),
      )
      await resolveReviewThread(THREAD)
      // The cached token was dropped, so `gh auth token` ran again.
      expect(mockExec).toHaveBeenCalled()
    })

    it('maps a 403 to forbidden, with the retry time GitHub gives', async () => {
      const reset = Math.floor(Date.now() / 1000) + 60
      mockFetch.mockResolvedValue(
        graphQLResponse(
          { message: 'API rate limit exceeded' },
          { status: 403, headers: { 'x-ratelimit-reset': String(reset) } },
        ),
      )

      const err = errorOf(await resolveReviewThread(THREAD))
      expect(err.error).toBe('forbidden')
      expect(err.message).toBe('API rate limit exceeded')
    })

    it('answers network when fetch rejects, never throwing', async () => {
      mockFetch.mockRejectedValue(new Error('ECONNRESET'))

      const err = errorOf(await resolveReviewThread(THREAD))
      expect(err.error).toBe('network')
      expect(err.message).toContain('ECONNRESET')
    })

    it('answers network when the request times out', async () => {
      mockFetch.mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))

      expect(errorOf(await resolveReviewThread(THREAD)).error).toBe('network')
    })
  })
})
