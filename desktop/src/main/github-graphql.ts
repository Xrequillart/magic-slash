/**
 * The single GraphQL read behind the PR watcher.
 *
 * Kept in its own module — and importing nothing but `../types`, `./github` and
 * `./pr-review-threads` — on purpose: the test suite runs on the ROOT node_modules,
 * where `electron`, `node-pty` and `@supabase/supabase-js` are absent. Anything
 * reachable from here must resolve without them; `./github` only reaches
 * `child_process`, and `./pr-review-threads` reaches nothing at all.
 *
 * One query replaces the three REST calls it used to take (PR, reviews, review
 * comments), and it also returns what REST could not without more round-trips:
 * checks, draft state, mergeability, and the conversation comments where Greptile and
 * Claude Code actually post.
 */
import type {
  GitHubReview,
  GitHubReviewComment,
} from './github'
import {
  aggregatePRStatus,
  clearGitHubTokenCache,
  getGitHubToken,
  githubHeaders,
  latestReviewByReviewer,
} from './github'
// One-way: the grouping module never imports back from here, which is what lets it
// declare the payload shape it consumes structurally (see its header).
import { groupPullRequestThreads } from './pr-review-threads'
// Pure, imports nothing at runtime: the preview rules of /magic:pr, applied to the
// deployments this query reads.
import { pickPreview, type DeploymentNode } from './pr-preview'
import type {
  PRCheck,
  PRChecksSummary,
  PRCommentCounts,
  PRReviewer,
  PRReviewerVerdict,
  PRReviewThread,
  PRState,
  PRStatusError,
  PRStatusSnapshot,
  PRUnresolvedThread,
  PRWatchError,
} from '../types'
import { THREADS_READ_CAP, discussionKey } from '../types'

export const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql'

/** Deduped comment authors are capped here — the card shows a handful of avatars. */
const MAX_COMMENT_AUTHORS = 8

/**
 * Unresolved threads listed by `file:line` — the card shows a handful, and the list is
 * persisted per agent per repo. `unresolvedThreadCount` carries the real number.
 */
export const MAX_UNRESOLVED_THREADS = 20

/**
 * How many review threads the status query reads — the newest ones. The unresolved count
 * is taken among these, so a count that reaches this cap may be short of the real one,
 * and the card says so ("50+"). Interpolated into `PR_STATUS_QUERY` so the two cannot
 * drift apart. Declared in `types.ts`, which the renderer can import; exported from here
 * as the query's own constant.
 */
export { THREADS_READ_CAP }

/**
 * The parts of `PR_STATUS_QUERY` GitHub may refuse WITHOUT the rest of the card being
 * wrong. A `gh` token without `read:org` cannot read a request made to a team, and one
 * without the Deployments permission cannot read deployments: GitHub then answers with
 * the data AND an `errors[]` entry whose `path` runs through one of these fields. That
 * entry is tolerated — the part reads as unknown, everything else is served — where any
 * other error keeps its usual meaning. Matched on the field NAME anywhere in the path,
 * since an error on one reviewer lands as deep as
 * `repository.pullRequest.reviewRequests.nodes.3.requestedReviewer`.
 */
const OPTIONAL_FIELDS = ['reviewRequests', 'deployments'] as const
type OptionalField = typeof OPTIONAL_FIELDS[number]

/**
 * Assumed remaining budget when `rateLimit` is somehow absent from a successful
 * response. The GraphQL pool is 5000 points/hour and is DISTINCT from the REST pool,
 * so this is "a full pool", not "unlimited": the watcher's floor still bites as soon
 * as GitHub tells us a real number.
 */
const GRAPHQL_POOL_SIZE = 5000

/**
 * `last:` everywhere on reviews/comments, never `first:`. `first:20` returns the
 * OLDEST twenty, and the bots we care about post late — reading the front of the list
 * is exactly the bug this query exists to fix.
 *
 * Reviews take the full page of 100 rather than a smaller slice, because
 * `aggregatePRStatus` derives a VERDICT from them: it keeps the latest review per
 * reviewer, so a reviewer whose approval falls off the window is not merely missing
 * from a count — the PR reads back as `pending` when it is actually approved. 100 is
 * GraphQL's per-page maximum; beyond that the oldest verdicts would need a second
 * page, which no real PR reaches (and which the REST path never did either — it
 * silently took the FIRST 30, i.e. the oldest, unpaginated).
 *
 * Counts are a different matter and come from `totalCount`, which is exact
 * regardless of how many nodes are returned.
 *
 * What the card draws beyond the verdict rides on the same single query, inside the
 * one-read-per-PR-per-tick budget — no extra request, REST or GraphQL:
 *  - `title`: the card's header names the PR by it, as the boards do.
 *  - `viewer { login }`, beside `author { login }`: the card's meta line says "by you"
 *    when the token's owner opened the PR, "by {author}" otherwise. It also marks the
 *    viewer's own line among the reviewers, which is where a reviewer session reads the
 *    verdict it posted.
 *  - `headRefName baseRefName`: a reviewer's checkout is not on the PR's branch, so the
 *    column names the branches from here rather than from git.
 *  - `additions deletions changedFiles`: the diff size, three scalars on the PR.
 *  - `startedAt completedAt` on a CheckRun, `checkSuite.createdAt` for one still
 *    queued (it has not started, and the suite's creation is when it began waiting),
 *    `createdAt` on a StatusContext (the time of its latest update, which only dates
 *    a PENDING one honestly — see `mapCheck`).
 *  - `deployments(last:5)` on the head commit: the preview, chosen by `pickPreview`
 *    under /magic:pr's rules. Five is that procedure's own cap.
 *  - `reviewRequests(first:20)`: the reviewers still awaited. A Team asks for no more
 *    than `slug name`: its members and avatar would need `read:org` on top of what
 *    the request itself already needs, and see `OPTIONAL_FIELDS` for what happens
 *    when even the request is refused.
 *  - `avatarUrl` on review authors, `isResolved path line originalLine` on threads —
 *    `originalLine` for the same reason as in `PR_COMMENTS_QUERY`: `line` is null on
 *    an outdated thread, which is still unresolved.
 *  - `pushed: commits(last:100)`, the oids alone: how many commits a reviewer session's
 *    review is behind (#406). The reviewed commit missing from them (a force-push, or more
 *    than 100 commits since) leaves the count unknown, never wrong. Never persisted.
 *  - `url` on a thread's first comment and `replies: comments(last:5)`: which threads the
 *    PR's author answered, keyed by the comment's `discussion_r{id}` fragment, the same
 *    one the review sheet's posted comments carry (#406).
 */
/** How many of the PR's newest commits the status read lists, to count a push since a review (#406). */
export const PUSHED_COMMITS_READ_CAP = 100
/** How many of a thread's newest comments are read to tell whether the PR's author replied (#406). */
export const REPLIES_READ_CAP = 5

export const PR_STATUS_QUERY = `query($owner:String!,$repo:String!,$number:Int!){
  viewer { login }
  rateLimit { remaining }
  repository(owner:$owner,name:$repo){
    pullRequest(number:$number){
      title state isDraft mergeable updatedAt
      additions deletions changedFiles
      author { login }
      headRefOid headRefName baseRefName
      commits(last:1){ nodes { commit {
        statusCheckRollup { state contexts(last:100){ nodes {
          ... on CheckRun { databaseId name status conclusion detailsUrl startedAt completedAt
            checkSuite { createdAt workflowRun { event workflow { name } } } }
          ... on StatusContext { context state targetUrl createdAt }
        } } }
        deployments(last:5){ nodes { environment state latestStatus { state environmentUrl } } }
      } } }
      pushed: commits(last:${PUSHED_COMMITS_READ_CAP}){ nodes { commit { oid } } }
      reviewRequests(first:20){ nodes { requestedReviewer {
        __typename
        ... on User { login avatarUrl }
        ... on Bot { login avatarUrl }
        ... on Mannequin { login avatarUrl }
        ... on Team { slug name }
      } } }
      reviews(last:100){ pageInfo { hasPreviousPage startCursor } nodes { author{__typename login avatarUrl} state submittedAt body } }
      reviewThreads(last:${THREADS_READ_CAP}){ pageInfo { hasPreviousPage } nodes {
        isResolved path line originalLine
        comments(first:1){ totalCount nodes { author{login} url } }
        latestComment: comments(last:1){ nodes { author{__typename login} createdAt } }
        replies: comments(last:${REPLIES_READ_CAP}){ nodes { author{login} } }
      } }
      comments(last:20){ totalCount nodes { author{login} createdAt } }
    }
  }
}`

/**
 * Older pages of reviews only. Nothing else is re-fetched: the first response
 * already carries the checks, the counts and the PR itself, and asking for them
 * again would multiply the cost of the very PRs this path exists to serve.
 */
export const REVIEWS_PAGE_QUERY = `query($owner:String!,$repo:String!,$number:Int!,$before:String!){
  rateLimit { remaining }
  repository(owner:$owner,name:$repo){
    pullRequest(number:$number){
      reviews(last:100, before:$before){ pageInfo { hasPreviousPage startCursor } nodes { author{__typename login avatarUrl} state submittedAt body } }
    }
  }
}`

/**
 * The comment BODIES, read only when somebody unfolds them.
 *
 * A separate query rather than more fields on `PR_STATUS_QUERY`, because the two have
 * opposite lifetimes: the status is polled every 30-60 s for every watched PR and its
 * result is persisted, while this runs once per fold opened and is never written
 * anywhere. Merging them would put comment text on the polling path and in the jsonb,
 * which is exactly what this design avoids.
 *
 * `body` rather than `bodyText`: the MARKDOWN SOURCE, because the comments panel renders
 * it as markdown. `bodyText` is GitHub's flattening of the same body, and the flattening
 * is lossy in exactly the way that matters here — a Greptile or Claude Code review is
 * mostly headings, fenced code and tables, and `bodyText` hands them over as one run of
 * prose with the fences gone. Nothing is given up by the swap: the sidebar row that also
 * reads these threads renders no body at all, only the author, the location and the
 * counts, so the panel is the only reader either field ever had.
 * `last:` throughout, for the same reason as the status query — the bots post late,
 * and the tail is the part anyone still needs to read.
 *
 * The thread `id` and `replyTo { id }` are what make a thread a thread rather than a
 * flat run of comments: the first identifies the exchange (and is the renderer's
 * React key), the second says which comment opened it. `isOutdated` is the third
 * state a thread can be in — the diff moved out from under it — and it is the one
 * GitHub reports separately from `isResolved`.
 *
 * `originalLine` beside `line` because `line` comes back NULL on exactly the threads
 * `isOutdated` marks: once the diff has moved out from under a thread, only the line
 * it was written against survives. Without it, the one state this query added is also
 * the one row that loses half of its `file:line`.
 *
 * `startLine` / `originalStartLine` beside their singular twins because a review comment
 * can be left on a RANGE. GitHub reports the range's foot in `line` and its head in
 * `startLine`, and `startLine` is null on the ordinary single-line comment — so the two
 * fields together are what let the panel highlight the whole of what was commented on
 * instead of its last line. `originalStartLine` is the same pair on the outdated side,
 * for the same reason `originalLine` is here.
 *
 * `diffSide` says which of the two numberings the pair above is written in: `RIGHT` is
 * the file after the change, `LEFT` the file before it. Without it a comment left on a
 * deleted line would be highlighted against the new-file numbers, which point at
 * unrelated code.
 *
 * `diffHunk` is on the COMMENT, not on the thread, and that placement is not a
 * preference — `PullRequestReviewThread` has no `diffHunk` field at all. Asking for one
 * there fails SCHEMA VALIDATION, which GitHub answers before it runs anything: the whole
 * query is rejected and every thread is lost, not just the hunk. It lives on
 * `PullRequestReviewComment`, so it is fetched per comment and read off the thread's
 * root, which is the comment the hunk was captured for.
 *
 * `totalCount` on the thread's comments so the row can say how many replies GitHub
 * holds rather than how many came back: `last:20` truncates a long exchange, and a
 * count taken from the nodes would read "19 replies" on a forty-comment thread. Same
 * shape the status query already uses for its author roll-up.
 *
 * `avatarUrl` on every author: the review-comment cards draw the author's face beside
 * the name. `avatarUrl` is a field of the `Actor` interface itself, so it is selected
 * without a type condition and comes back for users, bots and mannequins alike.
 */
export const PR_COMMENTS_QUERY = `query($owner:String!,$repo:String!,$number:Int!){
  rateLimit { remaining }
  repository(owner:$owner,name:$repo){
    pullRequest(number:$number){
      reviews(last:30){ nodes { id author{login avatarUrl} state submittedAt url body } }
      reviewThreads(last:50){ nodes {
        id isResolved isOutdated path line originalLine startLine originalStartLine diffSide
        comments(last:20){ totalCount nodes { id author{login avatarUrl} createdAt url body diffHunk replyTo{id} pullRequestReview{id} } }
      } }
      comments(last:30){ nodes { id author{login avatarUrl} createdAt url body } }
    }
  }
}`

/**
 * Ceiling on the extra pages walked, so a pathological PR cannot spin the tick.
 * 10 pages ≈ 1000 reviews on top of the first 100 — far past anything real, and a
 * hard stop is better than an unbounded loop against a rate-limited API.
 */
const MAX_REVIEW_PAGES = 10

/**
 * Page failures worth one retry: a dropped connection or a transient 5xx is
 * usually gone by the next call. `no-token`, `forbidden`, `not-found` and
 * `rate-limited` are states, not blips — retrying them fails identically and
 * spends budget we were just told we do not have.
 */
const RETRYABLE_PAGE_ERRORS = new Set<PRWatchError>(['network'])

// --- Response shapes -------------------------------------------------------
// Everything is optional: a partial `data` alongside `errors` is a documented
// GitHub behaviour, and every reader below tolerates a hole.

interface GQLActor {
  /** `User`, `Bot`, `Mannequin`… Asked for on review and thread-comment authors in the status query only. */
  __typename?: string | null
  login?: string | null
  /** Asked for on review authors in the status query, and on every author in the comments query. */
  avatarUrl?: string | null
}

/** A `requestedReviewer`: a User, Bot or Mannequin (login + avatar), or a Team (slug + name). */
interface GQLRequestedReviewer {
  __typename?: string | null
  login?: string | null
  avatarUrl?: string | null
  slug?: string | null
  name?: string | null
}

/** A `statusCheckRollup` context: either a CheckRun or a StatusContext. */
interface GQLCheckContext {
  // CheckRun
  databaseId?: number | null
  name?: string | null
  status?: string | null
  conclusion?: string | null
  detailsUrl?: string | null
  startedAt?: string | null
  completedAt?: string | null
  checkSuite?: {
    createdAt?: string | null
    workflowRun?: { event?: string | null; workflow?: { name?: string | null } | null } | null
  } | null
  // StatusContext
  context?: string | null
  state?: string | null
  targetUrl?: string | null
  createdAt?: string | null
}

export interface GQLPullRequest {
  title?: string | null
  state?: string | null
  isDraft?: boolean | null
  mergeable?: string | null
  updatedAt?: string | null
  additions?: number | null
  deletions?: number | null
  changedFiles?: number | null
  author?: GQLActor | null
  headRefOid?: string | null
  headRefName?: string | null
  baseRefName?: string | null
  /** Status query only: the newest commits' oids, oldest first (#406). */
  pushed?: { nodes?: ({ commit?: { oid?: string | null } | null } | null)[] | null } | null
  commits?: {
    nodes?: ({
      commit?: {
        statusCheckRollup?: {
          state?: string | null
          contexts?: { nodes?: (GQLCheckContext | null)[] | null } | null
        } | null
        deployments?: { nodes?: (DeploymentNode | null)[] | null } | null
      } | null
    } | null)[] | null
  } | null
  reviewRequests?: {
    nodes?: ({ requestedReviewer?: GQLRequestedReviewer | null } | null)[] | null
  } | null
  reviews?: GQLReviewConnection | null
  reviewThreads?: {
    /** Status query only: whether older threads exist than the ones read. */
    pageInfo?: { hasPreviousPage?: boolean | null } | null
    nodes?: ({
      /** Comments query only — the status query has no use for the thread itself. */
      id?: string | null
      isResolved?: boolean | null
      isOutdated?: boolean | null
      path?: string | null
      line?: number | null
      /** The line the thread was written against, which is all that survives once it is outdated. Both queries. */
      originalLine?: number | null
      /** Comments query only — the head of a multi-line comment's range; null on a single-line one. */
      startLine?: number | null
      /** Comments query only — `startLine`'s outdated twin, in the pre-change numbering. */
      originalStartLine?: number | null
      /** Comments query only — `RIGHT` (the file after the change) or `LEFT` (before it). */
      diffSide?: string | null
      comments?: { totalCount?: number; nodes?: (GQLCommentNode | null)[] | null } | null
      /**
       * Status query only: the thread's NEWEST comment, aliased beside `comments`, which
       * asks for the first one (its author is "who spoke first" on the card). This one
       * is what dates a reply, for `latestFeedback`.
       */
      latestComment?: { nodes?: (GQLCommentNode | null)[] | null } | null
      /** Status query only: the thread's newest comments' authors, to spot a reply by the PR's author (#406). */
      replies?: { nodes?: (GQLCommentNode | null)[] | null } | null
    } | null)[] | null
  } | null
  comments?: {
    totalCount?: number
    nodes?: (GQLCommentNode | null)[] | null
  } | null
}

/**
 * A comment node, in either connection that yields one.
 *
 * ONE interface for both queries: the status query asks for `author` alone and the
 * comments query asks for the rest, and since every field is optional here the
 * narrower response satisfies the wider type. That is what lets both share
 * `postGraphQL`, whose return type names `GQLPullRequest` — the alternative was a
 * generic on the transport, for two call sites that differ only in which optional
 * fields came back.
 */
interface GQLCommentNode {
  id?: string | null
  author?: GQLActor | null
  /** Comments query only: the markdown SOURCE — see `PR_COMMENTS_QUERY` on why not `bodyText`. */
  body?: string | null
  createdAt?: string | null
  url?: string | null
  /**
   * Comments query, inline only: the unified-diff excerpt this comment was left on, as
   * GitHub captured it at the time. A field of `PullRequestReviewComment` and of nothing
   * else — the thread has none, see `PR_COMMENTS_QUERY`.
   */
  diffHunk?: string | null
  /** Comments query, inline only: null on the comment that OPENED the thread. */
  replyTo?: { id?: string | null } | null
  /** Comments query, inline only: the review pass this comment was submitted with. */
  pullRequestReview?: { id?: string | null } | null
}

export interface GQLReviewNode {
  author?: GQLActor | null
  state?: string | null
  submittedAt?: string | null
  /**
   * Asked for by BOTH queries now, where the comments query used to take `bodyText`
   * instead: the status query only ever tests it for emptiness, and the comments query
   * renders it as markdown, so one field serves the two readings.
   */
  body?: string | null
  /** Comments query only — see `GQLCommentNode` on why the shapes are shared. */
  id?: string | null
  url?: string | null
}

/**
 * Paginated backwards (`last:` + `before:`), so the cursor of interest is
 * `startCursor` and the flag is `hasPreviousPage` — the mirror image of the usual
 * `first:`/`after:`/`endCursor` idiom.
 */
export interface GQLReviewConnection {
  nodes?: (GQLReviewNode | null)[] | null
  pageInfo?: { hasPreviousPage?: boolean | null; startCursor?: string | null } | null
}

interface GQLResponse {
  data?: {
    viewer?: { login?: string | null } | null
    rateLimit?: { remaining?: number | null } | null
    repository?: { pullRequest?: GQLPullRequest | null } | null
  } | null
  errors?: ({ type?: string | null; message?: string | null; path?: (string | number)[] | null } | null)[] | null
  message?: string
}

// --- Error mapping ---------------------------------------------------------

/**
 * GitHub GraphQL answers HTTP **200** with an `errors[]` array for NOT_FOUND
 * (including the very common "logged in, but the token has no `repo` scope"),
 * FORBIDDEN and RATE_LIMITED. Mapping HTTP codes alone left those cases as
 * `data.repository === null`, no exception, and a mute card.
 */
export function mapErrorType(type: string | null | undefined): PRWatchError | null {
  switch ((type || '').toUpperCase()) {
    case 'NOT_FOUND':
      return 'not-found'
    case 'FORBIDDEN':
    case 'INSUFFICIENT_SCOPES':
      return 'forbidden'
    case 'RATE_LIMITED':
      return 'rate-limited'
    case 'UNAUTHORIZED':
      return 'no-token'
    default:
      return null
  }
}

export function mapHttpStatus(status: number): PRWatchError {
  if (status === 401) return 'no-token'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not-found'
  if (status === 429) return 'rate-limited'
  return 'network'
}

/** Absolute epoch ms before which the caller should not retry, when GitHub says so. */
export function parseRetryAtMs(headers: Headers, now: number): number | undefined {
  const retryAfter = headers.get('Retry-After')
  if (retryAfter) {
    const seconds = Number.parseInt(retryAfter, 10)
    if (Number.isFinite(seconds)) return now + seconds * 1000
  }

  // Secondary-rate-limit and budget responses carry the reset as epoch SECONDS.
  const reset = headers.get('X-RateLimit-Reset')
  if (reset) {
    const epochSeconds = Number.parseInt(reset, 10)
    if (Number.isFinite(epochSeconds)) return epochSeconds * 1000
  }

  return undefined
}

export function toError(
  error: PRWatchError,
  message: string,
  headers: Headers,
): PRStatusError {
  const result: PRStatusError = { error, message }
  if (error === 'rate-limited' || error === 'forbidden') {
    const retryAtMs = parseRetryAtMs(headers, Date.now())
    if (retryAtMs !== undefined) result.retryAtMs = retryAtMs
  }
  if (error === 'no-token') clearGitHubTokenCache()
  return result
}

// --- Mapping ---------------------------------------------------------------

const RUNNING_CHECK_STATUSES = new Set(['QUEUED', 'IN_PROGRESS', 'PENDING', 'WAITING', 'REQUESTED'])

/** The subset of the above where no runner has picked the job up yet. */
const QUEUED_CHECK_STATUSES = new Set(['QUEUED', 'PENDING', 'WAITING', 'REQUESTED'])

const CHECK_CONCLUSIONS: Record<string, PRCheck['state']> = {
  SUCCESS: 'passed',
  NEUTRAL: 'passed',
  SKIPPED: 'skipped',
  FAILURE: 'failed',
  TIMED_OUT: 'failed',
  CANCELLED: 'failed',
  ACTION_REQUIRED: 'failed',
  STARTUP_FAILURE: 'failed',
  STALE: 'failed',
}

const STATUS_CONTEXT_STATES: Record<string, PRCheck['state']> = {
  SUCCESS: 'passed',
  PENDING: 'running',
  EXPECTED: 'running',
  FAILURE: 'failed',
  ERROR: 'failed',
}

/**
 * A context is a StatusContext when it carries `context` (its name), a CheckRun
 * otherwise — the query asks for no `__typename`, so the discrimination is structural.
 * An unrecognised state falls back to `running`: pretending an unknown check passed or
 * failed would be a lie in either direction, "still going" is merely early.
 *
 * Timing, for the card's durations:
 *  - a CheckRun carries its own `startedAt` / `completedAt`. One still QUEUED has not
 *    started, so it is flagged `queued` and dated by its suite's creation — the moment
 *    it began waiting — unless GitHub already gave it a `startedAt`;
 *  - a StatusContext has only `createdAt`, and that is the time of its LATEST update,
 *    not of its first. On a PENDING status that is when it went pending, so it dates a
 *    running check; on a finished one it is the finish, with no start to measure
 *    from, and no duration beats a made-up one.
 */
function mapCheck(node: GQLCheckContext): PRCheck | null {
  if (typeof node.context === 'string') {
    const state = STATUS_CONTEXT_STATES[(node.state || '').toUpperCase()] || 'running'
    return {
      name: node.context,
      state,
      ...(node.targetUrl ? { url: node.targetUrl } : {}),
      ...(state === 'running' && node.createdAt ? { startedAt: node.createdAt } : {}),
    }
  }

  if (typeof node.name !== 'string') return null

  const status = (node.status || '').toUpperCase()
  const running = RUNNING_CHECK_STATUSES.has(status)
  const state = running
    ? 'running'
    : CHECK_CONCLUSIONS[(node.conclusion || '').toUpperCase()] || 'running'
  const queued = running && QUEUED_CHECK_STATUSES.has(status)
  const startedAt = node.startedAt || (queued ? node.checkSuite?.createdAt : null)

  return {
    name: node.name,
    state,
    ...(node.detailsUrl ? { url: node.detailsUrl } : {}),
    ...(queued ? { queued: true as const } : {}),
    ...(startedAt ? { startedAt } : {}),
    ...(!running && node.completedAt ? { completedAt: node.completedAt } : {}),
  }
}

/**
 * Which row a context takes on the card: ONE PER JOB, whatever triggered it.
 *
 * A StatusContext is already the latest per `context`. CheckRuns are not: every run of
 * a workflow adds one to the head commit, so a job triggered on `pull_request_review`
 * leaves a new run behind each time somebody reviews, next to the one `pull_request`
 * left. GitHub lists those as two rows, told apart by the event in their label; the card
 * does not show the event, so two rows of the same name read as a duplicate. They are
 * the same job asking the same question, and its newest answer is the one that counts:
 * the slot is the workflow and the job, without the event.
 *
 * A run from an app, with no workflow run behind it, is keyed by its name alone; so is a
 * run GitHub has not linked to its workflow yet (one still queued can come back without
 * it), which then joins the row of the job of that name instead of opening a new one.
 */
function checkSlot(node: GQLCheckContext): string {
  if (typeof node.context === 'string') return `status:${node.context}`
  const workflow = node.checkSuite?.workflowRun?.workflow?.name
  return workflow ? `run:${workflow}:${node.name ?? ''}` : `run::${node.name ?? ''}`
}

/** Keeps the newest context per slot, at the position its slot first appeared. */
function latestPerSlot(nodes: (GQLCheckContext | null)[]): GQLCheckContext[] {
  const present = nodes.filter((node): node is GQLCheckContext => node !== null)
  // The job names some workflow claims, so a run not linked to its workflow can join
  // that row. Only when exactly one workflow has a job of that name: two would make the
  // guess a coin toss, and a row too many is better than a verdict on the wrong job.
  const workflowsByJob = new Map<string, Set<string>>()
  for (const node of present) {
    const slot = checkSlot(node)
    if (!slot.startsWith('run:') || slot.startsWith('run::')) continue
    const job = node.name ?? ''
    workflowsByJob.set(job, (workflowsByJob.get(job) ?? new Set()).add(slot))
  }
  const latest = new Map<string, GQLCheckContext>()
  for (const node of present) {
    let slot = checkSlot(node)
    if (slot.startsWith('run::')) {
      const claimed = workflowsByJob.get(node.name ?? '')
      if (claimed?.size === 1) slot = [...claimed][0]
    }
    const kept = latest.get(slot)
    // databaseId grows with every run; a node without one never displaces another.
    if (!kept || (node.databaseId ?? -1) > (kept.databaseId ?? -1)) latest.set(slot, node)
  }
  return [...latest.values()]
}

function summarise(checks: PRCheck[]): PRChecksSummary {
  const summary: PRChecksSummary = { total: checks.length, passed: 0, failed: 0, running: 0, skipped: 0 }
  for (const check of checks) summary[check.state] += 1
  return summary
}

function mapState(state: string | null | undefined, isDraft: boolean): PRState {
  switch ((state || '').toUpperCase()) {
    case 'MERGED':
      return 'merged'
    case 'CLOSED':
      return 'closed'
    default:
      return isDraft ? 'draft' : 'open'
  }
}

/**
 * `UNKNOWN` stays `undefined`, never `false`. GitHub computes mergeability lazily and
 * answers UNKNOWN on the first read after a push: calling that "conflicts" is wrong,
 * and letting it oscillate would move the watcher's cache key on every tick.
 */
function mapMergeable(mergeable: string | null | undefined): boolean | undefined {
  const value = (mergeable || '').toUpperCase()
  if (value === 'MERGEABLE') return true
  if (value === 'CONFLICTING') return false
  return undefined
}

/**
 * The newest review or comment written by somebody other than the PR author.
 *
 * What the watcher notifies on: a verdict-level status cannot say "somebody spoke
 * again", since a second comment on a `commented` PR leaves it `commented`. The
 * author is excluded because their own replies — typed, or posted by
 * `/magic:resolve` under their `gh` login — are not news to them. Nodes without a
 * timestamp (a PENDING review has no `submittedAt`) are skipped.
 */
function findLatestFeedback(
  entries: { login?: string | null; at?: string | null }[],
  authorLogin: string | undefined,
): { at: number; author: string } | undefined {
  let latest: { at: number; author: string } | undefined
  for (const { login, at } of entries) {
    if (!login || !at || login === authorLogin) continue
    const ms = new Date(at).getTime()
    if (!Number.isFinite(ms)) continue
    if (!latest || ms > latest.at) latest = { at: ms, author: login }
  }
  return latest
}

/**
 * Whether an author is a bot: GraphQL says so with `__typename: 'Bot'` (and drops the
 * suffix from the login), REST-shaped logins carry `[bot]`. Either is enough.
 */
export function isBotAuthor(author: { __typename?: string | null; login?: string | null } | null | undefined): boolean {
  if (!author) return false
  return author.__typename === 'Bot' || (author.login ?? '').toLowerCase().endsWith('[bot]')
}

const REVIEW_VERDICTS: Record<string, PRReviewerVerdict> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes_requested',
  COMMENTED: 'commented',
}

/**
 * One row per reviewer: their latest meaningful review (the rules of
 * `latestReviewByReviewer`, so the avatar never disagrees with the PR-wide verdict),
 * then every review still requested.
 *
 * A pending request WINS over whatever that reviewer said before, because GitHub
 * removes a reviewer from `reviewRequests` the moment they submit: being in it at all
 * means the request is newer than their last review — the author re-requested it after
 * pushing fixes, and the card must show the review as awaited again, not as the old
 * `commented` or `changes_requested` it supersedes. The PR-wide `status` is untouched by
 * this: a re-requested reviewer's old request for changes still blocks the merge.
 */
function buildReviewerList(
  reviews: GQLReviewNode[],
  requests: NonNullable<GQLPullRequest['reviewRequests']> | null | undefined,
  authorLogin: string | undefined,
  viewerLogin: string | undefined,
): PRReviewer[] {
  const mine = (login: string) =>
    viewerLogin !== undefined && login.toLowerCase() === viewerLogin.toLowerCase() ? { isViewer: true as const } : {}
  const avatars = new Map<string, string>()
  for (const review of reviews) {
    const login = review.author?.login
    if (login && review.author?.avatarUrl) avatars.set(login, review.author.avatarUrl)
  }

  const byLogin = new Map<string, PRReviewer>()
  const latest = latestReviewByReviewer(
    reviews.map(r => ({
      user: { login: r.author?.login || undefined },
      state: r.state || undefined,
      submitted_at: r.submittedAt || undefined,
    })),
    authorLogin,
  )
  for (const [login, review] of latest) {
    const verdict = REVIEW_VERDICTS[(review.state || '').toUpperCase()]
    if (!verdict) continue
    const avatarUrl = avatars.get(login)
    const submittedAt = review.submitted_at
    byLogin.set(login, { login, ...mine(login), ...(avatarUrl ? { avatarUrl } : {}), verdict, ...(submittedAt ? { submittedAt } : {}) })
  }

  for (const node of requests?.nodes ?? []) {
    const reviewer = node?.requestedReviewer
    if (!reviewer) continue
    const login = reviewer.__typename === 'Team' ? reviewer.slug : reviewer.login
    if (!login || login === authorLogin) continue
    const avatarUrl = reviewer.avatarUrl || avatars.get(login)
    // Delete first so a re-requested reviewer moves to where the awaited ones are.
    byLogin.delete(login)
    byLogin.set(login, {
      login,
      // A team's slug is not a login, even when somebody's login spells the same.
      ...(reviewer.__typename === 'Team' ? {} : mine(login)),
      ...(avatarUrl ? { avatarUrl } : {}),
      verdict: 'pending',
    })
  }

  return Array.from(byLogin.values())
}

/**
 * Maps a successful payload onto the shared snapshot shape.
 *
 * `refused` names the optional parts GitHub declined to serve (see `OPTIONAL_FIELDS`):
 * a refused `reviewRequests` leaves the awaited reviewers UNKNOWN, which the snapshot
 * says rather than reporting none.
 *
 * `viewerLogin` is the token's owner (`viewer { login }`), compared with the PR author so
 * the card can say "by you", and with each reviewer so it can say "you". Absent, nothing is
 * claimed either way.
 */
export function mapPullRequestToSnapshot(
  pr: GQLPullRequest,
  rateLimit: { remaining?: number | null } | null | undefined,
  refused: readonly OptionalField[] = [],
  viewerLogin?: string,
): PRStatusSnapshot {
  const authorLogin = pr.author?.login || undefined
  // Logins are case-insensitive on GitHub; compared as such so "by you" never misses.
  const authoredByViewer =
    authorLogin && viewerLogin ? authorLogin.toLowerCase() === viewerLogin.toLowerCase() : undefined

  const rollup = pr.commits?.nodes?.[0]?.commit?.statusCheckRollup ?? null
  const checks: PRCheck[] = []
  for (const node of latestPerSlot(rollup?.contexts?.nodes ?? [])) {
    const check = mapCheck(node)
    if (check) checks.push(check)
  }

  const reviewNodes = (pr.reviews?.nodes ?? []).filter((n): n is NonNullable<typeof n> => !!n)
  const threadNodes = (pr.reviewThreads?.nodes ?? []).filter((n): n is NonNullable<typeof n> => !!n)
  const conversationNodes = (pr.comments?.nodes ?? []).filter((n): n is NonNullable<typeof n> => !!n)

  // There is no `reviewComments` connection on PullRequest: the inline count is the
  // sum of the review threads' own comment totals.
  const inline = threadNodes.reduce((sum, thread) => sum + (thread.comments?.totalCount ?? 0), 0)
  const commentCounts: PRCommentCounts = {
    inline,
    conversation: pr.comments?.totalCount ?? 0,
    reviewSummaries: reviewNodes.filter(r => (r.body || '').trim().length > 0).length,
  }

  // A Set is insertion-ordered, so it dedupes and preserves "who spoke first" at once.
  const authors = new Set<string>()
  const collect = (login: string | null | undefined): void => {
    if (login && authors.size < MAX_COMMENT_AUTHORS) authors.add(login)
  }
  for (const review of reviewNodes) collect(review.author?.login)
  for (const thread of threadNodes) {
    for (const comment of thread.comments?.nodes ?? []) collect(comment?.author?.login)
  }
  for (const comment of conversationNodes) collect(comment.author?.login)

  // Normalise to the REST-ish shapes aggregatePRStatus already knows, so the review
  // precedence rules live in exactly one place.
  const reviews: GitHubReview[] = reviewNodes.map(r => ({
    user: { login: r.author?.login || undefined },
    state: r.state || undefined,
    submitted_at: r.submittedAt || undefined,
  }))
  const comments: GitHubReviewComment[] = [
    ...threadNodes.flatMap(t => (t.comments?.nodes ?? []).map(c => ({ user: { login: c?.author?.login || undefined } }))),
    ...conversationNodes.map(c => ({ user: { login: c.author?.login || undefined } })),
  ]

  const latestFeedback = findLatestFeedback(
    [
      ...reviewNodes.map(r => ({ login: r.author?.login, at: r.submittedAt })),
      ...threadNodes.flatMap(t => (t.latestComment?.nodes ?? []).map(c => ({ login: c?.author?.login, at: c?.createdAt }))),
      ...conversationNodes.map(c => ({ login: c.author?.login, at: c.createdAt })),
    ],
    authorLogin,
  )

  // What the session's status may move on (see `status-advance.ts`): a submitted review
  // or a review-thread comment, by a human. Conversation comments are left out — a
  // deploy bot's comment, or a "thanks!", is not somebody reviewing the PR.
  const latestReview = findLatestFeedback(
    [
      ...reviewNodes.filter(r => !isBotAuthor(r.author)).map(r => ({ login: r.author?.login, at: r.submittedAt })),
      ...threadNodes.flatMap(t =>
        (t.latestComment?.nodes ?? [])
          .filter(c => !isBotAuthor(c?.author))
          .map(c => ({ login: c?.author?.login, at: c?.createdAt })),
      ),
    ],
    authorLogin,
  )

  const state = mapState(pr.state, pr.isDraft === true)
  const aggregated = aggregatePRStatus(
    {
      state: state === 'merged' || state === 'closed' ? 'closed' : 'open',
      merged: state === 'merged',
      updated_at: pr.updatedAt || undefined,
    },
    reviews,
    comments,
    authorLogin,
  )

  const mergeable = mapMergeable(pr.mergeable)

  const reviewRequestsUnavailable = refused.includes('reviewRequests') || !pr.reviewRequests
  const reviewerList = buildReviewerList(reviewNodes, reviewRequestsUnavailable ? null : pr.reviewRequests, authorLogin, viewerLogin)

  // `line ?? originalLine`: an outdated thread loses `line` but stays unresolved, and
  // still sits somewhere worth naming.
  const unresolved = threadNodes.filter(t => t.isResolved === false && typeof t.path === 'string')
  const unresolvedThreads: PRUnresolvedThread[] = unresolved.slice(0, MAX_UNRESOLVED_THREADS).map(t => {
    const line = t.line ?? t.originalLine
    return { path: t.path as string, ...(typeof line === 'number' ? { line } : {}) }
  })

  const unansweredBy = new Set<string>()
  for (const thread of unresolved) {
    const last = thread.latestComment?.nodes?.[0]?.author
    // A bot's comment waits for nobody: a review bot speaks on every push.
    if (last?.login && last.login !== authorLogin && !isBotAuthor(last)) unansweredBy.add(last.login)
  }

  // The threads the PR's author answered (#406): any comment of theirs after the first. The
  // replies read are the newest few, so the first comment is among them only on a short thread.
  const repliedThreadUrls: string[] = []
  const unreadReplyThreadUrls: string[] = []
  const author = authorLogin?.toLowerCase()
  for (const thread of threadNodes) {
    const key = discussionKey(thread.comments?.nodes?.[0]?.url)
    if (!key || !author) continue
    const replies = thread.replies?.nodes ?? []
    const total = thread.comments?.totalCount ?? 0
    const after = total <= replies.length ? replies.slice(1) : replies
    if (after.some(c => c?.author?.login?.toLowerCase() === author)) repliedThreadUrls.push(key)
    // Older replies were not read: an answer may sit among them, so it is unknown, not "no".
    else if (total - 1 > replies.length) unreadReplyThreadUrls.push(key)
  }

  const commitOids = (pr.pushed?.nodes ?? [])
    .map(n => n?.commit?.oid)
    .filter((oid): oid is string => typeof oid === 'string' && oid.length > 0)

  const diff =
    typeof pr.additions === 'number' && typeof pr.deletions === 'number' && typeof pr.changedFiles === 'number'
      ? { additions: pr.additions, deletions: pr.deletions, changedFiles: pr.changedFiles }
      : undefined

  // Trimmed, and dropped when empty: the card falls back to "Pull request #N" then.
  const title = typeof pr.title === 'string' && pr.title.trim() ? pr.title.trim() : undefined

  const preview = refused.includes('deployments')
    ? undefined
    : pickPreview(pr.commits?.nodes?.[0]?.commit?.deployments?.nodes)

  return {
    ...aggregated,
    // Backward compatible `prReviewCommentCount`: the three buckets summed, not the
    // handful of nodes the query happened to bring back.
    commentCount: commentCounts.inline + commentCounts.conversation + commentCounts.reviewSummaries,
    rateLimitRemaining: rateLimit?.remaining ?? GRAPHQL_POOL_SIZE,
    state,
    ...(mergeable === undefined ? {} : { mergeable }),
    checks,
    checksSummary: summarise(checks),
    commentCounts,
    commentAuthors: Array.from(authors),
    ...(latestFeedback ? { latestFeedback } : {}),
    ...(latestReview ? { latestReview } : {}),
    headSha: pr.headRefOid || '',
    commitOids,
    repliedThreadUrls,
    unreadReplyThreadUrls,
    ...(rollup?.state ? { rollupState: rollup.state } : {}),
    reviewerList,
    ...(reviewRequestsUnavailable ? { reviewRequestsUnavailable: true as const } : {}),
    ...(title ? { title } : {}),
    ...(authorLogin ? { author: authorLogin } : {}),
    ...(authoredByViewer === undefined ? {} : { authoredByViewer }),
    ...(pr.headRefName ? { headBranch: pr.headRefName } : {}),
    ...(pr.baseRefName ? { baseBranch: pr.baseRefName } : {}),
    ...(diff ? { diff } : {}),
    ...(preview ? { preview } : {}),
    unresolvedThreads,
    unresolvedThreadCount: unresolved.length,
    ...(unansweredBy.size > 0 ? { unansweredBy: Array.from(unansweredBy) } : {}),
    // Older threads than the newest THREADS_READ_CAP were never read: the count is a floor.
    ...(pr.reviewThreads?.pageInfo?.hasPreviousPage === true ? { unresolvedThreadCountIncomplete: true as const } : {}),
  }
}

// --- Entry point -----------------------------------------------------------

/**
 * Reads one PR. Never throws: every failure comes back as a named `PRStatusError`
 * so the card can say what is wrong instead of going quiet.
 */
async function postGraphQL(
  query: string,
  variables: Record<string, unknown>,
  owner: string,
  repo: string,
  number: number,
): Promise<
  | {
    pullRequest: GQLPullRequest
    rateLimit?: { remaining?: number | null } | null
    refused: OptionalField[]
    viewerLogin?: string
  }
  | PRStatusError
> {
  let res: Response
  try {
    res = await fetch(GITHUB_GRAPHQL_URL, {
      method: 'POST',
      headers: githubHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }),
      body: JSON.stringify({ query, variables }),
    })
  } catch (err) {
    return { error: 'network', message: `Could not reach GitHub: ${err instanceof Error ? err.message : String(err)}` }
  }

  let body: GQLResponse | null = null
  try {
    body = (await res.json()) as GQLResponse
  } catch {
    body = null
  }

  // errors[] FIRST: the interesting failures arrive with HTTP 200.
  //
  // An error confined to an optional part is set aside before anything else reads the
  // list — a FORBIDDEN on a team's review request would otherwise map to `forbidden`
  // and blank the whole card over one avatar. Set aside only while the PR itself came
  // back: with no `pullRequest` there is nothing to serve, and the error falls through
  // to its usual mapping.
  const refused = new Set<OptionalField>()
  const hasPullRequest = !!body?.data?.repository?.pullRequest
  const errors = (body?.errors ?? []).filter((e): e is NonNullable<typeof e> => {
    if (!e) return false
    const field = hasPullRequest ? OPTIONAL_FIELDS.find(name => e.path?.includes(name)) : undefined
    if (field) refused.add(field)
    return !field
  })
  if (errors.length > 0) {
    for (const err of errors) {
      const mapped = mapErrorType(err.type)
      if (mapped) return toError(mapped, err.message || mapped, res.headers)
    }
    if (!body?.data?.repository?.pullRequest) {
      return toError('network', errors[0].message || 'GitHub GraphQL returned an error', res.headers)
    }
    // Partial data with an unmapped error on some other field: the PR itself is here.
  }

  if (!res.ok) {
    const mapped = mapHttpStatus(res.status)
    return toError(mapped, body?.message || `GitHub GraphQL responded ${res.status}`, res.headers)
  }

  const pullRequest = body?.data?.repository?.pullRequest
  if (!pullRequest) {
    // No errors[], HTTP 200, and still nothing: the repo or the PR is out of reach.
    return { error: 'not-found', message: `Pull request ${owner}/${repo}#${number} was not found.` }
  }

  const viewerLogin = body?.data?.viewer?.login || undefined
  return {
    pullRequest,
    rateLimit: body?.data?.rateLimit,
    refused: Array.from(refused),
    ...(viewerLogin ? { viewerLogin } : {}),
  }
}

/**
 * Walks older pages of reviews until the connection is exhausted.
 *
 * Only reached when the first page reports `hasPreviousPage`, i.e. the PR has more
 * than 100 reviews — so the normal tick remains exactly one request, and this cost
 * is paid solely by PRs that would otherwise report the wrong verdict. Bots submit
 * a review per push, so the threshold is reachable on a long-lived PR.
 *
 * A failure here is deliberately NOT fatal: an incomplete review history still
 * yields a usable snapshot, and returning an error would blank a card over an
 * edge case. The caller keeps whatever pages were collected.
 *
 * Giving up is not free either, though — an abandoned page can drop a reviewer's
 * latest verdict, so the card would show `pending` for an approved PR. Since the
 * likeliest cause is a transient blip on one request, each page gets ONE retry
 * before the walk stops; a rate-limit or auth failure gives up immediately,
 * because retrying those is guaranteed to fail again and only burns budget.
 */
async function fetchOlderReviews(
  owner: string,
  repo: string,
  number: number,
  firstPage: GQLReviewConnection,
): Promise<GQLReviewNode[]> {
  const collected: GQLReviewNode[] = []
  let cursor = firstPage.pageInfo?.startCursor
  let hasMore = firstPage.pageInfo?.hasPreviousPage === true

  for (let page = 0; page < MAX_REVIEW_PAGES && hasMore && cursor; page += 1) {
    const variables = { owner, repo, number, before: cursor }
    let result = await postGraphQL(REVIEWS_PAGE_QUERY, variables, owner, repo, number)

    if ('error' in result && RETRYABLE_PAGE_ERRORS.has(result.error)) {
      result = await postGraphQL(REVIEWS_PAGE_QUERY, variables, owner, repo, number)
    }

    if ('error' in result) {
      console.warn(
        `[github-graphql] Review history for ${owner}/${repo}#${number} is incomplete: ` +
        `older page failed (${result.error}). The verdict is derived from the ${collected.length + 100} newest reviews.`,
      )
      break
    }

    const connection = result.pullRequest.reviews
    const nodes = (connection?.nodes ?? []).filter((n): n is GQLReviewNode => !!n)
    // Older pages go in FRONT: aggregatePRStatus relies on chronological order,
    // overwriting each reviewer's entry so the last one wins.
    collected.unshift(...nodes)

    cursor = connection?.pageInfo?.startCursor
    hasMore = connection?.pageInfo?.hasPreviousPage === true
  }

  return collected
}

/**
 * Reads the comment bodies of one PR, on demand, grouped into threads.
 *
 * The grouping itself lives in `pr-review-threads.ts` — a pure transformation, kept
 * out of here so it can be tested without a token or a `fetch`.
 *
 * Never throws, and returns the same named errors as the status read so the card can
 * reuse the labels it already has for them.
 */
export async function fetchPRCommentsGraphQL(
  owner: string,
  repo: string,
  number: number,
): Promise<PRReviewThread[] | PRStatusError> {
  const token = getGitHubToken()
  if (!token) {
    return { error: 'no-token', message: 'No GitHub token: run `gh auth login` to read pull request comments.' }
  }

  const result = await postGraphQL(PR_COMMENTS_QUERY, { owner, repo, number }, owner, repo, number)
  if ('error' in result) return result

  return groupPullRequestThreads(result.pullRequest)
}

/**
 * Reads one PR. Never throws: every failure comes back as a named `PRStatusError`
 * so the card can say what is wrong instead of going quiet.
 */
export async function fetchPRStatusGraphQL(
  owner: string,
  repo: string,
  number: number,
): Promise<PRStatusSnapshot | PRStatusError> {
  const token = getGitHubToken()
  // GraphQL has no anonymous access at all — no point spending a request to learn it.
  if (!token) {
    return { error: 'no-token', message: 'No GitHub token: run `gh auth login` to watch pull requests.' }
  }

  const result = await postGraphQL(PR_STATUS_QUERY, { owner, repo, number }, owner, repo, number)
  if ('error' in result) return result

  const { pullRequest, rateLimit, refused, viewerLogin } = result

  // Reviews decide the VERDICT, so a truncated list is not a smaller answer — it is
  // a wrong one. Everything else in the query is either a total or a bounded window.
  if (pullRequest.reviews?.pageInfo?.hasPreviousPage === true) {
    const older = await fetchOlderReviews(owner, repo, number, pullRequest.reviews)
    if (older.length > 0) {
      pullRequest.reviews = {
        ...pullRequest.reviews,
        nodes: [...older, ...(pullRequest.reviews.nodes ?? [])],
      }
    }
  }

  return mapPullRequestToSnapshot(pullRequest, rateLimit, refused, viewerLogin)
}
