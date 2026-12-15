/**
 * The two WRITES the review-comment cards make on GitHub, from the app and without an
 * agent: answer a review thread, and resolve it.
 *
 * Same ladder as `github-issues.ts`'s `readGraphQL` (token check first, errors[]
 * before the HTTP status, `toError` clearing the token cache on a 401), with one
 * difference that matters for a write: success is only declared once GitHub's own
 * payload says the change happened — a reply's new comment id, a thread reported
 * `isResolved: true`. "HTTP 200, no errors[], and no payload" is an error here, never a
 * silent success, because the renderer updates the card only on `ok`, and a card that
 * says "resolved" over a thread GitHub still holds open is the one outcome to avoid.
 *
 * Never throws: every failure, including a timeout, comes back as a `PRStatusError`.
 *
 * Same import discipline as its neighbours: nothing here reaches Electron or the
 * config, so the suite runs it on the root node_modules.
 */
import { getGitHubToken, githubHeaders } from './github'
import { GITHUB_GRAPHQL_URL, mapErrorType, mapHttpStatus, toError } from './github-graphql'
import type { PRStatusError, PRThreadMutationResult } from '../types'

/**
 * A write that hangs is worse than one that fails: the card's button stays busy. GitHub
 * answers these in well under a second; past this, the reader is told and can retry.
 */
const MUTATION_TIMEOUT_MS = 15_000

export const REPLY_TO_THREAD_MUTATION = `mutation($threadId:ID!,$body:String!){
  addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$threadId,body:$body}){
    comment { id }
  }
}`

export const RESOLVE_THREAD_MUTATION = `mutation($threadId:ID!){
  resolveReviewThread(input:{threadId:$threadId}){
    thread { id isResolved }
  }
}`

interface GQLEnvelope {
  errors?: ({ type?: string | null; message?: string | null } | null)[] | null
  message?: string
}

interface GQLReplyResponse extends GQLEnvelope {
  data?: {
    addPullRequestReviewThreadReply?: { comment?: { id?: string | null } | null } | null
  } | null
}

interface GQLResolveResponse extends GQLEnvelope {
  data?: {
    resolveReviewThread?: { thread?: { id?: string | null; isResolved?: boolean | null } | null } | null
  } | null
}

/**
 * The token check, the POST and the error ladder. `confirm` extracts the proof that
 * the write landed; `null` means it did not, whatever the HTTP status said.
 */
async function postMutation<T extends GQLEnvelope, P>(
  query: string,
  variables: Record<string, unknown>,
  confirm: (body: T | null) => P | null | undefined,
  unconfirmed: string,
): Promise<P | PRStatusError> {
  if (!getGitHubToken()) {
    return { error: 'no-token', message: 'No GitHub token: run `gh auth login` to write to GitHub.' }
  }

  let res: Response
  try {
    res = await fetch(GITHUB_GRAPHQL_URL, {
      method: 'POST',
      headers: githubHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }),
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(MUTATION_TIMEOUT_MS),
    })
  } catch (err) {
    return { error: 'network', message: `Could not reach GitHub: ${err instanceof Error ? err.message : String(err)}` }
  }

  let body: T | null = null
  try {
    body = (await res.json()) as T
  } catch {
    body = null
  }

  // errors[] FIRST: FORBIDDEN (no write access) and NOT_FOUND arrive with HTTP 200.
  // Unlike a read, partial data is not enough to call it a success: an error on a
  // write means the write is not known to have happened.
  const errors = (body?.errors ?? []).filter((e): e is NonNullable<typeof e> => !!e)
  if (errors.length > 0) {
    for (const err of errors) {
      const mapped = mapErrorType(err.type)
      if (mapped) return toError(mapped, err.message || mapped, res.headers)
    }
    return toError('network', errors[0].message || 'GitHub GraphQL returned an error', res.headers)
  }

  if (!res.ok) {
    return toError(mapHttpStatus(res.status), body?.message || `GitHub GraphQL responded ${res.status}`, res.headers)
  }

  const proof = confirm(body)
  if (proof == null) return { error: 'network', message: unconfirmed }
  return proof
}

/** Posts `body` as a reply on the review thread `threadId` (a `PRRT_…` node id). */
export async function replyToReviewThread(threadId: string, body: string): Promise<PRThreadMutationResult> {
  return postMutation<GQLReplyResponse, PRThreadMutationResult>(
    REPLY_TO_THREAD_MUTATION,
    { threadId, body },
    (res) => {
      const id = res?.data?.addPullRequestReviewThreadReply?.comment?.id
      return id ? { ok: true, commentId: id } : null
    },
    'GitHub did not confirm the reply.',
  )
}

/** Marks the review thread `threadId` (a `PRRT_…` node id) as resolved. */
export async function resolveReviewThread(threadId: string): Promise<PRThreadMutationResult> {
  return postMutation<GQLResolveResponse, PRThreadMutationResult>(
    RESOLVE_THREAD_MUTATION,
    { threadId },
    (res) => (res?.data?.resolveReviewThread?.thread?.isResolved === true ? { ok: true } : null),
    'GitHub did not confirm the thread was resolved.',
  )
}
