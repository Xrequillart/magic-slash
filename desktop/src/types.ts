import type { ResolvedWorkflow } from './workflow/model'
import type { WorkflowOverlay, WorkflowProblem } from './workflow/overlay'

export type TerminalState = 'idle' | 'working' | 'waiting' | 'completed' | 'error'

export type AggregatedReviewStatus = 'approved' | 'changes-requested' | 'commented' | 'pending'

/** Lifecycle state of the PR itself, independent of its review status. */
export type PRState = 'open' | 'draft' | 'merged' | 'closed'

/**
 * Why the watcher could not read a PR. Returned instead of throwing into the void,
 * so the card can name the failure and its fix rather than staying mute.
 *
 * `no-token` is now reachable where it never was: GraphQL has no anonymous access,
 * whereas the old REST path silently degraded to unauthenticated requests.
 */
export type PRWatchError = 'no-token' | 'not-found' | 'forbidden' | 'rate-limited' | 'network'

export interface PRChecksSummary {
  total: number
  passed: number
  failed: number
  running: number
  skipped: number
}

export interface PRCommentCounts {
  /** Comments attached to a diff line, via review threads. */
  inline: number
  /** The PR conversation — where Greptile and Claude Code post most of the time. */
  conversation: number
  /** Non-empty bodies of the reviews themselves. */
  reviewSummaries: number
}

/**
 * One comment on a pull request, as the card lists it behind the comments fold.
 *
 * Deliberately NOT part of `PRStatusSnapshot`, and never written to
 * `RepositoryMetadata`: that object is copied into the `agents` jsonb on every poll,
 * and comment bodies are one or two orders of magnitude larger than the counts it
 * carries today — the same reasoning that already keeps check URLs out of it (see
 * the note above `checkList` in the watcher). These are fetched on demand when
 * somebody opens the fold, held in renderer memory, and dropped with the card.
 */
export interface PRComment {
  /**
   * GraphQL node id — stable, and the fallback React key. The fold keys its rows on
   * `PRReviewThread.id`, not on this: a row is a thread now, not a comment.
   */
  id: string
  /** Which of the three connections it came from; the thread carries the same value. */
  kind: 'inline' | 'conversation' | 'review'
  author: string
  /**
   * The author's GitHub avatar, for the review-comment cards. Absent when GitHub sends
   * none (a deleted "ghost" account): the card draws initials then.
   */
  avatarUrl?: string
  /**
   * The MARKDOWN SOURCE (`body`), not GitHub's flattening of it.
   *
   * It used to be `bodyText`, on the grounds that a markdown pipeline was not the sidebar
   * card's business. The panel is that pipeline, and it changes which of the two fields is
   * lossy for us: Greptile and Claude Code bodies are mostly headings, fenced code and
   * tables, and `bodyText` hands those over as one run of prose with the fences gone —
   * unrenderable, and unrecoverable. The card is unharmed either way: it renders no body
   * at all, only the author, the location and the counts.
   */
  body: string
  /** ISO-8601 as GitHub returns it; the card turns it into "2 h ago". */
  createdAt: string
  /** Permalink to the comment itself, not to the PR. */
  url: string
  /** Reviews only: the verdict the body was submitted with. */
  reviewState?: string
  /**
   * Inline only: the review this comment was submitted with, when GitHub attaches
   * one. Carried rather than dropped because a thread's replies come back with the
   * review that batched them, and that is what lets a panel say "part of alice's
   * changes-requested pass" without a second query.
   */
  reviewId?: string
}

/**
 * One conversation on a pull request — the unit the card lists.
 *
 * A thread, not a comment, because a reply is not a sibling of the comment it
 * answers: the sidebar is 500 px wide, so the card is where you SCAN, one row per
 * exchange. GitHub's `reviewThreads` already groups the inline ones; the two
 * connections that have no notion of a thread (the PR conversation, and the review
 * summaries) become singletons here, so the renderer has one shape to walk rather
 * than three.
 *
 * Same lifetime as `PRComment`: fetched when somebody opens the fold, never
 * persisted, dropped with the card.
 */
export interface PRReviewThread {
  /**
   * The React key of the fold's list, so it has to be stable AND unique: the
   * GraphQL thread id for `inline`, and the underlying comment's or review's own
   * id for the `conversation` / `review` singletons, which have no thread of their
   * own to be identified by.
   */
  id: string
  /** Which connection it came from; the card distinguishes inline from the rest. */
  kind: 'inline' | 'conversation' | 'review'
  /** What opened the exchange — the comment the row is labelled with. */
  root: PRComment
  /**
   * The answers, oldest first, capped by `MAX_COMMENTS_PER_THREAD`. Always empty on
   * a singleton. The row shows `replyCount`, not this length.
   */
  replies: PRComment[]
  /**
   * How many replies GitHub reported, which is NOT `replies.length`: two separate
   * truncations sit between the API and the row — `comments(last:20)` in the query
   * and `MAX_COMMENTS_PER_THREAD` after it — and a row saying "3 replies" over a
   * list of two is the honest reading, whereas counting what survived would hide
   * that anything was cut. Taken from the connection's `totalCount`, so it stays
   * exact past twenty. Excludes nothing: a reply with an empty body is not listed
   * but is still a reply.
   */
  replyCount: number
  /** Inline only: where in the diff the thread hangs. */
  path?: string
  /**
   * Inline only. GitHub returns `line` as null once a thread is `outdated`, so this
   * falls back to `originalLine` — the line it was written against — rather than
   * leaving the row with a bare filename.
   *
   * A HEADING number and nothing more, for the card's `file:line` and the panel's: being
   * a fallback chain is exactly what stops it saying which file it counts in, so nothing
   * that has to place a position inside a diff may read it. `CommentAnchor` in
   * `utils/diffHunk` does not declare it, which is what keeps that true.
   */
  line?: number
  /**
   * Inline only, and RAW: the numbering the thread's own `diffHunk` is written in.
   *
   * `line` above is already a fallback chain, which is what the card wants and what the
   * panel must not be given. Highlighting the commented range inside a hunk needs to know
   * which numbering the range is in, and `line` no longer says — it may hold an
   * `originalLine` that means a position in the file BEFORE the change. So the four
   * numbers travel unmerged.
   *
   * The hunk is a frozen excerpt, captured when the comment was written and never
   * rewritten, so it is this pair — not `line` / `startLine`, which follow the file as it
   * stands now — that indexes into it, on BOTH sides. `diffSide` answers a different
   * question, and `utils/diffHunk` uses it for that question alone: which COLUMN of the
   * excerpt to match the range against.
   *
   * `startLine` / `originalStartLine` are the head of a multi-line comment's range and
   * are absent on the ordinary single-line one, where the range is just the foot.
   * `startLine` rides along for the card's sake, like `line`, and is read by nothing that
   * draws a hunk.
   */
  originalLine?: number
  startLine?: number
  originalStartLine?: number
  /**
   * Inline only: which COLUMN of the diff the thread hangs on — `RIGHT` for the file
   * after the change, `LEFT` for the file before it. It does NOT say which of the two
   * numberings above to count in; that is settled independently, and always in favour of
   * the capture-time pair. Kept as GitHub's own string rather than narrowed to a union,
   * because it is read through one comparison in `utils/diffHunk` and a narrowing here
   * would only move the "GitHub answered something else" case from that comparison to a
   * cast.
   */
  diffSide?: string
  /**
   * Inline only: the unified-diff excerpt the thread was written against, exactly as
   * GitHub captured it — `@@` header included, `+`/`-`/space prefixes intact.
   *
   * Here, beside the location fields it belongs with, even though GitHub reports it one
   * level DOWN: `PullRequestReviewThread` has no such field, and asking for one there is
   * a schema error that costs the entire query (see `PR_COMMENTS_QUERY`), so it can only
   * be fetched per comment. `groupPullRequestThreads` lifts the root's onto the thread
   * and drops the rest — every comment carries the same excerpt, so keeping one per
   * comment would ship the same string twenty times through IPC and into the store for
   * the nineteen copies nobody reads.
   *
   * Parsed at render time by `utils/diffHunk`, never at fetch time: it is text, the
   * parse is cheap, and keeping it raw means the panel can change how it draws a hunk
   * without a round trip through the main process.
   */
  diffHunk?: string
  /**
   * Inline only in practice: GitHub tracks no state for a conversation comment or a
   * review summary, so a singleton is always `open` and the card reads this on
   * inline rows alone. `resolved` wins over `outdated` — a settled thread is settled
   * whether or not the diff moved under it, and it is the more final of the two.
   */
  state: 'open' | 'resolved' | 'outdated'
  /**
   * ISO-8601 of the newest comment in the thread. NOT what the list is sorted on — that
   * is `root.createdAt`, so a thread keeps its place when it is answered — but kept as
   * the last-activity stamp for whatever wants to say "quiet since Tuesday".
   */
  updatedAt: string
}

/**
 * Every field is optional and every reader must tolerate its absence: this object is
 * persisted inside the `agents.metadata` jsonb and spread back verbatim, so rows
 * written by older versions carry none of the fields below `prClosed`.
 */
export interface RepositoryMetadata {
  prUrl?: string
  prReviewStatus?: AggregatedReviewStatus
  /** Kept for backward compatibility — sum of the three PRCommentCounts buckets. */
  prReviewCommentCount?: number
  prReviewers?: string[]
  prReviewUpdatedAt?: number
  prMerged?: boolean
  prClosed?: boolean
  prState?: PRState
  prChecks?: PRChecksSummary
  /**
   * Every check on the head commit — name and state, no run URLs — sorted
   * worst-first and capped, so the card can list them rather than only count them.
   * `prChecks.total` stays the authority on how many there really are.
   */
  prCheckList?: PRCheck[]
  /** Legacy: running names only, capped at 5. Superseded by `prCheckList`. */
  prRunningChecks?: string[]
  /** Legacy: failing names only, capped at 5. Superseded by `prCheckList`. */
  prFailedChecks?: string[]
  prCommentCounts?: PRCommentCounts
  /** Deduped logins, capped at 8. */
  prCommentAuthors?: string[]
  /** Absent while GitHub still reports UNKNOWN — render "unknown", never "conflicts". */
  prMergeable?: boolean
  prWatchError?: PRWatchError
  /** Epoch ms of the last read, successful or not: a failed read stamps it too. */
  prLastCheckedAt?: number
  /**
   * Epoch ms of the last SUCCESSFUL read — what the data on the card dates from. Never
   * written by a failed read, unlike `prLastCheckedAt`. Absent on rows from older versions.
   */
  prLastSuccessAt?: number
  /**
   * Epoch ms of the newest review or comment by someone other than the author, as
   * of the last persisted read; 0 when there was none. The watcher's durable
   * baseline for "is this feedback new", so a review that landed while the app
   * was closed is still announced at the next launch. Absent means never
   * recorded (a row from an older version), which announces nothing.
   */
  prLastFeedbackAt?: number
  /**
   * Everyone with a say on the PR, the author excluded: the latest verdict of each
   * reviewer who has reviewed, plus each pending review request. Also the watcher's
   * baseline for "a review was requested" (see `status-advance.ts`), so a row without
   * it — written by an older version — announces no request at all.
   */
  prReviewerList?: PRReviewer[]
  /** The PR's title, as the card's header names it. Absent on rows from older versions. */
  prTitle?: string
  /** Who opened the PR — the card's meta line says "by {author}". Absent on rows from older versions. */
  prAuthor?: string
  /** Whether the token's owner opened it — then the meta line says "by you". Absent when unknown. */
  prAuthoredByViewer?: boolean
  /**
   * When /magic:review last started on this PR (epoch ms), stamped by the `/metadata` route.
   * The reviewer column opens on the latest, and a verdict older than it is a previous round's.
   */
  reviewStartedAt?: number
  /**
   * What /magic:review understood of this PR: its ticket and what was asked of it, then how the
   * code answers. Read from the file the skill writes (main/store/review-file.ts). Absent until
   * then, and dropped with the entry when the repository moves to another PR.
   */
  review?: PrReviewSheet
  /** The branch the PR merges from, and the one it merges into. Absent on rows from older versions. */
  prHeadBranch?: string
  prBaseBranch?: string
  /** Lines added and removed, and files touched. Absent on rows from older versions. */
  prDiff?: PRDiffSize
  /** The head commit's preview deployment, when one was published. Absent when none. */
  prPreview?: PRPreview
  /** Unresolved review threads, `file:line`, capped at 20 — `prUnresolvedThreadCount` is the real count. */
  prUnresolvedThreads?: PRUnresolvedThread[]
  prUnresolvedThreadCount?: number
  /**
   * Set when the PR has older review threads than the ones read: `prUnresolvedThreadCount`
   * is then a floor, not the count, and the card says "N+". Absent when every thread was
   * read, and on rows from older versions (which fall back on the count reaching the cap).
   */
  prUnresolvedThreadCountIncomplete?: true
  /**
   * Reviewer sessions only (#406): the PR's head commit as of the last read. What the column
   * compares the review's `result.headSha` with, and the baseline that announces a push once.
   */
  prHeadSha?: string
  /**
   * Reviewer sessions only, while the PR's head is past the commit the review read (#406):
   * `from` is that commit, `count` how many commits were pushed since. No `count` means it is
   * unknown (a force-push, or more than 100 commits): the column never shows a wrong number.
   */
  prPushSinceReview?: { from: string; count?: number }
  /**
   * Reviewer sessions only (#406): the links of the review's posted comments whose thread the
   * PR's author replied to. Only these links, never the threads or commits read.
   */
  prRepliedUrls?: string[]
  /**
   * Reviewer sessions only (#406): the links of posted comments whose thread has more replies
   * than were read, with no answer among those read. Neither "replied" nor "no reply".
   */
  prReplyUnknownUrls?: string[]
}

/** How the code answers one requirement, once /magic:review has checked it. */
export type PrReviewVerdict = 'implemented' | 'partly' | 'missing' | 'unknown'

export interface PrReviewRequirement {
  text: string
  /** Absent until the code has been checked. */
  verdict?: PrReviewVerdict
  /** Where it is implemented, what is missing, or why it cannot be told. */
  detail?: string
}

/** The ticket a reviewed PR delivers, as its tracker spells it. */
export interface PrReviewTicket {
  id: string
  title: string
  description?: string
  status?: string
  /** http(s) only: it is opened in the browser. */
  url?: string
}

export interface PrReviewSheet {
  /** Where the requirements come from: the ticket (or its spec), or the PR's own claims. */
  source: 'ticket' | 'pr'
  ticket?: PrReviewTicket
  requirements: PrReviewRequirement[]
  /** Claude's review of the PR: its draft, then what was posted (#349). Absent until drafted. */
  result?: PrReviewResult
  /** Epoch ms, stamped by the app: verdicts older than `reviewStartedAt` are a previous round's. */
  receivedAt: number
}

/** The event a review is submitted with, as references/posting.md §2 picks it. */
export type PrReviewEvent = 'approve' | 'request-changes' | 'comment'

/** The skill's own labels (references/analysis.md §5), most important first. */
export type PrReviewCommentLabel = 'to-address' | 'minor' | 'question' | 'nit' | 'general'

export interface PrReviewComment {
  label: PrReviewCommentLabel
  /** What a minor comment is about, e.g. "tests". */
  kind?: string
  /** Absent for a comment about the whole PR. */
  path?: string
  /** Only beside `path`; absent for a comment about the whole file. */
  line?: number
  text: string
  /** Only once posted: whether this comment went out. */
  posted?: boolean
  /** The comment on GitHub, http(s), only when posted. */
  url?: string
}

export interface PrReviewResult {
  /** `draft` while Claude asks what to post, then `posted` or `not-posted` (declined or failed). */
  state: 'draft' | 'posted' | 'not-posted'
  /** Proposed in a draft, sent when posted; absent when nothing was posted. */
  verdict?: PrReviewEvent
  /** Out of 10; absent when `review.confidenceScore` is off. */
  confidence?: number
  /**
   * The PR's head commit this review read, 40 lower-case hex characters (#406). Compared with the
   * PR's head to offer a new review once the author pushes; absent from older sheets, which then
   * never offer one.
   */
  headSha?: string
  /** Most important first. */
  comments: PrReviewComment[]
}

/**
 * One CI check or commit status attached to the PR head commit.
 *
 * `queued` is a FLAG beside `state`, not a fifth state: every reader that buckets
 * checks (the summary counts, the watcher's worst-first order, the iOS decoder of
 * `prCheckList`) knows exactly four states, and a queued check IS running as far as
 * all of them are concerned. Only the card cares about the difference — it says
 * "queued m:ss" instead of a running duration.
 */
export interface PRCheck {
  name: string
  state: 'running' | 'passed' | 'failed' | 'skipped'
  url?: string
  /** Waiting for a runner: `state` is `running`, and `startedAt` is when it was queued. */
  queued?: true
  /**
   * ISO-8601. When the run started — or, while `queued`, when it was queued. On a
   * commit status (StatusContext) only while it is pending: GitHub dates a status by
   * its LAST update, so a finished one has no honest start to give.
   */
  startedAt?: string
  /** ISO-8601. When the run finished; absent while it runs and on commit statuses. */
  completedAt?: string
}

/** One reviewer's standing on a PR: their latest submitted verdict, or `pending` while a review is requested of them. */
export type PRReviewerVerdict = 'approved' | 'changes_requested' | 'commented' | 'pending'

export interface PRReviewer {
  /** A user or bot login, or a team's slug for a review requested from a team. */
  login: string
  /** The token's owner: the card says "you", and a reviewer session reads its own verdict here. */
  isViewer?: true
  /** Absent for a team, and for a payload that did not carry it. */
  avatarUrl?: string
  verdict: PRReviewerVerdict
  /**
   * ISO-8601 of the review `verdict` comes from. Absent on a `pending` entry (nothing
   * submitted since the request) and on rows written by older versions. What tells a
   * verdict submitted since the last read from an old one that only re-surfaced because
   * the pending request hiding it went away (see `status-advance.ts`).
   */
  submittedAt?: string
}

export interface PRDiffSize {
  additions: number
  deletions: number
  changedFiles: number
}

/**
 * The head commit's preview deployment. `url` is only ever a deployment's own
 * `environmentUrl`, filtered against the console / dashboard hosts — never a commit
 * status's `targetUrl`, which is a build log (see skills/magic-pr/references/preview-url.md).
 */
export interface PRPreview {
  state: 'ready' | 'deploying' | 'failed'
  url?: string
}

/** Where an unresolved review thread sits. `line` is absent on a file-level comment. */
export interface PRUnresolvedThread {
  path: string
  line?: number
}

export interface AggregatedPRStatus {
  status: AggregatedReviewStatus
  commentCount: number
  reviewers: string[]
  merged: boolean
  closed: boolean
  updatedAt: number
}

export interface PRStatusSnapshot extends AggregatedPRStatus {
  /** Remaining GraphQL budget (points/hour), NOT the REST header pool. */
  rateLimitRemaining: number
  /** `draft` is one of the states here, not a separate flag. */
  state: PRState
  /** `undefined` while GitHub computes it asynchronously (UNKNOWN). */
  mergeable?: boolean
  checks: PRCheck[]
  checksSummary: PRChecksSummary
  commentCounts: PRCommentCounts
  commentAuthors: string[]
  /**
   * The newest review or comment by someone other than the PR author, epoch ms and
   * login. Absent when nobody else has said anything yet.
   */
  latestFeedback?: { at: number; author: string }
  /**
   * The newest submitted review or review-thread comment by a human other than the PR
   * author — bots (`__typename` Bot, or a `[bot]` login) and conversation comments left
   * out. What may move the session to `in review`; `latestFeedback` stays what notifies.
   */
  latestReview?: { at: number; author: string }
  headSha: string
  /**
   * The oids of the PR's newest commits (up to 100), oldest first: how far a reviewer's review
   * is behind (#406). Never persisted: the watcher keeps only the count it derives.
   */
  commitOids?: string[]
  /**
   * The `discussion_r{id}` keys of the threads read that the PR's author replied to (#406): any
   * comment of theirs after the first.
   */
  repliedThreadUrls?: string[]
  /**
   * The `discussion_r{id}` keys of the threads with more replies than were read and no answer
   * from the author among them (#406): whether the author replied is unknown there.
   */
  unreadReplyThreadUrls?: string[]
  /** Rollup state, part of the cache key: a check flipping green need not move updatedAt. */
  rollupState?: string
  /** Reviewers with their verdict, pending requests included, the author excluded. */
  reviewerList: PRReviewer[]
  /**
   * Set when GitHub refused the `reviewRequests` part of the read (a token without
   * `read:org` cannot see a team request): the pending entries of `reviewerList` are
   * then unknown, not absent, and must not be read as "every request was withdrawn".
   */
  reviewRequestsUnavailable?: true
  /** The PR's title. Absent when GitHub gave none. */
  title?: string
  /** The PR author's login. Absent when GitHub gave none (a deleted account). */
  author?: string
  /** Whether the token's owner (`viewer`) is the author. Absent when either login is unknown. */
  authoredByViewer?: boolean
  headBranch?: string
  baseBranch?: string
  diff?: PRDiffSize
  preview?: PRPreview
  /** Capped at 20, in GitHub's order. */
  unresolvedThreads: PRUnresolvedThread[]
  /** Unresolved among the threads read (the newest 50), which is the real count on any PR short of 50 threads. */
  unresolvedThreadCount: number
  /** Set when GitHub has older threads than the ones read: `unresolvedThreadCount` is a floor then. */
  unresolvedThreadCountIncomplete?: true
  /**
   * Whose comment is the last word on an unresolved thread, the PR author excluded: the
   * people waiting for an answer. A thread the author replied to is not here, even open.
   */
  unansweredBy?: string[]
}

/**
 * How many review threads the status read takes — the newest ones. Here rather than in
 * `main/github-graphql.ts`, which re-exports it, because the card needs it too and the
 * renderer cannot import a module that pulls in `child_process`: an unresolved count
 * that reaches the cap may be short of the real one, and the card says "50+".
 */
export const THREADS_READ_CAP = 50

/**
 * The `discussion_r{id}` fragment of a review comment's link, or undefined: what ties a thread
 * read by the watcher to a comment the review sheet says was posted (#406). The whole URL is
 * not compared, since GitHub spells the PR's path differently across its APIs. Here, beside
 * `THREADS_READ_CAP`, because the reviewer column needs it too.
 */
export function discussionKey(url: string | null | undefined): string | undefined {
  return typeof url === 'string' ? /#(discussion_r\d+)$/.exec(url)?.[1] : undefined
}

/** A posted comment GitHub put in a thread: the only kind a reply can be read on (#406). */
export function inThread(url: string | null | undefined): url is string {
  return discussionKey(url) !== undefined
}

export interface PRStatusError {
  error: PRWatchError
  message: string
  /** Epoch ms before which the caller should not retry (Retry-After / X-RateLimit-Reset). */
  retryAtMs?: number
}

/**
 * What a write on a review thread answers — `prWatcher:replyThread` and
 * `prWatcher:resolveThread`. Success only once GitHub has confirmed the change in its
 * own payload; anything else is a `PRStatusError`, and the caller leaves the thread as
 * it was. `commentId` is the new reply's node id, on a reply only.
 */
export type PRThreadMutationResult = { ok: true; commentId?: string } | PRStatusError

/**
 * A GitHub review thread's node id, and nothing else: no space, no quote, no newline.
 * One pattern for both sides of the bridge: the IPC refuses anything else, and the
 * renderer never types a `/magic:resolve` command the IPC would refuse.
 */
export const REVIEW_THREAD_ID = /^PRRT_[A-Za-z0-9_-]+$/

/**
 * Generic in the success arm, so the same guard serves every GitHub read that can
 * come back as a named failure — the status snapshot, and the on-demand comment
 * list. `'error' in result` is false for an array, so widening it costs nothing.
 */
export function isPRStatusError<T extends object>(
  result: T | PRStatusError
): result is PRStatusError {
  return 'error' in result
}

/**
 * One OPEN GitHub issue, as the Tasks page lists it.
 *
 * Deliberately thin: the page shows a row, not a ticket. Every field kept here
 * crosses IPC for all fifty issues of every repository on every reload, so what
 * only the DETAIL panel needs — the body, the state, the assignees, the comment
 * count — is not here: it is read one issue at a time by `tasks:getIssueDetail`
 * into a `TaskIssueDetail`, when someone actually opens that issue.
 */
export interface TaskIssue {
  number: number
  title: string
  url: string
  /** When the issue was OPENED, ISO-8601 as GitHub returns it; the rows are sorted on it, newest first. */
  createdAt: string
  /**
   * When the issue was CLOSED, ISO-8601, and by its presence the fact that it was.
   *
   * Absent on every open issue, which is the overwhelming majority of this list and the
   * only thing it held before the board grew a Done column. The read asks for it on a
   * second connection and keeps only what closed inside `CLOSED_WINDOW_DAYS` (see
   * `main/github-issues.ts`), so a closed issue here is a recent one — a GitHub
   * repository has no Done column of its own, and every issue it ever closed is not an
   * answer to "what did we just finish".
   *
   * The board reads its PRESENCE and nothing else: a GitHub issue is done because it is
   * closed, where a Jira ticket is done because its status category says so.
   */
  closedAt?: string
  /** The login that opened the issue. Absent when GitHub reports no author (deleted account). */
  author?: string
  /** Label names only, in GitHub's own order. Capped by the query at 5. */
  labels: string[]
  /**
   * The issue this one is a sub-issue of, when GitHub reports one. Absent for a
   * top-level issue.
   *
   * `url` is what makes the parent reachable rather than merely named, and it is
   * optional for the reason the mapper gives: a parent GitHub reports without one
   * is still a parent worth showing, just not one worth clicking.
   */
  parent?: { number: number; title: string; url?: string }
  /** Set only when this issue HAS sub-issues; `total` is never 0 here. */
  subIssues?: { total: number; completed: number }
}

/**
 * The rest of ONE issue, read on demand when the detail panel opens on it.
 *
 * Split from `TaskIssue` rather than folded into it because the two reads have
 * opposite lifetimes — the same trade-off `PR_COMMENTS_QUERY` makes next door.
 * The list is read for every GitHub-tracked repository on every page open, fifty
 * issues at a time; this is read once, for the single issue on screen. A body of
 * a few kilobytes is nothing on its own and is hundreds of kilobytes per reload
 * when it rides along with the list.
 *
 * Carries no `number`, `title` or `url`: the panel already holds the `TaskIssue`
 * it was opened on, and a second copy of those fields could only disagree with it.
 */
export interface TaskIssueDetail {
  /** The issue body, GitHub-flavoured markdown. `''` when the issue has none. */
  body: string
  /**
   * Asked for even though `OPEN_ISSUES_QUERY` filters on `states: OPEN`: this read
   * happens later, by number, and an issue closed in the meantime must not go on
   * calling itself open in the panel that just fetched it.
   */
  state: 'OPEN' | 'CLOSED'
  /**
   * Assignee logins only — no avatars. The renderer's CSP is `default-src 'self'`
   * with no `img-src`, so a remote avatar could only be fetched and blocked.
   */
  assignees: string[]
  /**
   * How many comments the issue HAS — `totalCount`, never `comments.length`.
   *
   * The two differ exactly when the thread outran the page `ISSUE_DETAIL_QUERY`
   * asks for, which is what lets the panel say "47 comments" in the byline and
   * "showing the last 50" over the thread rather than presenting a page as the
   * whole conversation. Jira's half says the same thing through the inverse
   * arrangement — see `JiraTaskIssueDetail.commentTotal`, which is absent when
   * nothing was cut.
   */
  commentCount: number
  /**
   * The issue's comments, oldest first.
   *
   * They ride along in the detail read (see `ISSUE_DETAIL_QUERY`) for the reason
   * Jira's do: the panel already makes that request, and the bodies cost one field
   * on a query made once per opened issue rather than a second round trip. This
   * used to be a count alone, and the panel sent the reader to github.com to read
   * a conversation the app was already one field away from having.
   *
   * The TAIL of the thread when it is longer than the page: a discussion is read
   * for where it got to, and the first fifty comments of a hundred-comment issue
   * are the half that is no longer being talked about.
   */
  comments: TicketComment[]
}

/**
 * Jira's own three-way grouping of statuses, and the ONLY status value this app
 * branches on.
 *
 * Every Atlassian site renames its statuses — "To Do" is "Backlog" here, "À faire"
 * there, "Ready" somewhere else — but the CATEGORY behind them is fixed by Jira and
 * cannot be renamed. `new` is the To Do column, `indeterminate` is everything in
 * flight, `done` is finished. Reading the status NAME to decide anything would work
 * on our own site and quietly show the wrong column on everybody else's.
 *
 * The name is still carried alongside (see `JiraTaskIssue.statusName`) — for
 * DISPLAY, because the word the reader knows their board by is the site's, not ours.
 */
export type JiraStatusCategory = 'new' | 'indeterminate' | 'done'

/**
 * Where a ticket sits on Jira's priority scale, and the ONLY priority value this
 * app branches on.
 *
 * `JiraStatusCategory`'s arrangement, for the same reason: a site renames its
 * priorities ("Blocker", "P1", "Urgent", "Élevée") and can define its own, so the
 * word cannot be branched on — but the ORDER is a scale, and a five-step scale is
 * what a colour and an arrow can be read off.
 *
 * `unknown` is the honest answer for a priority this app cannot place: a custom
 * scheme, a site in a language the reader below does not know. It renders in the
 * neutral tier WITH ITS NAME, which is strictly more than the nothing the field
 * showed before — never as "Medium", which would be a guess presented as a fact.
 */
export type JiraPriorityLevel = 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'unknown'

/**
 * A ticket's priority, as both surfaces that show it need it.
 *
 * The pair `JiraTaskIssue.statusName` / `statusCategory` already is, in one object
 * because — unlike the status — the whole thing is optional: a project can have the
 * priority field switched off, and half a priority (a level with no name, a name
 * with no level) is not a state any renderer here should have to think about.
 *
 * No `iconUrl`, though Jira sends one on every priority. The renderer's CSP is
 * `img-src 'self' data:`, so Atlassian's own icon could only be fetched and blocked
 * — which is why the arrow beside the name is drawn locally from `level`.
 */
export interface JiraPriority {
  /** The priority name as THIS site spells it. Display only — never branched on. */
  name: string
  /** What the badge colours and points on. See `JiraPriorityLevel`. */
  level: JiraPriorityLevel
}

/**
 * The epic a Jira ticket hangs off, as both surfaces that show it need it.
 *
 * `JiraPriority`'s arrangement — the whole thing is optional, because a ticket
 * legitimately belongs to no epic and half an epic (a colour with no title) is not
 * a state any renderer here should have to think about.
 *
 * WHAT COUNTS AS ONE. Jira's `parent` field is not "the epic": on a sub-task it is
 * the story above it, which is a different fact and would put a story's title in a
 * badge that says epic. `readEpic` therefore keeps a parent only at hierarchy level
 * 1 or above, which is where Jira puts epics on every site regardless of what its
 * issue types are called.
 *
 * NO STATUS AND NO PRIORITY, though `parent` carries both. The badge names the epic
 * and nothing else — a second status pill beside the ticket's own would be two
 * statuses on one row with nothing saying which belongs to what.
 */
export interface JiraEpic {
  /** The epic's own issue key — `PROJ-42`. The identity, and what the epic filter groups on. */
  key: string
  /** The epic's summary, as the badge prints it. Falls back to the key when Jira sends none. */
  title: string
  /**
   * `https://acme.atlassian.net/browse/PROJ-42`, or `''` when no site could be
   * resolved — `JiraTaskIssue.url`'s rule, on the epic instead of the ticket.
   */
  url: string
  /**
   * The epic's colour as a hex string, when this site records one.
   *
   * A HEX and not Jira's own token, because the token is unrenderable on its own:
   * a site answers either a name (`green`) or a legacy swatch id (`ghx-label-6`)
   * depending on which colour field it has, and the renderer would have to learn
   * both. `sprint-issues.ts` resolves both into one hex, so the badge draws a dot
   * exactly as the repository dot beside it does.
   *
   * ABSENT rather than a default when the site records none — an epic whose colour
   * was never set, or a project with no colour field at all. The badge then draws
   * no dot rather than an invented colour, which is the same rule `priority`
   * follows one field along.
   */
  color?: string
}

/**
 * One ticket of a Jira project's ACTIVE SPRINT, as the Tasks page lists it.
 *
 * The Jira counterpart of `TaskIssue`, and deliberately NOT the same interface: a
 * Jira ticket has no number (its identity is the key, `PROJ-123`), no labels the
 * page shows, and no sub-issue hierarchy — while it has a status, which a GitHub
 * issue on this page never does because the list only ever holds open ones.
 *
 * Thin for the same reason `TaskIssue` is: this crosses IPC for every ticket of
 * every Jira-tracked repository on every reload. No description, no assignee, no
 * story points, no avatar.
 */
export interface JiraTaskIssue {
  /**
   * The issue key — `PROJ-123`. The identity, where a GitHub issue has a number,
   * and also the value `/magic:start` writes into `agents.ticket_id`, which is what
   * lets the page tell that an agent is already on this ticket.
   */
  key: string
  title: string
  /** `https://acme.atlassian.net/browse/PROJ-123`, or `''` when no site could be resolved. */
  url: string
  /** When the ticket was CREATED, ISO-8601 as Jira returns it; the rows are sorted on it. */
  createdAt: string
  /** The status name as THIS site spells it. Display only — never branched on. */
  statusName: string
  /** What the page actually decides on. See `JiraStatusCategory`. */
  statusCategory: JiraStatusCategory
  /**
   * Who the ticket is reported by — the row's counterpart to `TaskIssue.author`.
   *
   * Jira's `reporter` with its `creator` as the fallback, resolved in the main
   * process (see `readReporter` in `main/jira/sprint-issues.ts`). The two are
   * different fields: `creator` is who pressed the button and cannot be changed,
   * `reporter` is who the ticket is FOR and is what every Jira surface shows. A
   * ticket filed on somebody's behalf names them in `reporter` and the filer in
   * `creator`, so preferring `reporter` puts the same name on the row that the
   * reader sees in Jira itself.
   *
   * A DISPLAY NAME, never an avatar: the renderer's CSP is `img-src 'self' data:`,
   * so an `avatarUrls` entry could only be fetched and blocked. Absent when Jira
   * reports neither person — an anonymous or bot-created ticket, or a site whose
   * privacy settings withhold both.
   */
  reporter?: string
  /**
   * How urgent the ticket is, when the project records it at all.
   *
   * ABSENT rather than a default when Jira sends none: the priority field can be
   * removed from a project's screens entirely, and a row that then showed "Medium"
   * would be inventing a fact about a ticket that has none. The GitHub half of this
   * page has no counterpart — an issue has labels and nothing else — which is why
   * this is the one field on the row with no twin next door.
   */
  priority?: JiraPriority
  /**
   * The epic this ticket belongs to, when it belongs to one.
   *
   * On the ROW rather than only on the detail page, because it answers the question
   * a sprint list is actually scanned with — which piece of work is this part of —
   * and because the page's epic filter is built from it (see `taskFilterEpics`).
   * Absent for a ticket with no parent, one whose parent is a story rather than an
   * epic, and one read before this field was asked for; see `JiraEpic`.
   */
  epic?: JiraEpic
  /**
   * Label names, in Jira's own order. Empty when the ticket has none.
   *
   * `TaskIssue.labels`' twin, and shown by the same `Status` on the row, so a
   * mixed page reads as one list rather than two conventions. Uncapped where the
   * GitHub query caps at 5: Jira returns the whole array in the field it was already
   * asked for, so there is no page budget to spend by keeping them all.
   */
  labels: string[]
}

/**
 * One comment on a ticket, as the detail page renders it — from EITHER tracker.
 *
 * One interface and not two, unlike every other pair on this page. `JiraTaskIssue`
 * and `TaskIssue` are deliberately separate because a Jira ticket and a GitHub issue
 * disagree about what a ticket IS — a key against a number, a status against a set
 * of labels. A comment is the one thing the two trackers genuinely model alike:
 * somebody, at a time, wrote some markdown, and possibly edited it since. Splitting
 * it would buy two identical shapes and force `CommentCard` to take a union it would
 * then have to narrow for no reason.
 *
 * Both are read WITH the ticket rather than by a call of their own — `fields=comment`
 * on Jira's one-ticket read, `comments(last:)` on `ISSUE_DETAIL_QUERY` — so the panel
 * costs one round trip per tracker instead of two. Neither read is made until somebody
 * opens a ticket; see `TaskIssueDetail` and `JiraTaskIssueDetail` for why.
 *
 * No avatars, for `JiraTaskIssue.reporter`'s reason: the CSP would block them.
 */
export interface TicketComment {
  /** The tracker's own comment id — Jira's string, GitHub's node id. The React key, and nothing else. */
  id: string
  /**
   * Who wrote it: a display name on Jira, a bare login on GitHub.
   *
   * `''` when the tracker reports nobody, and the panel then omits the byline. Both
   * have that case and they are different cases — an app posting through Jira's API,
   * a GitHub account since deleted — but neither has a name to print, which is the
   * only thing this field is for.
   *
   * NOT prefixed with `@` on the GitHub side, though the issue's own byline is. The
   * prefix is added where it is rendered, so this stays the login itself.
   */
  author: string
  /** When it was posted, ISO-8601 as the tracker returns it. `''` when absent. */
  createdAt: string
  /**
   * When it was last edited, when that differs from `createdAt`. Absent otherwise.
   *
   * A comment somebody rewrote after the fact is a different thing from the one
   * that was posted, and the panel marks it — silently showing the new text under
   * the original timestamp is the one reading that is actually wrong.
   */
  updatedAt?: string
  /**
   * The comment body as markdown. `''` for an empty comment.
   *
   * Already markdown on GitHub, which authors in it; converted from Atlassian
   * Document Format by the same `adfToMarkdown` the description goes through on
   * Jira. Either way the panel renders it with one `MarkdownView`.
   */
  body: string
}

/**
 * The rest of ONE Jira ticket, read on demand when the detail panel opens on it.
 *
 * The Jira counterpart of `TaskIssueDetail`, and split from `JiraTaskIssue` for
 * exactly its reason: the list is read for every Jira-tracked repository on every
 * page open, fifty tickets at a time, while this is read once for the single ticket
 * on screen. A description is a few kilobytes on its own and hundreds of kilobytes
 * per reload if it rides along with the sprint.
 *
 * Carries no `key`, `title` or `url`: the panel already holds the `JiraTaskIssue`
 * it was opened on, and a second copy of those fields could only disagree with it.
 * The URL in particular is built in the main process from the resolved site (see
 * `browseUrl` in `main/jira/sprint-issues.ts`) and there is nothing better to
 * rebuild it from here.
 *
 * The STATUS is here even though the row already carries one, for
 * `TaskIssueDetail.state`'s reason: this read happens later, by key, and a ticket
 * somebody transitioned in the meantime must not go on showing the word the list
 * captured. The panel prefers these two over the row's.
 *
 * No issue type and no story points: neither is on this story's field list, and
 * every field named here is one more the read pays for.
 */
export interface JiraTaskIssueDetail {
  /**
   * The description, converted from Atlassian Document Format to markdown by
   * `main/jira/issue-detail.ts`. `''` when the ticket has none.
   *
   * Markdown rather than ADF because the panel renders it with the same
   * `MarkdownView` the GitHub body goes through — one renderer, one set of styles,
   * and no HTML (the renderer's markdown pipeline has no `rehype-raw`).
   */
  description: string
  /** The assignee's display name. Absent when the ticket is unassigned. */
  assignee?: string
  /** The reporter's display name. Absent when Jira reports none. */
  reporter?: string
  /** Label names, in Jira's own order. Empty when the ticket has none. */
  labels: string[]
  /** The status name as THIS site spells it, as of the detail read. Display only. */
  statusName: string
  /** What the panel's pill colours on, as of the detail read. See `JiraStatusCategory`. */
  statusCategory: JiraStatusCategory
  /**
   * The ticket's priority as of the detail read, or absent when it has none.
   *
   * Re-read with the status and for its reason: a ticket opened minutes after the
   * list was drawn may have been re-prioritised since, and the panel must not go on
   * showing the value the row captured.
   */
  priority?: JiraPriority
  /**
   * The ticket's comments, oldest first — the order a conversation is read in, and
   * the order Jira returns them in.
   *
   * The GitHub half of this page carries a COUNT and sends the reader to github.com
   * to read them (`TaskIssueDetail.commentCount`). Jira's differ in what they cost:
   * the bodies arrive in the response the panel already makes, so not rendering them
   * would be throwing away content already paid for.
   */
  comments: TicketComment[]
  /**
   * How many comments the ticket HAS, when Jira said so and it is more than arrived.
   *
   * `fields=comment` returns a page whose size Jira picks, so `comments.length` is
   * what the panel can show and not what the ticket holds. Absent when the two agree
   * — which is the common case, and the case where a "showing N of M" line would be
   * noise.
   */
  commentTotal?: number
}

/**
 * Why one repository's Jira sprint could not be listed.
 *
 * The Jira twin of `PRWatchError`, and a separate union rather than a widening of
 * it: two of these have no GitHub equivalent at all, and the fix sentences differ
 * for every member they nominally share ("run `gh auth login`" is not advice about
 * an Atlassian account).
 *
 *  • `not-connected`  — no Atlassian account on this machine, or its credential was
 *    refused and is awaiting a reconnect. Said per group, with the route to Settings.
 *  • `no-active-sprint` — the project answered, and has no sprint in progress. NOT a
 *    failure of ours, and deliberately distinct from "the sprint has nothing to do".
 *  • `invalid-query` — HTTP 400. The likeliest Jira failure here and the one with no
 *    GitHub counterpart: a project key that does not exist, or a project with no Jira
 *    Software in it, where the `sprint` field the query names is not a field at all.
 *  • `offline` — the transport never reached Atlassian (status 0).
 */
export type JiraTaskError =
  | 'not-connected'
  | 'no-active-sprint'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'rate-limited'
  | 'offline'
  | 'server-error'
  | 'invalid-query'

/**
 * A named Jira failure, in `PRStatusError`'s shape so the two halves of the page
 * report trouble the same way.
 *
 * `message` is for the LOG, never for the screen: it is authored in the main
 * process, which cannot know the user's language, and it never carries a response
 * body (see `main/jira/atlassian-api.ts`). The sentences the reader sees are picked
 * from the catalogues by the error CODE.
 */
export interface JiraTaskStatusError {
  error: JiraTaskError
  message: string
}

/**
 * `isPRStatusError` for the Jira reads — the same test, a different named failure.
 *
 * A sibling rather than a widening of that guard: it narrows to `PRStatusError`,
 * whose `error` is a `PRWatchError`, and a caller handed a `JiraTaskStatusError`
 * would be told it holds a GitHub failure code it can never hold. The two unions
 * share no member names beyond three, and the sentences differ for all of them.
 */
export function isJiraStatusError<T extends object>(
  result: T | JiraTaskStatusError
): result is JiraTaskStatusError {
  return 'error' in result
}

/** The fields every group carries, whichever tracker it was read from. */
interface TaskRepoGroupBase {
  /** The key in `Config.repositories` — the identity the renderer's colour map uses. */
  configKey: string
  /** What the card is titled: the repository's name. */
  name: string
  /**
   * WHERE these tickets were read from, as a comparable string — `github:owner/repo`
   * or `jira:site|PROJECT`.
   *
   * Two repositories can be pointed at ONE tracker target: two folders of the same
   * GitHub repo, or two services planned in a single Jira project. Their groups then
   * hold the same tickets, and the page used to draw the same backlog twice under
   * two names. This is what lets the renderer recognise that and merge them into one
   * card — see `buildTaskRows`.
   *
   * Built HERE and not in the renderer, because only this side knows the coordinates
   * the read actually used: a repository that declares no Jira site falls back to the
   * connected account's, which never crosses the bridge. Normalised (lower-cased,
   * trailing slash off, project key upper-cased) so that two spellings of one target
   * produce one string.
   */
  sourceKey: string
}

/**
 * The open issues of ONE GitHub-tracked repository, plus what went wrong if they
 * could not be read.
 */
export interface GitHubTaskRepoGroup extends TaskRepoGroupBase {
  tracker: 'github'
  issues: TaskIssue[]
  /**
   * How many issues are open in total, when the read said so.
   *
   * The query asks for a capped page (`first: 50`), so `issues.length` is what the
   * card can SHOW, not what the repository has. Absent on a group that failed, and
   * on one built before the count was read.
   */
  totalOpen?: number
  error?: PRStatusError
}

/**
 * The active sprint of ONE Jira-tracked repository's project.
 *
 * No `totalOpen`, and that is Jira's doing rather than an omission: `/rest/api/3/
 * search/jql` is paginated by TOKEN and returns no `total` at all, so "50 of 214" is
 * a sentence this side cannot say. `truncatedColumns` is what it can say instead —
 * these columns have another page — and the board words it accordingly.
 */
/**
 * The four columns the Tasks board deals a ticket into, as a name both sides of the
 * bridge can use.
 *
 * Declared here rather than in `renderer/utils/taskBoard.ts`, which owns the ORDER
 * they are drawn in and the rule that puts a ticket in one, because the main process
 * now reads a sprint one column at a time — a budget each — and has to say which of
 * them it had to cut short. See `JiraTaskRepoGroup.truncatedColumns`.
 */
export type TaskBoardColumn = 'blocked' | 'backlog' | 'progress' | 'done'

export interface JiraTaskRepoGroup extends TaskRepoGroupBase {
  tracker: 'jira'
  issues: JiraTaskIssue[]
  /**
   * What the open sprint is CALLED — "PER Sprint 12" — when it could be read.
   *
   * The card's title is the repository, which on the Jira half is only half the
   * answer: the rows under it are one sprint's, and which one was nowhere on the
   * page. Read off the tickets themselves (see `pickSprintName`), so it costs no
   * call of its own.
   *
   * Absent whenever the answer is not known rather than guessed at: a site with no
   * Jira Software on it, a field lookup that failed, an empty sprint. The header
   * simply says less in that case.
   */
  sprintName?: string
  /**
   * The columns Jira offered a further page for, so the read stopped at that column's
   * cap. Absent when every column came back whole.
   *
   * A LIST AND NOT A FLAG, since the read became one query per column. The single
   * boolean it replaces was the honest answer while all three unfinished columns shared
   * one 50-ticket budget — nothing could say which of them the cap had eaten. Now each
   * column has a budget of its own, so the board can mark the one column that is short
   * instead of hanging a caveat over the whole page.
   */
  truncatedColumns?: TaskBoardColumn[]
  error?: JiraTaskStatusError
}

/**
 * One repository's card on the Tasks page, from whichever tracker owns its tickets.
 *
 * A UNION discriminated on `tracker`, not one interface with two optional halves:
 * the two sources carry different issues and different failures, and a single shape
 * would let a Jira group be handed a `no-token` error, or a GitHub row be asked for
 * its status category. Every consumer branches on `tracker` once and is then talking
 * about one tracker only.
 *
 * `error` is per group on purpose: a repository whose read fails is reported as
 * failed in its own card while every other repository still renders. A global
 * rejection would blank the page over one bad token scope.
 *
 * No `color` field. The dot's colour is derived in the renderer from the FULL
 * repository list (see renderer/utils/taskRows.ts), so a repo's colour cannot
 * change because another repo's tracker did — a value computed here would depend
 * on the GitHub-tracked subset and drift.
 */
export type TaskRepoGroup = GitHubTaskRepoGroup | JiraTaskRepoGroup

/**
 * Everything the Tasks page draws from one read.
 *
 * `connected` is PER SOURCE, and that is the whole reason it is not the single
 * boolean it used to be: the page short-circuited on the GitHub token, so a user
 * whose repositories are all tracked in Jira and who has never installed `gh` was
 * shown a "GitHub is not connected" wall in place of their sprint. A connection
 * state belongs to the source it is about, and the page consults each one only when
 * a repository actually depends on it.
 *
 * Either flag being false is not "no tickets": it is the state where the source
 * cannot be read at all, and the page must say so and offer the fix rather than
 * render an empty backlog.
 */
export interface TasksSnapshot {
  connected: {
    /** `gh` is installed and logged in. */
    github: boolean
    /** An Atlassian credential is stored on this machine and has not been refused. */
    jira: boolean
  }
  groups: TaskRepoGroup[]
  /**
   * EVERY repository the page could show, in config order — what the repository picker
   * offers. Named without being read: the groups above cover `configKey` alone.
   */
  repos: TaskRepoOption[]
  /**
   * The repository `groups` were read for, resolved from the one asked for, then the
   * saved `Config.tasksRepo`, then the first of `repos`. `''` when `repos` is empty.
   */
  configKey: string
}

/** One entry of the Tasks page's repository picker. See `TasksSnapshot.repos`. */
export interface TaskRepoOption {
  configKey: string
  name: string
}

export interface TerminalUsage {
  costUsd?: number           // cost.total_cost_usd
  contextPercent?: number    // context_window.used_percentage (0-100)
  contextTokens?: number     // tokens currently occupying the context window
  contextWindowSize?: number // context_window.context_window_size
  model?: string             // model.display_name
  modelId?: string           // model.id
  durationMs?: number        // cost.total_duration_ms
  linesAdded?: number        // cost.total_lines_added
  linesRemoved?: number      // cost.total_lines_removed
  // Plan rate limits — only present for Claude.ai Pro/Max subscribers, after the
  // first API response in the session. Absent for API/Console users.
  fiveHourPercent?: number   // rate_limits.five_hour.used_percentage (0-100)
  fiveHourResetsAt?: number  // rate_limits.five_hour.resets_at (unix epoch seconds)
  sevenDayPercent?: number   // rate_limits.seven_day.used_percentage (0-100)
  sevenDayResetsAt?: number  // rate_limits.seven_day.resets_at (unix epoch seconds)
  updatedAt?: number         // timestamp of last statusline report
  /**
   * transcript_path — the session's JSONL, which the chat view renders. Rides on the
   * statusLine report because it is the one payload every session already sends, and
   * a new session (`/clear`, a relaunch) announces its new file the same way.
   */
  transcriptPath?: string
  /** version — the Claude Code running this session, e.g. "2.1.3". */
  version?: string
}

/**
 * How an agent's Claude Code session is shown. `terminal` is the TUI itself; `chat`
 * renders the same session from its transcript, over the same process — so the two are
 * views, not modes of the session, and switching never restarts anything.
 */
export const AGENT_DISPLAY_MODES = ['terminal', 'chat'] as const

export type AgentDisplayMode = (typeof AGENT_DISPLAY_MODES)[number]

export function isValidDisplayMode(value: unknown): value is AgentDisplayMode {
  return typeof value === 'string' && (AGENT_DISPLAY_MODES as readonly string[]).includes(value)
}

/**
 * THE CHAT VIEW'S OWN SETTINGS (Settings → Sessions → Chat view). Each absent value reads
 * as the first of its list, which is how the chat behaved before it could be set.
 *
 *   - send key: `enter` sends (Shift+Enter is a new line), or `mod-enter` sends on ⌘Enter
 *     and leaves Enter to the new line, for long prompts.
 *   - tool detail: every tool call on its line, only the ones that change something
 *     (edits, commands, failures), or each run of calls folded into one line.
 *   - diffs: the card's first lines with the rest on request, the whole diff, or the
 *     file's name and counts only until opened.
 *   - timestamps: on no message, on the one under the pointer, or on every one.
 */
export const CHAT_SEND_KEYS = ['enter', 'mod-enter'] as const
export type ChatSendKey = (typeof CHAT_SEND_KEYS)[number]
export const CHAT_TOOL_DETAILS = ['all', 'changes', 'grouped'] as const
export type ChatToolDetail = (typeof CHAT_TOOL_DETAILS)[number]
export const CHAT_DIFF_DISPLAYS = ['collapsed', 'preview', 'full'] as const
export type ChatDiffDisplay = (typeof CHAT_DIFF_DISPLAYS)[number]
export const CHAT_TIMESTAMPS = ['never', 'hover', 'always'] as const
export type ChatTimestamps = (typeof CHAT_TIMESTAMPS)[number]

export const isValidChatSendKey = (v: unknown): v is ChatSendKey => (CHAT_SEND_KEYS as readonly unknown[]).includes(v)
export const isValidChatToolDetail = (v: unknown): v is ChatToolDetail => (CHAT_TOOL_DETAILS as readonly unknown[]).includes(v)
export const isValidChatDiffDisplay = (v: unknown): v is ChatDiffDisplay => (CHAT_DIFF_DISPLAYS as readonly unknown[]).includes(v)
export const isValidChatTimestamps = (v: unknown): v is ChatTimestamps => (CHAT_TIMESTAMPS as readonly unknown[]).includes(v)

/**
 * The fill of the user's own prompts in the chat view, one of the theme's colours so it
 * follows every theme. `accent` first, the default: the colour of the composer's send
 * button, so what you send looks like the button that sent it.
 */
export const CHAT_PROMPT_COLORS = ['accent', 'blue', 'purple', 'green', 'orange', 'teal', 'cyan', 'red'] as const
export type ChatPromptColor = (typeof CHAT_PROMPT_COLORS)[number]
export const DEFAULT_CHAT_PROMPT_COLOR: ChatPromptColor = 'accent'
export const isValidChatPromptColor = (v: unknown): v is ChatPromptColor => (CHAT_PROMPT_COLORS as readonly unknown[]).includes(v)

/**
 * One line of the chat view, built from the transcript (see main/chat/transcript.ts).
 * A tool call and its result are ONE entry: the result arrives later and updates it.
 */
export type ChatEntry =
  /** `at`: when it was sent, epoch ms, from the transcript line. */
  | { kind: 'user'; id: string; text: string; at?: number }
  | { kind: 'assistant'; id: string; text: string; at?: number }
  /** What a local slash command printed (`/cost`, `/model`, `/mcp`…): Claude Code's, not Claude's. */
  | { kind: 'notice'; id: string; text: string }
  /** Claude Code's sign-in ran out ("Login expired", "Please run /login"): the chat offers /login. */
  | { kind: 'signin'; id: string; text: string }
  | {
      kind: 'tool'
      id: string
      name: string
      /** The one argument worth reading: the command, the file, the pattern. */
      summary: string
      status: 'running' | 'done' | 'error'
      output?: string
      /** A file the call changed (Edit, MultiEdit, Write), drawn as a diff card. */
      diff?: ChatDiff
      /** What a shell command changed on disk, measured around it (main/chat/command-diff.ts). */
      diffs?: ChatDiff[]
      /** An answered AskUserQuestion: each question and what the person picked or wrote. */
      answers?: ChatAnswer[]
    }

/** One question of an answered AskUserQuestion, and its answer. */
export interface ChatAnswer {
  question: string
  header?: string
  answer: string
}

/**
 * A prompt Claude Code holds until the turn at work lets it in: typed while the agent
 * was busy, in the chat or in the terminal. Read off the transcript's `queue-operation`
 * lines (see main/chat/transcript.ts). `at`: when it was queued, epoch ms.
 */
export interface ChatQueuedPrompt {
  id: string
  text: string
  at?: number
}

/**
 * A subagent the session launched in the background (an Agent call with
 * `run_in_background`), from its launch until Claude Code notifies its end. Read off the
 * transcript (see main/chat/transcript.ts). `id`: the launching tool call's id. `at`:
 * when it was launched, epoch ms.
 */
export interface ChatBackgroundAgent {
  id: string
  description: string
  at?: number
}

/** What the chat view is drawn from: the conversation, and what waits to join it. */
export interface ChatSnapshot {
  entries: ChatEntry[]
  queue: ChatQueuedPrompt[]
  /** The subagents still running in the background, oldest first. */
  background: ChatBackgroundAgent[]
  /** The session's permission mode, as its transcript last said it. Absent until it has. */
  permissionMode?: LaunchMode
}

/**
 * A snapshot as the renderer reads it (`terminal:getChat`): numbered by the last push
 * sent, so the pushes that follow it can be applied to it (see main/chat/chat-push.ts).
 */
export interface NumberedChatSnapshot extends ChatSnapshot {
  seq: number
}

/**
 * ONE `terminal:chat` PUSH: what changed since the push numbered `base`. The entries
 * from `from` on are replaced by `tail`; the ones before it are the very objects the
 * renderer already holds, so the turns they make are not drawn again. A renderer that
 * is not at `base` missed a push and reads the snapshot again.
 */
export interface ChatPush {
  id: string
  seq: number
  base: number
  from: number
  tail: ChatEntry[]
  queue: ChatQueuedPrompt[]
  background: ChatBackgroundAgent[]
  permissionMode?: LaunchMode
}

/**
 * What a file edit changed, from Claude Code's own record of it (`toolUseResult`:
 * `structuredPatch` for an edit, the whole `content` for a file written new).
 * `lines` are unified-diff lines: a `+`, `-` or ` ` and the text.
 */
export interface ChatDiff {
  path: string
  added: number
  removed: number
  hunks: { oldStart: number; newStart: number; lines: string[] }[]
  /** Lines were dropped past the cap: the terminal, or the file, has the rest. */
  truncated?: boolean
}

// Signed-in Claude account (from ~/.claude.json oauthAccount).
export interface ClaudeAccount {
  displayName?: string
  emailAddress?: string
  organizationName?: string
  seatTier?: string       // e.g. 'team_standard'
  billingType?: string    // e.g. 'stripe_subscription'
}

// One spend/usage bucket. costUsd is an API-equivalent ESTIMATE, not billed spend.
export interface SpendBucket {
  tokens: number
  costUsd: number
}

export interface SpendSummary {
  today: SpendBucket
  week: SpendBucket
  allTime: SpendBucket
  hasData: boolean
}

/** Which plan a write landed on: the row id, and the short `#7` when the row has one. */
export interface PlanSessionRef {
  id: string
  number?: number
}

/**
 * One thing worth reading again before the pull request: a choice the agent made without
 * asking, or a point it knows to be fragile.
 */
export interface ToReviewItem {
  text: string
  kind: 'fragile' | 'choice'
  /** Why it was done this way, or what can go wrong. */
  why?: string
  /** Where it is: a path inside the worktree, and the line. */
  file?: string
  line?: number
  /** The lines concerned, as the agent quoted them. */
  code?: string
  /** The worktree it came from: part of its identity, as for `ToVerifyItem`. */
  source?: string
  /** The user has read it. Kept across a re-send, like `ToVerifyItem.checked`. */
  seen: boolean
}

/**
 * One thing the agent could not check on its own at the end of `/magic:start` — a visual
 * rendering, a cloud sync, a real account — for the user to verify by hand.
 */
export interface ToVerifyItem {
  text: string
  /** A short free-form category (`visual`, `sync`, `account`…); '' when the agent gave none. */
  kind: string
  /** How to check it, in a sentence or two. Absent on the lists written before it existed. */
  how?: string
  /**
   * What the user saw go wrong, and where it stands: `fixing` from the moment it is sent to the
   * agent until its turn ends, then `retest`. Written by the app only, never read from the file.
   */
  problem?: { text: string; state: 'fixing' | 'retest' }
  /**
   * What to run to perform the check, when it takes one: a shell command, a SQL query, a
   * curl… Drawn as a code block the user copies from. Absent when the check is by eye.
   */
  command?: string
  /**
   * The worktree the item came from. Part of the item's identity, with its text: a fullstack
   * agent's two worktrees can send the same sentence, and ticking one must not tick the other.
   */
  source?: string
  /**
   * Ticked by the user in the card. Kept across a re-send for an item whose worktree and text
   * are unchanged.
   */
  checked: boolean
}

/**
 * Where a coder agent is inside the `in progress` status, as the skills announce it
 * (`/metadata?phase=`): reading the ticket and preparing the worktree, writing the plan,
 * coding, done coding, then splitting the work into commits. A refinement of the status,
 * never a replacement: it only means something under `in progress`, and the server clears
 * it (`phase: null`) when any other status is written without one.
 *
 * The list is the server's whitelist too: a value outside it is dropped, and a test locks
 * every `phase=` a SKILL.md sends to a member here.
 */
export const CODER_PHASES = ['prep', 'plan', 'code', 'code-done', 'committing'] as const

/**
 * Where a PLANNER stands inside `planning`, as /magic:plan announces it: taking the idea and
 * picking the repository, reading the code, the framing questions, sizing and splitting,
 * the review of the spec and its tickets, then filing them. `planned` ends it: the server
 * clears the phase on any status written without one, as for a coder.
 */
export const PLANNER_PHASES = ['idea', 'explore', 'frame', 'split', 'approve', 'create'] as const
export type PlannerPhase = (typeof PLANNER_PHASES)[number]

/**
 * Where a REVIEWER stands inside `reviewing`, as /magic:review announces it: the user agreed (or
 * the repository posts on its own) and the review is on its way to GitHub. `reviewed` ends it, and
 * so does the draft of the session's next PR (`reviewSheetUpdate`).
 */
export const REVIEWER_PHASES = ['posting'] as const

export const AGENT_PHASES = [...CODER_PHASES, ...PLANNER_PHASES, ...REVIEWER_PHASES] as const
export type AgentPhase = (typeof AGENT_PHASES)[number]

/** Where one step of the agent's plan stands. Anything else in the file reads as `pending`. */
export type PlanStepStatus = 'pending' | 'running' | 'done'

/** One step of the plan /magic:start writes: what it does, and the files it touches. */
export interface PlanStep {
  id: string
  title: string
  files: string[]
  status: PlanStepStatus
}

/**
 * The implementation plan /magic:start writes to `<worktree>/.magic/plan.json`, ticked step
 * by step as the agent codes. Read by the app from the file (see
 * `main/store/plan-file.ts`), never carried in the metadata: only its path is
 * (`TerminalMetadata.planPath`). Pushed to the renderer on `terminal:plan`.
 */
export interface AgentPlan {
  /** `multi` when the work is split across sub-agents; anything else in the file reads as `solo`. */
  strategy: 'solo' | 'multi'
  /** How many sub-agents, for a `multi` plan. Absent when the skill gave none. */
  agents?: number
  /** The review's remarks on the plan, shown under the plan before it is approved. */
  reviewNotes: string[]
  /**
   * The plan as Claude showed it in the chat, markdown, word for word: what the column draws
   * while the plan waits for approval. Absent on a plan written before the field existed.
   */
  markdown?: string
  steps: PlanStep[]
}

export interface TerminalMetadata {
  title?: string
  /** The colour the user gave this session (a `PROJECT_COLORS` hex), from the discussion's menu. Absent = none. */
  color?: string
  /** This session's own fill for the user's prompts in the chat. Absent = the setting's (`Config.chatPromptColor`). */
  chatColor?: ChatPromptColor
  branchName?: string
  ticketId?: string
  description?: string
  /**
   * The workflow status the skills report as they go.
   *
   * Every member MUST have an entry in `statusToAction` (terminal-handlers.ts), and
   * every status a SKILL.md sends MUST be a member here. `CI green` was neither for
   * months: magic-pr sent it, it landed in agents.status as an off-enum value, and it
   * produced no activity event at all — so "the CI went green" was a thing the product
   * knew and never recorded. A test now locks both directions of that contract.
   *
   * `planning` / `planned` are the planning phase that PRECEDES any code: an idea
   * being turned into a spec, then a spec ready to become a ticket. They are declared
   * here BEFORE anything sends them, on purpose — the union is closed, so the contract
   * has to exist before a skill can honour it.
   *
   * `done` is what magic-done sends once the PR is merged and the ticket closed: the
   * coder's own ending, the counterpart of a planner's `planned`. `PR merged` stays a
   * member because sessions that finished before `done` existed still carry it, and
   * nothing rewrites them.
   *
   * `reviewing` / `reviewed` belong to a reviewer alone: /magic:review at work on a
   * colleague's PR, then that review over, posted or not. `in review` is the author's side
   * of the same moment and stays a coder's.
   */
  status?: '' | 'planning' | 'planned' | 'in progress' | 'committed' | 'ready for PR' | 'PR created' | 'CI green' | 'in review' | 'changes requested' | 'Review addressed' | 'PR merged' | 'done' | 'reviewing' | 'reviewed'
  /**
   * The step inside `in progress` the skills announce (see `AGENT_PHASES`). `null` once
   * cleared: the server writes it when a status other than `in progress` arrives without a
   * phase, so `committed` ends `committing`. Absent on agents whose skills predate phases:
   * readers then keep drawing from the status alone.
   */
  phase?: AgentPhase | null
  /**
   * Where /magic:start wrote the agent's plan: ABSOLUTE, and exactly
   * `<repository>/.magic/plan.json` for one of the agent's repositories (the server refuses
   * anything else). The plan itself never lands here: the app reads the file on each ping
   * and pushes it on `terminal:plan`, or on demand through `terminal:getPlan`.
   */
  planPath?: string
  baseBranch?: string
  /**
   * Path to the spec file the planning phase writes. ABSOLUTE: an agent can hold
   * several repositories, so the renderer has no single root to resolve a relative
   * path against and must never try. May arrive BEFORE the file exists — the writer
   * announces where the spec will be, and nothing here checks the filesystem.
   */
  specPath?: string
  /**
   * The `plan_sessions` row this planner writes, as soon as the desktop has created it.
   *
   * NOT SENT BY ANY SKILL, and that is the point of it: the skill announces `specPath`,
   * the desktop creates the session from it (`recordPlanSession`) and writes the row's
   * id back here. A planner is linked to its plan from its first minute rather than to a
   * ticket at its last — the tickets hang off the plan (`plan_tickets`), not off the
   * agent.
   */
  planId?: string
  /**
   * That plan's short id — the `#7` the Plans page prints — carried beside `planId` so
   * the sidebar badge can say which plan without a read. Refreshed on every write of the
   * agent's own spec, which is what keeps it honest in the one case the database moves
   * it (see `PlanSession.number`). Absent on a row from before numbers existed.
   */
  planNumber?: number
  /**
   * The tickets a planner filed, as /magic:plan sends them to `/plan/tickets`: kept on the
   * agent too, so its column lists them without reading the cloud (and with sync off).
   */
  planTickets?: PlanTicket[]
  /**
   * The tickets the plan PROPOSES, before any exists: /magic:plan sends them at its review
   * (`/plan/proposed`), so the column lists what is about to be filed. Local only.
   */
  planProposed?: PlanProposedTicket[]
  /** How many of them are filed so far, during the creation step (`/plan/progress`). */
  planCreated?: number
  /**
   * Absent on agents created before the type existed, and on any agent whose skill
   * has not announced one yet. Readers must treat absent as `coder`: that is what
   * every agent was before planning existed, and it is the default for a new one.
   */
  type?: AgentType
  /**
   * Auto mode, as the user answered it when /magic:start asked: the skills of this agent
   * skip their confirmation questions (plan approval, PR preview, new or amend…) and take
   * the safe default, but still ask on a real blocker and before an action others see.
   * Absent means off. Sent by /magic:start only, read back by every skill through `/agent`.
   */
  autoMode?: boolean
  /**
   * What the agent could not verify itself, for the user to check by hand. Sent by
   * /magic:start at its end: the skill writes `<worktree>/.magic/to-verify.json` and pings
   * `/start/to-verify`, and the app reads the file (see `main/store/to-verify-file.ts`) —
   * no text travels over a command line. `checked` is written by the renderer as the user
   * ticks items, so ticks survive a restart with the agent. Absent means the skill never
   * sent a list; an EMPTY array means the agent verified everything, and the card is hidden.
   */
  toVerify?: ToVerifyItem[]
  /** What to read again before the PR, riskiest first. Same path as `toVerify`, from `.magic/to-review.json`. */
  toReview?: ToReviewItem[]
  fullStackTaskId?: string
  relatedWorktrees?: string[]
  repositoryMetadata?: Record<string, RepositoryMetadata>
  usage?: TerminalUsage
  /**
   * The JSONL of the Claude Code session this agent is on, so that quitting the app and
   * opening it again resumes the conversation (`claude --resume`) instead of starting a
   * new one. Persisted, unlike `usage.transcriptPath` it mirrors: written when the
   * statusLine reports a DIFFERENT file (a `/clear` does), and dropped whenever the app
   * replaces Claude Code with a fresh one — the restart button, a double Ctrl+C — so a
   * conversation thrown away on purpose stays thrown away. See `resumableSession`.
   */
  claudeTranscriptPath?: string
  /**
   * Every Claude Code session this agent has been on, oldest first, so the title bar can
   * list them and resume any one. Grows when the statusLine reports a file it has not seen
   * (see `withSession`), capped at `MAX_AGENT_SESSIONS`. In the cloud with the agent; the
   * files themselves stay on the machine that wrote them.
   */
  claudeSessions?: ClaudeSessionRef[]
}

/** One Claude Code session an agent has been on: its JSONL, and when the agent met it. */
export interface ClaudeSessionRef {
  transcriptPath: string
  startedAt: number
}

/** A session as the title bar's history lists it (`terminal:listSessions`). */
export interface ClaudeSessionEntry {
  transcriptPath: string
  /** `/rename`'s title, else Claude Code's own, else the last prompt. */
  title?: string
  startedAt: number
  /** The file's last write. Absent when the file is not on this machine. */
  lastActiveAt?: number
  /** The session the agent is on right now. */
  current: boolean
  /** Whether it can be resumed HERE: its file exists, in a directory the agent has. */
  available: boolean
}

/**
 * The metadata a caller may put on an agent AT CREATION, before it has said a word.
 *
 * A deliberately tiny subset of `TerminalMetadata`, and the smallness is the point:
 * everything else in that type is something the agent REPORTS as it works — its
 * branch, its status, the spec it is writing — and a creator that could preset those
 * would be inventing a history the session never had. These two are identity: which
 * ticket the agent is on, and what to call it in the list.
 *
 * `status` is conspicuously absent. An agent starts with no status whatever created
 * it (see `createDefaultMetadata`), because no status is the honest answer until a
 * skill has done something worth reporting — the Tasks page's "Discuss" button in
 * particular starts a conversation, not a piece of work.
 */
export interface LaunchMetadata {
  /** Shown in place of the generated "Claude N" — see `TerminalMetadata.title`. */
  title?: string
  /** The ticket this agent is about, in the form `agents.ticket_id` holds. */
  ticketId?: string
}

export interface TerminalInfo {
  id: string
  name: string
  state: TerminalState
  repositories: string[]  // List of attached repository paths
  branchName?: string
  createdAt?: Date
  tsCreate?: number
  metadata?: TerminalMetadata
  /** See `Agent.infoSidebarOpen`. Absent = never decided, resolved at read time. */
  infoSidebarOpen?: boolean
  /** See `Agent.displayMode`. Absent = never decided, resolved at read time. */
  displayMode?: AgentDisplayMode
  /** Its Claude Code is stopped after a while alone, to free memory (main/pty/idle-sleep.ts). */
  asleep?: boolean
}

/**
 * Allowed values for the enum settings of the `plan` block.
 *
 * Exported as single source of truth: `updateRepositoryPlanSettings` validates
 * against these, and both settings forms build their dropdowns from them, so a
 * value can never be offered by a form and rejected by the write path.
 */
export const PLAN_TRACKERS = ['jira', 'github', 'ask'] as const
export const PLAN_SPLITTING_MODES = ['conservative', 'balanced', 'eager'] as const
export const PLAN_ACCEPTANCE_CRITERIA_FORMATS = ['checklist', 'gherkin', 'none'] as const

/**
 * A settings field as the renderer sends it: its own value, or 'default'/null to
 * clear the key and fall back to the documented default.
 */
export type SettingsField<T> = T | 'default' | null

/** An option block as the renderer sends it: every field a SettingsField. */
export type SettingsInput<T> = {
  [K in keyof T]?: SettingsField<T[K]>
}

/**
 * The shape the renderer sends to write the `plan` block.
 *
 * Lives here rather than beside the writer because all three processes need it —
 * main validates against it, preload types the bridge, the renderer types the hook.
 *
 * Derived from the block itself so the two cannot drift, with `issueTypes` lifted
 * out of the mapping: it is the first two-level nesting inside an option block,
 * and the levels reset independently — `issueTypes: { epic: null }` must clear
 * `epic` and LEAVE `story` alone, where a whole-object assignment would take both.
 */
type PlanBlock = NonNullable<RepositoryConfig['plan']>
export type PlanSettingsInput = Omit<SettingsInput<PlanBlock>, 'issueTypes'> & {
  issueTypes?: SettingsInput<NonNullable<PlanBlock['issueTypes']>>
}

export interface RepositoryConfig {
  // Cloud identity. `id` is the repositories table PK (client-generated on add).
  // `orgId` null/absent = personal repo; set = shared to that org (team repo).
  // `needsLocalPath` = true when this user has no local path bound on this
  // machine yet (the repo shows in a warning state and can't launch agents).
  id?: string
  /**
   * The repository's real name in the cloud. Normally identical to its key in
   * Config.repositories — but names are only unique per scope, so when two of
   * the user's organizations both have an `api`, the second one's KEY carries an
   * org suffix (`api (Acme)`) while this stays `api`. Anything writing back to
   * the repositories table must use this, never the key.
   */
  name?: string
  orgId?: string | null
  ownerId?: string | null
  needsLocalPath?: boolean
  /**
   * Normalised clone address of the repository (`https://github.com/owner/repo`),
   * derived from `git remote get-url origin` when a local path is bound.
   *
   * SHARED, unlike `path`: it is identity, not a machine detail, and it is what
   * lets a teammate who has no clone yet get one in a click. It is never a
   * secret — the clone runs locally with the user's own gh/ssh credentials.
   * Absent when the repo has no GitHub origin, or predates the capture.
   */
  remoteUrl?: string | null
  path: string
  keywords: string[]
  color?: string  // hex color, e.g. '#3B82F6'
  languages?: {
    commit?: string
    pullRequest?: string
    jiraComment?: string
    discussion?: string
    /**
     * The language created tickets are WRITTEN IN — distinct from `discussion`,
     * which is the language a skill TALKS TO YOU in. A French-speaking developer
     * filing tickets in English for an international team is the normal case.
     *
     * Deliberately absent from DEFAULT_REPOSITORY_FIELDS: it is the head of a
     * fallback chain (`ticket` -> `jiraComment` -> 'en'), and materialising a
     * default would pin every repo to 'en' and make the chain unreachable.
     * Resolve it with resolveTicketLanguage() from `desktop/src/languages.ts`.
     */
    ticket?: string
    /**
     * The language the `.magic/spec-*.md` document /magic:plan writes is in.
     * Inherits `ticket` (and therefore the whole chain behind it) when unset, so
     * a repo that never sets this reads exactly as it did before the key existed.
     *
     * Absent from DEFAULT_REPOSITORY_FIELDS for the same reason as `ticket`, and
     * resolved with resolveSpecLanguage() from `desktop/src/languages.ts`.
     */
    spec?: string
    /**
     * The language /magic:auto-review and /magic:review write their comments and review body in, on GitHub.
     * Inherits `pullRequest` when unset: a review is read where the pull request is,
     * by the same people. Resolved with resolveReviewLanguage().
     */
    review?: string
  }
  commit?: {
    style?: string
    format?: string
    coAuthor?: boolean
    includeTicketId?: boolean
    /**
     * Whether committing straight onto a protected branch — main, master, develop,
     * and the repo's own `branches.development` — is permitted.
     *
     * Defaults to TRUE, i.e. permitted, because withdrawing a right people already
     * have is a surprising thing for an update to do. What changes at the default is
     * that /magic:commit now ASKS when it finds you on such a branch instead of
     * committing silently.
     *
     * False means there is nothing to ask: the skill moves the work onto a new
     * branch first. See skills/magic-commit/SKILL.md step 4.6.
     */
    allowOnProtectedBranch?: boolean
    /**
     * Push the branch right after the commit (`git push`, setting its upstream on the
     * first push). Defaults to FALSE: a push is outward-facing, so it is never a thing
     * an update starts doing on its own. See skills/magic-commit/SKILL.md step 6.2.
     */
    pushAfterCommit?: boolean
  }
  resolve?: {
    commitMode?: string        // 'new' | 'amend' | 'ask'
    format?: string            // 'conventional' | 'angular' | 'gitmoji' | 'none'
    style?: string             // 'single-line' | 'multi-line'
    useCommitConfig?: boolean  // true = inherit from commit settings
    replyToComments?: boolean  // true = reply in-thread on GitHub
    replyLanguage?: string     // 'en' | 'fr'
    /**
     * How much the in-thread reply says. The reviewer can already read the diff,
     * so the levels differ in what they add on top of it, not in how much of it
     * they restate.
     *
     * - 'minimal'  one line: the commit and what changed. The default.
     * - 'normal'   that line, plus why — but only when the fix departs from what
     *              the comment asked for, which is the one thing the diff cannot
     *              show.
     * - 'detailed' a conversational reply that keeps the reasoning.
     *
     * See skills/magic-resolve/SKILL.md step 7.
     */
    replyVerbosity?: string    // 'minimal' | 'normal' | 'detailed'
  }
  /**
   * The review settings, one set read by both review skills: /magic:auto-review (your
   * own PR, a step of the cycle) and /magic:review (a colleague's PR, a side door).
   */
  review?: {
    /**
     * Whether the review gives a confidence score out of 10 (and the reasons for the
     * missing points) in its draft and in the review body. True by default.
     */
    confidenceScore?: boolean
    /**
     * - 'ask'  show the draft, then ask the human what to post. The default.
     * - 'post' post every comment straight away, no question.
     *
     * See the "Present the draft" step of skills/magic-auto-review/SKILL.md and
     * skills/magic-review/SKILL.md.
     */
    mode?: string              // 'ask' | 'post'
  }  /**
   * /magic:start's settings: which of its phases run, and how hard its critic is to
   * satisfy. Every field unset is today's behaviour. See skills/magic-start/SKILL.md
   * Step 5, where each one is read.
   */
  start?: {
    /**
     * Explore the codebase before the plan (Step 5.1):
     * - 'auto'   when the ticket is broad enough to need it. The default.
     * - 'always' every time; 'never' never.
     */
    exploration?: string       // 'auto' | 'always' | 'never'
    /** Write an implementation plan (Step 5.2). Off, the agent implements straight from the ticket. True by default. */
    plan?: boolean
    /** Have a sub-agent review the plan (Step 5.2.3). Only with a plan. True by default. */
    planReview?: boolean
    /** Ask the user to approve the plan before any code (Step 5.3). Only with a plan. True by default. */
    planApproval?: boolean
    /**
     * Who implements (Step 5.2.5): 'auto' lets the dispatcher choose (the default), 'solo'
     * is always one agent, 'multi' splits across agents whenever the plan allows it.
     */
    execution?: string         // 'auto' | 'solo' | 'multi'
    /** Run /simplify on the changed files after implementing (Step 5.4.5). True by default. */
    simplify?: boolean
    /** How many times the critic may send the work back for fixes (Step 5.5.2), 0 to 5. 3 by default. */
    criticIterations?: number
    /** The critic's score, out of 10, at which the work is accepted (Step 5.5.2), 1 to 10. 8 by default. */
    criticMinScore?: number
  }

  pullRequest?: {
    autoLinkTickets?: boolean
    watchCI?: boolean            // true = watch checks + review feedback after creating the PR
    testAccounts?: string        // 'off' | 'reference' | 'inline'
    testAccountsSource?: string  // explicit file path or project-skill name holding the accounts
    /**
     * Whether /magic:pr may tick the checkboxes of the repository's PR template.
     * Absent means 'never', resolved at read time: the key is deliberately NOT in
     * DEFAULT_REPOSITORY_FIELDS, so an org-shared value can still reach a repo that
     * never set one (see mergeOrgSharedConfig).
     */
    templateCheckboxes?: string  // 'never' | 'type' | 'all'
    /**
     * How long the PR body /magic:pr writes may be. Absent means 'concise', resolved
     * at read time for the same reason as `templateCheckboxes` above: the key stays
     * OUT of DEFAULT_REPOSITORY_FIELDS so an org-shared value can still reach a repo
     * that never set one (see mergeOrgSharedConfig).
     */
    bodyVerbosity?: string       // 'concise' | 'normal' | 'detailed'
    /**
     * Whether /magic:pr leaves out the sections of the repository's PR template that
     * the change does not touch (browsers on a backend-only change, data model on a
     * front-only one) instead of keeping them with an "N/A". Absent means true,
     * resolved at read time like the two keys above.
     */
    hideIrrelevantSections?: boolean
    /**
     * Whether /magic:pr opens the pull request as a draft rather than ready for review.
     * Absent means false, resolved at read time like the keys above.
     */
    draft?: boolean
    /** Assign the pull request to its author, the GitHub account that opens it. True by default. */
    assignAuthor?: boolean
  }
  issues?: {
    commentOnPR?: boolean
    /**
     * @deprecated Superseded by `jira.siteUrl`. Still READ, as the second link of
     * the chain resolveJiraSite() walks, so a repo configured before the move keeps
     * its browse URL — never written again. See desktop/src/tracker.ts and
     * supabase/migrations/20260820090000_repositories_jira.sql.
     */
    jiraUrl?: string
    /**
     * The repository whose GitHub issues this repo files into, when that is NOT the
     * repo the code lives in — issues kept in a separate tracker repository is a
     * real configuration, and `remoteUrl` would silently file them in the wrong
     * place (skills/magic-plan/references/trackers.md §2.1).
     *
     * No longer offered by the settings forms: for everyone else it duplicated
     * `remoteUrl`, which is what asking for it a second time made people believe
     * they had to fill in. Still READ — resolveGitHubIssuesUrl() prefers it and
     * derives from `remoteUrl` when it is unset — so an existing override keeps
     * working; it is simply no longer a field anyone has to answer.
     */
    githubIssuesUrl?: string
  }
  /**
   * Where this repository's Jira lives — the site, and the project key inside it.
   *
   * A property of the REPOSITORY, not of one skill: /magic:start resolves ticket
   * ids against it, /magic:pr and /magic:done link to it, /magic:plan files into
   * it. That is why it is a block of its own rather than a corner of `plan`, whose
   * settings are one skill's behaviour. `plan.tracker` stays in `plan` for the same
   * reason inverted — choosing which tracker receives new tickets IS a planning
   * decision, and it can be `github` on a repo that keeps a Jira site for links.
   *
   * Read it through resolveJiraSite() / resolveJiraProject() (desktop/src/tracker.ts),
   * never field-by-field: both keys are the head of a fallback chain onto the
   * legacy `issues.jiraUrl` / `plan.jiraProject` they replaced.
   *
   * Never a credential. The URL and the key are what every member of the project
   * reads in their address bar; the Atlassian calls use the user's own login.
   */
  jira?: {
    /** Jira site, as a browse base URL: `https://acme.atlassian.net/browse/`. */
    siteUrl?: string
    /** Jira project key the tickets are filed under, e.g. `PROJ`. */
    projectKey?: string
  }
  /**
   * Settings for /magic:plan — turning an idea into an epic and its stories.
   *
   * Nothing consumes this block until the plan skill lands, so a partial rollout
   * is inert rather than broken. The human validation step before ticket creation
   * and the depth of codebase exploration are deliberately NOT configurable: the
   * skill judges the latter from the size of the idea, and the former is not a
   * knob anyone should be able to switch off.
   */
  plan?: {
    // The three enum fields stay `string`: this block is jsonb the webapp writes
    // wholesale, so an unknown value can arrive and updateRepositoryPlanSettings
    // is what refuses it. Allowed values are PLAN_* above, never re-listed here.
    tracker?: string             // see PLAN_TRACKERS
    /**
     * @deprecated Superseded by `jira.projectKey`. Still READ, as the second link
     * of the chain resolveJiraProject() walks — never written again.
     */
    jiraProject?: string
    issueTypes?: {
      epic?: string              // Jira issue type name for epics, e.g. 'Epic'
      story?: string             // Jira issue type name for stories, e.g. 'Story'
    }
    useRepoTemplates?: boolean   // honour .github/ISSUE_TEMPLATE/* and Jira description templates
    splitting?: string           // see PLAN_SPLITTING_MODES
    acceptanceCriteria?: string  // see PLAN_ACCEPTANCE_CRITERIA_FORMATS
    defaultLabels?: string[]     // labels applied to every created ticket
    assignToMe?: boolean         // auto-assign created tickets to the current user
    duplicateCheck?: boolean     // search existing tickets before proposing a structure
  }
  branches?: {
    development?: string  // e.g., "develop", "dev" - defaults to "develop"
  }
  worktreeFiles?: string[]  // Files to copy from main repo to worktree (e.g., ".env", ".env.local")
}

/**
 * A repository as it lives in the cloud `repositories` table (shared identity,
 * no path) plus the current user's own local path binding (`path`, null when the
 * user hasn't cloned/bound it on this machine). The Store speaks this shape;
 * config.ts maps it to/from the name-keyed Config.repositories record.
 */
export interface StoredRepository {
  id: string
  ownerId: string | null
  orgId: string | null
  name: string
  keywords: string[]
  color?: string
  languages?: RepositoryConfig['languages']
  commit?: RepositoryConfig['commit']
  pullRequest?: RepositoryConfig['pullRequest']
  resolve?: RepositoryConfig['resolve']
  review?: RepositoryConfig['review']
  start?: RepositoryConfig['start']
  issues?: RepositoryConfig['issues']
  plan?: RepositoryConfig['plan']
  jira?: RepositoryConfig['jira']
  branches?: RepositoryConfig['branches']
  worktreeFiles?: string[]
  /** Shared clone address — see RepositoryConfig.remoteUrl. Null when unknown. */
  remoteUrl?: string | null
  /** The caller's own local path binding, or null when unbound on this machine. */
  path: string | null
}

/**
 * Identity fields a repository UPDATE may carry (everything except id/owner/path).
 *
 * `remoteUrl` is excluded even though it is shared identity: it has exactly one
 * writer, `Store.setRepositoryRemoteUrl`, which is fill-only and open to plain
 * members. Leaving it here would make the generic update a second writer that
 * silently bypasses that invariant — and fails RLS for the very members the
 * capture runs on. Creation still carries it, via StoredRepository.
 */
export type RepositoryIdentity = Omit<StoredRepository, 'id' | 'ownerId' | 'path' | 'remoteUrl'>

/**
 * The ways `repo:clone` can refuse, as message catalogue keys.
 *
 * The handler stays language-free by design — its errors are the contract its
 * tests assert on — so it throws the KEY and the renderer, which already holds a
 * bound `t`, turns it into a sentence. Anything else the handler throws is a git
 * message, passed through as-is: precisely the failures where a raw git error
 * still leaves the user with something to act on.
 */
export const CLONE_ERROR_CODES = [
  /** The repository has no known remote — nothing to clone from. */
  'clone.error.noRemote',
  /** The stored remote is not a plain `https://github.com/owner/repo`. */
  'clone.error.invalidRemote',
  /** The destination folder already exists and is not empty. */
  'clone.error.targetExists',
  /** `gh` is not installed, so we cannot even tell whether the user is logged in. */
  'clone.error.ghMissing',
  /** No usable GitHub login: the clone would hang or 404 on a private repo. */
  'clone.error.notAuthenticated',
  /** The key names no repository in the config. */
  'clone.error.unknownRepo',
] as const

export type CloneErrorCode = (typeof CLONE_ERROR_CODES)[number]

export function isCloneErrorCode(value: string): value is CloneErrorCode {
  return (CLONE_ERROR_CODES as readonly string[]).includes(value)
}

export interface Agent {
  id: string
  name: string
  repositories: string[]  // List of attached repository paths
  /**
   * The `repositories` table ids those paths resolve to, in attachment order.
   * Derived locally by resolveRepoIds() (src/repoMatch.ts) — a path is machine-
   * specific, this is the portable link, and it is what the backend derives the
   * agent's organization from. Empty when no path matches a configured repo.
   */
  repositoryIds?: string[]
  tsCreate?: number
  metadata?: TerminalMetadata
  splitPane?: 'left' | 'right'
  /**
   * Whether the right-hand info panel is open while THIS agent is inspected.
   *
   * Per agent, not per window: closing the panel on the agent you are reading a diff
   * in said nothing about the one you opened next, and a single flag made every
   * switch overwrite the last decision. Absent means never decided, and reads as
   * `Config.infoSidebarOnCreate` — so a brand-new agent follows the app setting, and
   * so does every agent created before this field existed.
   *
   * Rides in the `agents.metadata.__app` jsonb beside `splitPane`, which is the same
   * kind of per-agent layout state and has no column either.
   */
  infoSidebarOpen?: boolean
  /**
   * Terminal or chat, for THIS agent. Absent reads as `terminal`. Rides in
   * `metadata.__app` beside `infoSidebarOpen`.
   */
  displayMode?: AgentDisplayMode
}

export type SpotlightShortcut =
  | 'Control+Space'
  | 'Control+Shift+Space'
  | 'Alt+Space'
  | 'Alt+Shift+Space'
  | 'Control+M'
  | 'Control+Shift+M'
  | 'Alt+M'
  | 'Alt+Shift+M'

export interface SpotlightConfig {
  enabled: boolean
  shortcut: SpotlightShortcut
}

export type LaunchMode = 'plan' | 'default' | 'acceptEdits' | 'auto' | 'bypassPermissions'

/**
 * What a launch does with the prompt it was handed.
 *
 * `run` is the original behaviour and the default: the prompt rides along as
 * `claude "<prompt>"`, so the agent is already working by the time its terminal is
 * on screen. That is right for `/magic:start`, where the prompt IS the whole
 * instruction and there is nothing to add to it.
 *
 * `draft` types the prompt into Claude Code's input box and stops there — nothing
 * is sent until the person presses Return. It exists for the openings that are the
 * START of a conversation rather than an order: "discuss this issue with me" is
 * worth almost nothing without the sentence the person wanted to say about it.
 */
export type InitialPromptMode = 'run' | 'draft'

/**
 * What kind of work an agent does — the app's own notion, distinct from the status
 * it happens to be at.
 *
 * `coder` runs the implementation cycle (`/magic:start` → commit → pr → resolve →
 * done); `planner` runs `/magic:plan`, which produces a spec and a ticket and never
 * a branch or a PR; `reviewer` runs `/magic:review` on a colleague's PR, and owns
 * neither the branch nor the PR it is looking at.
 *
 * This used to be INFERRED from the status: `planning`/`planned` meant a planning
 * agent, everything else meant a coder. That worked only while the agent had already
 * announced a status, so a freshly created agent had no kind at all, and a rename of
 * either status silently changed the layout. The type is declared instead — by the
 * skills over `/metadata?type=`, and by the app at creation.
 */
// `global`: a session about no ticket in particular (a refactor, a release, questions). It
// has no step, no ticket and no workflow status; the person ticks it on in the right column.
export const AGENT_TYPES = ['coder', 'planner', 'reviewer', 'global'] as const
export type AgentType = (typeof AGENT_TYPES)[number]

/** The types a NEW session may open as, from the settings: every one of them. */
export const DEFAULT_AGENT_TYPES = AGENT_TYPES
export type DefaultAgentType = (typeof DEFAULT_AGENT_TYPES)[number]

/**
 * How the left sidebar orders its agent list, picked from the control beside the
 * "new agent" button.
 *
 * `recent` is the default and stays the recommended one: an agent keeps the row it
 * had for as long as it lives, so the list a person learned does not move under
 * their cursor. The other two are opt-in for the sessions where that matters less
 * than finding a group — a dozen agents across four repositories, or a list where
 * the ones waiting on an answer are the only ones you care about.
 */
export const AGENT_SORT_MODES = ['recent', 'status', 'repository'] as const

export type AgentSortMode = (typeof AGENT_SORT_MODES)[number]

export const DEFAULT_AGENT_SORT: AgentSortMode = 'recent'

export function isValidAgentSort(value: unknown): value is AgentSortMode {
  return typeof value === 'string' && (AGENT_SORT_MODES as readonly string[]).includes(value)
}

/**
 * Available appearances, in the order the picker shows them. Adding one is a
 * single entry here plus its colours in the renderer's theme registry — the
 * registry is typed against this list, so TypeScript refuses a theme whose
 * palette is missing. Nothing else knows the list: components name roles
 * (`bg-surface`, `text-ink`), never colours.
 */
// Ordered darkest family first, then the light one — the picker lays them out
// four to a row, so the grouping falls out of the order.
export const THEME_IDS = [
  'dark',
  'midnight',
  'espresso',
  'high-contrast',
  'light',
  'mist',
  'sepia',
  'daylight',
] as const

export type ThemeId = (typeof THEME_IDS)[number]

export const DEFAULT_THEME: ThemeId = 'dark'

/**
 * Which macOS appearance each theme belongs to. It lives here, not in the
 * renderer's registry, because the main process needs it before any window —
 * and any renderer bundle — exists: it drives `nativeTheme.themeSource`, which
 * colours the traffic lights and picks the vibrancy material. Typed as a total
 * record, so a new theme cannot be added without classifying it.
 */
export const THEME_APPEARANCE: Record<ThemeId, 'light' | 'dark'> = {
  dark: 'dark',
  midnight: 'dark',
  espresso: 'dark',
  'high-contrast': 'dark',
  light: 'light',
  mist: 'light',
  sepia: 'light',
  daylight: 'light',
}

export function isValidTheme(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value)
}

/**
 * The palettes code is highlighted in, as FAMILIES: one name, a light variant and a dark
 * one. The reader picks a family and the app's theme picks the variant, so choosing
 * Catppuccin on a dark theme and then moving to a light one paints Latte instead of
 * leaving Mocha's pale ink on a white page.
 *
 * WHY FAMILIES AND NOT THEMES. The setting this replaced let a reader pin "always dark"
 * code on a light interface, and every single-appearance palette would have reopened that:
 * Dracula has no light variant, so on a light theme it is either a black slab in a white
 * drawer or light ink on white. A family has an answer for both appearances by
 * construction, which is what lets the preview drop the palette's own background and
 * sit the code straight on the panel (`useCodeAppearance`'s `blend`).
 *
 * Each id is shiki's own theme name, resolved in the main process — see
 * `previewShikiTheme` in main/ipc/config-handlers.ts. The labels are proper names and are
 * not translated.
 *
 * The ids are the `user_settings.code_syntax` CHECK (20260928110000): adding a family is
 * an entry here AND a migration widening that list.
 */
export const CODE_SYNTAX_FAMILIES = {
  github: { label: 'GitHub', light: 'github-light', dark: 'github-dark' },
  'github-high-contrast': {
    label: 'GitHub High Contrast', light: 'github-light-high-contrast', dark: 'github-dark-high-contrast',
  },
  one: { label: 'One', light: 'one-light', dark: 'one-dark-pro' },
  vscode: { label: 'Visual Studio', light: 'light-plus', dark: 'dark-plus' },
  catppuccin: { label: 'Catppuccin', light: 'catppuccin-latte', dark: 'catppuccin-mocha' },
  'rose-pine': { label: 'Rosé Pine', light: 'rose-pine-dawn', dark: 'rose-pine' },
  'night-owl': { label: 'Night Owl', light: 'night-owl-light', dark: 'night-owl' },
  solarized: { label: 'Solarized', light: 'solarized-light', dark: 'solarized-dark' },
  gruvbox: { label: 'Gruvbox', light: 'gruvbox-light-medium', dark: 'gruvbox-dark-medium' },
  everforest: { label: 'Everforest', light: 'everforest-light', dark: 'everforest-dark' },
  kanagawa: { label: 'Kanagawa', light: 'kanagawa-lotus', dark: 'kanagawa-wave' },
  vitesse: { label: 'Vitesse', light: 'vitesse-light', dark: 'vitesse-dark' },
  ayu: { label: 'Ayu', light: 'ayu-light', dark: 'ayu-dark' },
  material: { label: 'Material', light: 'material-theme-lighter', dark: 'material-theme-darker' },
  min: { label: 'Min', light: 'min-light', dark: 'min-dark' },
} as const satisfies Record<string, { label: string; light: string; dark: string }>

export type CodeSyntaxFamily = keyof typeof CODE_SYNTAX_FAMILIES

export const CODE_SYNTAX_FAMILY_IDS = Object.keys(CODE_SYNTAX_FAMILIES) as CodeSyntaxFamily[]

/**
 * What the reader stored: a family, or `auto` — the family each interface theme is paired
 * with below. `auto` is the default and what an untouched account gets.
 */
export type CodeSyntaxChoice = 'auto' | CodeSyntaxFamily

export const DEFAULT_CODE_SYNTAX: CodeSyntaxChoice = 'auto'

/** Every value `user_settings.code_syntax` may hold: `auto`, then the families in order. */
export const CODE_SYNTAX_CHOICES: readonly CodeSyntaxChoice[] = ['auto', ...CODE_SYNTAX_FAMILY_IDS]

export function isValidCodeSyntax(value: unknown): value is CodeSyntaxChoice {
  return typeof value === 'string' && (CODE_SYNTAX_CHOICES as readonly string[]).includes(value)
}

/**
 * The family `auto` means on each interface theme — the palette whose ground and ink sit
 * closest to the window's. GitHub on the two neutral themes, which is what the preview
 * painted before the setting existed, so an untouched account sees no change there.
 *
 * A total record, like THEME_APPEARANCE: a new theme cannot be added without pairing it.
 */
export const THEME_CODE_SYNTAX: Record<ThemeId, CodeSyntaxFamily> = {
  dark: 'github',
  midnight: 'night-owl',
  espresso: 'gruvbox',
  'high-contrast': 'github-high-contrast',
  light: 'github',
  mist: 'catppuccin',
  sepia: 'solarized',
  daylight: 'github-high-contrast',
}

/** The family actually in force: the stored one, or the theme's own pairing. */
export function codeSyntaxFamily(theme: unknown, choice: unknown): CodeSyntaxFamily {
  const id = isValidTheme(theme) ? theme : DEFAULT_THEME
  return isValidCodeSyntax(choice) && choice !== 'auto' ? choice : THEME_CODE_SYNTAX[id]
}

/**
 * The shiki theme to highlight in, from the interface theme and the stored choice.
 *
 * Lives here, beside THEME_APPEARANCE, because BOTH processes have to reach the same
 * answer: the main process highlights with it, and the renderer keys its read cache on it
 * so a change of theme or of palette actually re-highlights. Two copies of this rule would
 * be a preview cached under one palette and painted in another.
 */
export function codeSyntaxTheme(theme: unknown, choice: unknown): string {
  const id = isValidTheme(theme) ? theme : DEFAULT_THEME
  return CODE_SYNTAX_FAMILIES[codeSyntaxFamily(id, choice)][THEME_APPEARANCE[id]]
}

/**
 * The size code is set in, in CSS pixels, everywhere a file or a diff is previewed.
 * 12 is the `text-xs` the preview always used. Bounded on both sides by the
 * `user_settings.code_font_size` CHECK.
 */
/**
 * Is this something `claude --model` could be handed? An alias (`opus`, `sonnet[1m]`) or a
 * full id (`claude-fable-5-1[1m]`), never anything a shell would read as more than a word.
 * The value reaches a command line, so this is the gate and `shQuote` the belt.
 */
/** A Quick Launch repository choice: `first`, `match`, or a repository key. */
export function isValidQuickLaunchRepo(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200
}

export function isValidModelName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 100
    && /^[A-Za-z0-9][A-Za-z0-9._:@/[\]-]*$/.test(value)
}

/** One entry of the model picker: what Claude Code's own `/model` offers. */
export interface ClaudeModelOption {
  /** What `--model` takes. */
  value: string
  label: string
  description?: string
  /**
   * The model id the value stands for (`opus` → `claude-opus-5-5`): what the statusLine
   * reports as `model.id`, so the one row a running agent is on can be found.
   */
  resolvedModel?: string
}

/**
 * Which pane of the split view a new agent (⌘N, the sidebar's +, the File menu) opens in.
 * `focused` is the one that has the keyboard, which is what the split always did; the two
 * others pin it to a side, for a reader who keeps one pane for the work and the other for
 * what they are watching.
 */
export const SPLIT_NEW_AGENT_PANES = ['focused', 'left', 'right'] as const

export type SplitNewAgentPane = (typeof SPLIT_NEW_AGENT_PANES)[number]

export const DEFAULT_SPLIT_NEW_AGENT_PANE: SplitNewAgentPane = 'focused'

export function isValidSplitNewAgentPane(value: unknown): value is SplitNewAgentPane {
  return typeof value === 'string' && (SPLIT_NEW_AGENT_PANES as readonly string[]).includes(value)
}

/**
 * How many Claude Code sessions may run at once, in steps of 5. Each one is a CLI process
 * with its own PTY, so the ceiling is the machine's, and 30 is as far as the setting goes.
 */
export const MAX_SESSIONS_OPTIONS = [5, 10, 15, 20, 25, 30] as const

/** Never chosen: 15, the first step at or above the 12 the app was capped at before it could be set. */
export const DEFAULT_MAX_SESSIONS = 15

export function isValidMaxSessions(value: unknown): value is number {
  return typeof value === 'number' && (MAX_SESSIONS_OPTIONS as readonly number[]).includes(value)
}

/**
 * After how many minutes alone an agent's Claude Code is put to sleep to free its memory,
 * and resumed when it is opened (main/pty/idle-sleep.ts). 0 never puts one to sleep.
 */
export const SESSION_SLEEP_OPTIONS = [0, 5, 15, 30, 60, 120] as const

/** Never chosen: a quarter hour, what the sleep shipped with. */
export const DEFAULT_SESSION_SLEEP_MINUTES = 15

export function isValidSessionSleepMinutes(value: unknown): value is number {
  return typeof value === 'number' && (SESSION_SLEEP_OPTIONS as readonly number[]).includes(value)
}

export const CODE_FONT_SIZES = [11, 12, 13, 14, 15, 16] as const

export const DEFAULT_CODE_FONT_SIZE = 12

export function isValidCodeFontSize(value: unknown): value is number {
  return typeof value === 'number' && (CODE_FONT_SIZES as readonly number[]).includes(value)
}

/**
 * Settings → Workflow: how far a repository's flow may run on its own on THIS person's
 * machine. The flow is the repository's, shared by its members; these are the person's,
 * applied by `applyChainPolicy` (workflow/next.ts) to every chain `/workflow/next` hands out.
 */
export const WORKFLOW_CONFIRM_CHAINS = ['never', 'custom', 'always'] as const
export type WorkflowConfirmChain = (typeof WORKFLOW_CONFIRM_CHAINS)[number]

/** How many steps may chain in a row, with no prompt typed in between. 0 = no limit. */
export const WORKFLOW_CHAIN_LIMITS = [3, 5, 10, 0] as const

export const WORKFLOW_MISSING_SKILLS = ['stop', 'skip'] as const
export type WorkflowMissingSkill = (typeof WORKFLOW_MISSING_SKILLS)[number]

export interface WorkflowSettings {
  /** Ask before a chain: never (what it always did), before one into a custom step, or always. */
  confirmChain?: WorkflowConfirmChain
  /** One of WORKFLOW_CHAIN_LIMITS. */
  chainLimit?: number
  /** A chain into a skill this machine does not have: held back, or stepped over. */
  missingSkill?: WorkflowMissingSkill
  /**
   * Carry out the repository's actions (a Slack message once the PR is created). On unless
   * the person turns it off: an action speaks through their own MCP servers, in their name,
   * and a link into one asks first unless the admin made it automatic.
   */
  runActions?: boolean
}

/** What an absent field means. Five in a row is more than the default flow ever chains, and a loop never gets past it. */
export const DEFAULT_WORKFLOW_SETTINGS: Required<WorkflowSettings> = { confirmChain: 'never', chainLimit: 5, missingSkill: 'stop', runActions: true }

export function isValidWorkflowConfirmChain(value: unknown): value is WorkflowConfirmChain {
  return typeof value === 'string' && (WORKFLOW_CONFIRM_CHAINS as readonly string[]).includes(value)
}

export function isValidWorkflowChainLimit(value: unknown): value is number {
  return typeof value === 'number' && (WORKFLOW_CHAIN_LIMITS as readonly number[]).includes(value)
}

export function isValidWorkflowMissingSkill(value: unknown): value is WorkflowMissingSkill {
  return typeof value === 'string' && (WORKFLOW_MISSING_SKILLS as readonly string[]).includes(value)
}

/** Every field resolved: the stored value when valid, the default otherwise. */
export function resolveWorkflowSettings(settings: WorkflowSettings | undefined): Required<WorkflowSettings> {
  return {
    confirmChain: isValidWorkflowConfirmChain(settings?.confirmChain) ? settings.confirmChain : DEFAULT_WORKFLOW_SETTINGS.confirmChain,
    chainLimit: isValidWorkflowChainLimit(settings?.chainLimit) ? settings.chainLimit : DEFAULT_WORKFLOW_SETTINGS.chainLimit,
    missingSkill: isValidWorkflowMissingSkill(settings?.missingSkill) ? settings.missingSkill : DEFAULT_WORKFLOW_SETTINGS.missingSkill,
    runActions: typeof settings?.runActions === 'boolean' ? settings.runActions : DEFAULT_WORKFLOW_SETTINGS.runActions,
  }
}

/** The languages Settings → Code & reviews previews a palette in (main/code-sample.ts). */
export const CODE_SAMPLE_LANGUAGES = [
  { id: 'ts', label: 'TypeScript' },
  { id: 'py', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'rs', label: 'Rust' },
] as const

export type CodeSampleLanguage = (typeof CODE_SAMPLE_LANGUAGES)[number]['id']

/**
 * A sample highlighted in the palette in force, ready for `CodeView`. `highlightedHtml`
 * is null when shiki failed, in which case CodeView falls back to the plain text.
 */
export interface CodeSample {
  content: string
  highlightedHtml: string | null
  /** The shiki theme it was painted in — what the renderer keys its request on. */
  shikiTheme: string
}

/**
 * Languages the interface is available in, in the order the picker shows them.
 * Adding one is an entry here plus its catalogue in src/i18n — the catalogue is
 * typed against the English one, so TypeScript refuses a language whose
 * translation is incomplete.
 *
 * This is the APPLICATION locale only. It has nothing to do with the per-repo
 * `languages.{commit,pullRequest,…}` settings (which language Claude writes a
 * commit message in) nor with profile.md's `languages`.
 */
export const LANGUAGE_IDS = ['en', 'fr'] as const

export type LanguageId = (typeof LANGUAGE_IDS)[number]

export const DEFAULT_LANGUAGE: LanguageId = 'en'

/**
 * The BCP-47 tag each language formats dates and numbers with. It lives here,
 * next to the ids, because the main process needs it too — notifications are
 * composed before any renderer exists. Typed as a total record, so a new
 * language cannot be added without giving it a locale.
 */
export const LANGUAGE_LOCALE: Record<LanguageId, string> = {
  en: 'en-US',
  fr: 'fr-FR',
}

export function isValidLanguage(value: unknown): value is LanguageId {
  return typeof value === 'string' && (LANGUAGE_IDS as readonly string[]).includes(value)
}

/**
 * Interface scale, as an Electron zoom factor. The steps are what the +/−
 * buttons and ⌘+ / ⌘− walk through; any value in range is accepted, since the
 * OS and the menu can land on one of their own.
 */
export const ZOOM_STEPS = [0.8, 0.9, 1, 1.1, 1.25, 1.5] as const

export const DEFAULT_ZOOM = 1
export const MIN_ZOOM = ZOOM_STEPS[0]
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1]

export function clampZoom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_ZOOM
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

/** The step above or below `value`, or `value` itself at either end. */
export function nextZoom(value: number, direction: 1 | -1): number {
  const steps = direction === 1 ? ZOOM_STEPS : [...ZOOM_STEPS].reverse()
  // A small epsilon: zoom factors arrive as floats and 1.1 is never exactly 1.1.
  return steps.find((step) => direction * (step - value) > 0.001) ?? clampZoom(value)
}

export interface Config {
  version: string
  repositories: Record<string, RepositoryConfig>
  /**
   * Absent = never chosen; the app applies DEFAULT_THEME. The interface scale
   * is deliberately NOT here: it compensates for a particular display, so it
   * stays on the machine (see main/appearance.ts) rather than following the
   * account onto a laptop with a different screen.
   */
  theme?: ThemeId
  /** Absent = never chosen; the app applies DEFAULT_LANGUAGE. Like the theme, it
   *  follows the account rather than the machine — reading the app in French is
   *  a property of the person, not of the screen. */
  language?: LanguageId
  /**
   * Whether Claude Code in the terminal panes is repainted to match `theme`.
   * Absent = on: without it, a light theme leaves parts of the transcript white
   * on white, which reads as a bug rather than as a setting nobody enabled.
   * Follows the account like the theme it tracks — see main/claude-theme.ts.
   */
  syncClaudeTheme?: boolean
  /**
   * The palette code is highlighted in — a family, whose variant the theme picks. Absent =
   * DEFAULT_CODE_SYNTAX, the theme's own pairing. Follows the account for the same reason
   * the theme does: it is a reading preference, not a property of the screen.
   */
  codeSyntax?: CodeSyntaxChoice
  /** Code's size in pixels. Absent = DEFAULT_CODE_FONT_SIZE. Follows the account too. */
  codeFontSize?: number
  /** Settings → Workflow. Absent fields = DEFAULT_WORKFLOW_SETTINGS. Follows the account. */
  workflow?: WorkflowSettings
  splitEnabled?: boolean
  splitActive?: boolean
  /** Where a new agent opens while the window is split. Absent = `focused`. */
  splitNewAgentPane?: SplitNewAgentPane
  autoStartAtLogin?: boolean
  integrations?: {
    github: true
    atlassian?: boolean
  }
  spotlight?: SpotlightConfig
  /**
   * Where Quick Launch opens its agent: `first` (absent, what it always did), `match`
   * (the repository whose keywords the prompt names), or a key of `repositories`. See
   * quickLaunchRepo.ts.
   */
  quickLaunchRepo?: string
  /** Start the agent without bringing the main window forward. Absent = false. */
  quickLaunchBackground?: boolean
  /** A launch mode for Quick Launch alone. Absent = the Agents page's `launchMode`. */
  quickLaunchLaunchMode?: LaunchMode
  /** The sidebar drawn as icons only. Absent = false, the wide column. */
  sidebarCompact?: boolean
  launchMode?: LaunchMode
  /**
   * What a NEW agent is, when nothing says otherwise. Absent = never chosen, and
   * the app applies `coder` — which is what every agent was before planning
   * existed. Follows the account like the theme: which kind of work you usually
   * start is a property of the person, not of the machine.
   */
  defaultAgentType?: DefaultAgentType
  /**
   * The Claude model a NEW agent is launched on, passed to the CLI as `--model`. Absent =
   * never chosen, and no flag is passed: the CLI's own default applies, i.e. whatever
   * `/model` is set to in Claude Code. The legal values are not a list this app ships —
   * they are what the installed CLI offers (see `claude:listModels`), so this is only
   * checked for being a model NAME (`isValidModelName`), never against an enum.
   */
  defaultModel?: string
  /**
   * Whether archiving an agent (⌘W, the title bar's button) asks first. Absent = on,
   * which is what it always did; only an explicit false archives at once.
   */
  confirmAgentArchive?: boolean
  /**
   * How the left sidebar orders its agents. Absent = never chosen, and the app
   * applies `recent` — the order the list has always had. Follows the account
   * like the theme: how you like to read your own list of work is a property of
   * the person, not of the machine.
   */
  agentSort?: AgentSortMode
  /** How many sessions may run at once. Absent = DEFAULT_MAX_SESSIONS. Follows the account. */
  maxSessions?: number
  /** Minutes alone before an agent's Claude Code sleeps; 0 = never. Absent = DEFAULT_SESSION_SLEEP_MINUTES. */
  sessionSleepMinutes?: number
  /**
   * The repository the Tasks board opens on — a key of `repositories` above.
   *
   * Absent = never chosen, and the board falls back to the first repository it has
   * something to show for. A key that no longer resolves does the same, which is
   * why this is not validated on the way in: the legal values are this account's own
   * repository keys, and they change whenever one is added, renamed or dropped. See
   * supabase/migrations/20260911100000_user_settings_tasks_repo.sql.
   *
   * Follows the account like the theme, and for a stronger reason than most: the app
   * keeps no local config file at all, so this is the only place a picked repository
   * can survive the process being killed.
   */
  tasksRepo?: string
  /**
   * The repository the Plans list is narrowed to — a `public.repositories` id, NOT a key
   * of `repositories` above: a plan is bound to the cloud row its spec resolved to.
   *
   * Absent = all repositories, which is both the default view and what an id that no
   * longer resolves falls back to. That is why it is not validated on the way in: the
   * legal values are the uuids of the repositories this account can currently see, and
   * they change whenever one is added, shared or dropped. See
   * supabase/migrations/20260911110000_user_settings_plans_repo.sql.
   *
   * Follows the account like `tasksRepo`, and for the same stronger reason: the app
   * keeps no local config file at all, so this is the only place a chosen filter can
   * survive the process being killed.
   */
  plansRepo?: string
  usageCardEnabled?: boolean    // show the Claude usage gauges in the account menu
  usageCardMinimized?: boolean  // unused since the gauges moved to the account menu; kept for the cloud row
  agentContextEnabled?: boolean // show the agent's context/session card in the right sidebar
  agentContextMinimized?: boolean // that card collapsed to its context gauge only
  // Activity recording, ON by default: an aggregated usage snapshot is written to
  // usage_events at session end, alongside activity_events and skill_invocations.
  // Only an EXPLICIT false stops it (absent = never touched = on), so every gate
  // tests `=== false`. Gates WRITING your own data only — reading the org
  // aggregate is open to any member regardless of this flag, and the `agents`
  // table syncs regardless too (that is what powers the live Team view).
  usageLogsEnabled?: boolean
  /**
   * Whether a NEWLY created agent shows the right-hand info panel.
   *
   * ON by default, so absent = never touched = open, and every gate tests
   * `=== false`. It is the fallback the renderer resolves `Agent.infoSidebarOpen`
   * against, which means it also governs every agent created before that field
   * existed — and stops governing an agent the moment its own panel is toggled.
   */
  infoSidebarOnCreate?: boolean
  /**
   * How an agent nobody has switched is shown: its `Agent.displayMode` wins. Absent
   * reads as `terminal`, which is what every agent was before the chat view existed.
   */
  defaultDisplayMode?: AgentDisplayMode
  /**
   * Whether the chat view keeps the prompt of the turn being read pinned at its top.
   * OFF by default, so absent = never touched = not pinned, and the gate tests `=== true`.
   */
  chatStickyPrompt?: boolean
  /** See CHAT_SEND_KEYS and its siblings. Absent = the first value of each list. */
  chatSendKey?: ChatSendKey
  chatToolDetail?: ChatToolDetail
  chatDiffs?: ChatDiffDisplay
  chatTimestamps?: ChatTimestamps
  /** The fill of the user's prompts in the chat. Absent = DEFAULT_CHAT_PROMPT_COLOR. */
  chatPromptColor?: ChatPromptColor
  /**
   * Whether `/magic:plan` sessions (the spec and the tickets it produced) are
   * uploaded to the cloud. ON by default, like usageLogsEnabled above, so only an
   * EXPLICIT false opts out.
   *
   * It gates the UPLOAD alone: the spec file is written to the repository either
   * way, and the in-app signal that it changed keeps firing, so turning this off
   * degrades nothing local.
   */
  planSyncEnabled?: boolean
  prReviews?: {
    enabled?: boolean
    pollIntervalMs?: number
    autoLaunchSkills?: boolean
  }
  /**
   * OS notifications. Everything defaults to ON, so an absent block is an app
   * that notifies exactly as it always has — only an explicit `false` silences
   * anything.
   *
   * `enabled` is the master and is checked at the single sink in main/index.ts,
   * which is why it covers kinds that have no switch of their own (a colleague
   * picking up a ticket, the daily digest). The per-kind flags below are checked
   * where the notification is produced.
   *
   * The two `pr*` flags cover the two PR notifications, which come from two
   * different places and are therefore two switches rather than one: `prReview`
   * is the local watcher reporting a review status change on a PR you have open
   * in the app, `prChangesRequested` is the team realtime stream telling you a
   * reviewer asked for changes on one of yours.
   */
  notifications?: {
    enabled?: boolean
    agentWaiting?: boolean
    agentCompleted?: boolean
    prReview?: boolean
    prChangesRequested?: boolean
  }
  // Optional daily team digest (opt-in, default OFF): a single OS notification at
  // 9:00 local summarizing yesterday's team activity (merged PRs / tickets done).
  dailyDigest?: {
    enabled: boolean
  }
}

/**
 * Identity of one machine running the app, recorded in `app_installations` on
 * every launch so the DB always holds the version each user actually runs.
 * `deviceId` is DERIVED (hashed hostname|platform|arch) rather than stored
 * locally — the database is the single source of truth and the app persists
 * nothing on disk to key this row by.
 */
export interface AppInstallationInfo {
  deviceId: string
  deviceName?: string
  appVersion: string
  platform?: string
  arch?: string
}

/** Why the skills update failed, as a closed code: an error's message may quote a path. */
export type SkillsUpdateErrorCode = 'network' | 'http' | 'disk' | 'unknown'

/**
 * The health report of one Mac (`machine_health_reports.report`, #415), built by
 * `buildHealthReport` in main/setup/health-report.ts, the only place that may fill it.
 *
 * NULL MEANS UNKNOWN, everywhere, and never "no": a check that ran out of time says nothing
 * about what it was checking, and a diagnosis that read it as "absent" would send someone to
 * install a tool they have.
 *
 * Nothing in here may be a sentence, a path, a URL or a name the person chose. Ids, closed
 * codes, booleans and versions only.
 */
export interface MachineHealthReport {
  /** `26.0.1`. */
  macosVersion: string | null
  appVersion: string | null
  tools: {
    id: PrerequisiteId
    installed: boolean | null
    version: string | null
    /** Below the minimum version the app asks for. */
    outdated: boolean | null
  }[]
  /** `gh auth status` passes. Whose account it is stays on the machine. */
  gh: { signedIn: boolean | null }
  mcp: {
    /** False when the registry could not be read: no `registration` is then known. */
    registryReadable: boolean
    /** Whether `claude mcp list` answered. Null when no answer of it is at hand. */
    checkOk: boolean | null
    /** The servers the app knows, never one of the person's own. */
    servers: {
      id: McpServerId
      registration: McpServerStatus['state'] | null
      health: McpServerHealth['state'] | null
    }[]
  }
  skillsUpdate: {
    /** Whether an `updateSkills()` run has finished since launch. False says nothing of `error`. */
    finished: boolean
    /** The list of files could not be read: no skill was updated. */
    error: SkillsUpdateErrorCode | null
  }
  /** The skills WE ship, all of them, in every report. */
  skills: {
    name: string
    installed: boolean | null
    /** The version in the title of its SKILL.md. */
    version: string | null
    /** Why this one did not update fully, in the last run. */
    error: SkillsUpdateErrorCode | null
  }[]
  /**
   * The configured repositories, by `repositories.id`. The path is bound per USER and not per
   * Mac (`repository_paths`), so on a second Mac `hasPath: true, folderExists: false` is the
   * normal state of a repository that was only ever cloned on the first one.
   */
  repositories: {
    id: string
    hasPath: boolean
    /** Null when there is no path to look at, or when the system would not say. */
    folderExists: boolean | null
  }[]
}

/** One report, addressed: whose, which machine, and when the check behind it ran. */
export interface HealthReportSubmission {
  /** The account the report was BUILT for. Refused if it is no longer the signed-in one. */
  userId: string
  deviceId: string
  /** Epoch ms. */
  checkedAt: number
  report: MachineHealthReport
}

// ---------------------------------------------------------------------------
// Cloud: auth & organization (optional — the app works fully without any of it)
// ---------------------------------------------------------------------------

export type MembershipRole = 'user' | 'admin'

export type InvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired'

// `SettingsTab` lives beside the window it names, in renderer/components/SettingsModal.tsx.

/**
 * A menu item the main process cannot act on alone.
 *
 * The native menu is built in the main process, but "open Skills" or "create an
 * agent" are renderer state — so these four travel over IPC and are replayed
 * against the store, exactly as the tray already does with its own commands.
 */
export type MenuCommand = 'new-agent' | 'tasks' | 'skills' | 'plans' | 'account' | 'toggle-sessions' | 'toggle-info' | 'archive-session'

/** Signed-in cloud user identity (subset of the Supabase session). */
export interface CloudUser {
  id: string
  email?: string
}

/** Result of any auth query. `enabled` is false when Supabase env is missing. */
export interface AuthStatus {
  enabled: boolean
  loggedIn: boolean
  user?: CloudUser
}

/**
 * One device or browser signed in to the account, as the Security & Access page lists it
 * (`list_account_sessions`). `userAgent` is what the client sent when it signed in, raw:
 * `sessionAgent.ts` turns it into a name. Dates are ISO strings.
 */
/** Where an IP address roughly is (`main/cloud/ipLocation`). The country as an ISO code. */
export interface IpLocation {
  city: string | null
  countryCode: string | null
}

export interface AccountSession {
  id: string
  userAgent: string | null
  ip: string | null
  /** Looked up from `ip`; null when it could not be, or the address is private. */
  location: IpLocation | null
  createdAt: string | null
  lastUsedAt: string | null
  isCurrent: boolean
}

/**
 * The account facts the Account tab's card draws that are not in `AuthStatus` — read
 * once, together, because they come off one row.
 *
 * ONE CALL AND NOT THREE. The card needs the handle and the password date, and both
 * live on the caller's `profiles` row; two channels would be two round trips to read
 * one row, and they could disagree with each other by however long the second took.
 * The photo is NOT here, deliberately: those are bytes, they travel on their own
 * channel, and they are shared with two surfaces this card knows nothing about (see
 * `renderer/hooks/useAvatar`).
 *
 * EVERY FIELD IS NULLABLE AND NULL IS A STATE, a different one per field:
 *
 *   * `username` — no handle picked. The card falls back to the email address.
 *   * `passwordChangedAt` — no change RECORDED, which is weaker than "never changed":
 *     the column postdates most accounts, so a password changed last year reads as
 *     null forever. The card says only what that supports.
 *   * `accountCreatedAt` — the session could not be read. It is the FALLBACK date the
 *     password line falls back to, so its absence simply removes the line.
 *   * `avatarUpdatedAt` — no photo, or its date could not be read. The photo BYTES do
 *     not travel with this (see above); only the date the object was last written.
 *
 * `avatarUpdatedAt` IS THE ONE FIELD NOT RECORDED BY THIS APP. It is Storage's own
 * `updated_at` on the object, which makes it ground truth rather than a column someone
 * has to remember to write: it cannot drift from the photo because it IS the photo's
 * row. `passwordChangedAt` would be the same kind of fact if GoTrue kept one, and the
 * reason it is a column of ours is precisely that GoTrue does not.
 *
 * Every date is an ISO 8601 string and not a `Date`: they cross the preload bridge, and
 * structured clone would survive a Date while every other date in this app's IPC is a
 * string. The renderer formats them with the active locale.
 */
export interface AccountSettings {
  username: string | null
  passwordChangedAt: string | null
  accountCreatedAt: string | null
  avatarUpdatedAt: string | null
}

export interface Org {
  id: string
  name: string
  createdBy?: string
  role: MembershipRole
}

export interface Member {
  userId: string
  email?: string
  role: MembershipRole
  createdAt?: string
  /**
   * Storage object path of this member's photo, absent when they have none. A PATH and
   * never the bytes: the `avatars` bucket is private, so this is only useful to the main
   * process — which is exactly the point. It rides along on the roster (a short string,
   * free) so a caller that does draw faces can decide WHICH photos to download without
   * issuing the roster RPC a second time; the base64 itself stays on its own channel,
   * for the reason `listMemberAvatars` gives.
   */
  avatarPath?: string
}

// ---------------------------------------------------------------------------
// Cloud: org-wide agents roster + realtime (team dashboard "who is working on
// what"). Distinct from the LOCAL `Agent` shape above: an OrgAgent describes a
// teammate's agent as seen over the org roster / realtime feed, keyed by the DB
// row uuid (NOT the app-level metadata.__app.id). It is READ-ONLY — it never
// feeds the local terminal-restoration cache.
// ---------------------------------------------------------------------------
/**
 * Compact per-repository PR review summary for a teammate's agent, sourced from
 * the agent row's metadata.repositoryMetadata (already synced org-wide by the
 * PRReviewWatcher). Read-only; surfaced on the Team page so a teammate's open
 * pull request is one click away without opening their agent.
 */
export interface OrgAgentPRReview {
  /** Repository path key from repositoryMetadata (owner's local path). */
  repo: string
  prUrl?: string
  status?: RepositoryMetadata['prReviewStatus']
  reviewers?: string[]
  merged?: boolean
  closed?: boolean
}

export interface OrgAgent {
  /** The `agents` table row id (uuid). Reconcile realtime events by this. */
  id: string
  /** owner membership user id (auth.users id), or null when ownership was cleared. */
  ownerId: string | null
  /**
   * The organization this agent's work belongs to, DERIVED by the backend from
   * its repositories. Null when it only touches personal repos — such an agent
   * is visible to its owner alone.
   */
  orgId: string | null
  /** Resolved in the renderer from the org member list (owner_id → email). */
  ownerEmail?: string
  name: string
  /**
   * The human title the owner gave the agent (metadata.title), when they set
   * one. Preferred over `name` for display — `name` is the generated terminal
   * label ("Claude 3"), which says nothing about the work.
   */
  title?: string
  ticketId?: string
  status?: string
  /** What kind of session it is. Raw from the row: absent reads as `coder`. */
  type?: string
  repositories: string[]
  /**
   * The `repositories` table ids this agent is attached to (agent_repositories),
   * in attachment order. The portable link — a teammate's paths mean nothing on
   * our machine. Absent on rows delivered by realtime, which carry the agent row
   * alone; consumers keep the ids they already had rather than lose the link.
   */
  repositoryIds?: string[]
  /** PR review state per repo, distilled from metadata.repositoryMetadata. */
  prReviews?: OrgAgentPRReview[]
  /** ISO timestamp of the last write (agents.updated_at). */
  updatedAt?: string
}

/** Realtime channel health for the org-agents subscription. */
export type RealtimeStatus = 'live' | 'reconnecting'

/**
 * A single org-agents realtime change forwarded to the renderer. `id` is always
 * the DB row uuid (present for every event, including DELETE) so the renderer
 * can reconcile by uuid; `agent` carries the mapped row for INSERT/UPDATE only.
 */
export interface OrgAgentChange {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE'
  id: string
  agent?: OrgAgent
}

// ---------------------------------------------------------------------------
// Cloud: /magic:plan sessions. One row per spec file, plus the tickets it created.
// Writing is gated by Config.planSyncEnabled, ON by default (an explicit false opts
// out); the whole upload path lives in the main process (main/store/plan-sync.ts) —
// the skill only pings it, and never talks to Supabase itself.
// ---------------------------------------------------------------------------

/**
 * One `/magic:plan` session, as `public.plan_sessions` holds it.
 *
 * Keyed on `specKey` — a hash of the spec's absolute path — rather than on the path
 * itself: the row is readable by the whole organization, and an absolute path
 * carries the author's home directory.
 */
export interface PlanSession {
  id: string
  ownerId: string
  /** The repository the spec was written in, when its path resolved to one. */
  repoId?: string
  /**
   * DERIVED from `repoId` by a trigger — the client never sends it. Selected but
   * never trusted, exactly like AgentRow.org_id.
   */
  orgId?: string
  /** `agents.id` uuid of the agent that planned. Null once that agent is archived. */
  agentId?: string
  /**
   * The plan's short human id — `#7` — sequential within its organization, or within
   * its owner when it has none. Assigned by the database, never by the app: see the
   * 20260912100000 migration, which also explains the one case where it moves.
   *
   * Optional ONLY for a row written before that migration, or read through a projection
   * that does not select it (`PlanTicketOrigin`). Everything that draws a badge from it
   * renders nothing when it is absent, rather than inventing a number.
   */
  number?: number
  /** Spec filename minus its `spec-` prefix and `.md` suffix. */
  slug: string
  /** sha256 of the spec's absolute path. See specKeyFor in main/store/plan-sync.ts. */
  specKey: string
  title?: string
  /** The body of the spec's `## Idea` section, extracted at upload time. */
  idea?: string
  /** The spec markdown. Absent on a session whose spec was never written. */
  spec?: string
  /**
   * Whether the spec file was PAST THE UPLOADER'S CEILING, and its content therefore
   * never sent (`MAX_SPEC_BYTES`, main/store/spec-file.ts).
   *
   * The other half of an absent `spec`, and the reason it is a column rather than
   * something the detail view could work out: the two silences look identical from
   * here — no markdown — and only the machine that read the file knows which it is.
   * Non-optional because the column is `not null default false`, so every row answers.
   */
  specOversize: boolean
  status: string
  /**
   * When the spec CONTENT was last uploaded — not when the row last changed.
   * `updatedAt` cannot serve here: the org-derivation trigger bumps it, which
   * would make a row look fresher than a spec that really did change.
   */
  specSyncedAt?: string
  createdAt?: string
  updatedAt?: string
  /**
   * Who besides the author may see the plan and set its status (20260924090000). `personal` for every
   * plan created since that migration (the column's default); `org` on every row written
   * before it, which the migration backfilled.
   */
  editPolicy: PlanEditPolicy
  /**
   * Whether THE READER may set this plan's status, and may change who else can. The spec is
   * nobody's to edit here: it is the author's agent's alone (20261222090000). Asked of the
   * database (`viewer_can_edit` / `viewer_can_manage`, computed columns) rather than worked
   * out here from the roster, so the page offers exactly what the UPDATE policy would let
   * through. False when the read predates the columns: offering nothing is the safe miss.
   */
  viewerCanEdit: boolean
  viewerCanManage: boolean
}

/**
 * Who besides its author may see a plan and set its status. `personal`: nobody, the organization does
 * not even see it (the default for a new plan, and only the author may set or leave it).
 * Otherwise the whole organization reads it, and sets its status as the word says: every member,
 * its admins only, or its admins and the members invited one by one (`plan_collaborators`).
 * See 20260924090000. In the order the picker lists them.
 */
export const PLAN_EDIT_POLICIES = ['personal', 'org', 'admins', 'invited'] as const
export type PlanEditPolicy = (typeof PLAN_EDIT_POLICIES)[number]

export function isPlanEditPolicy(value: unknown): value is PlanEditPolicy {
  return typeof value === 'string' && (PLAN_EDIT_POLICIES as readonly string[]).includes(value)
}

/** One ticket a plan proposes, before it is filed: its title and whether it is the epic. */
export interface PlanProposedTicket {
  title: string
  kind: 'epic' | 'story'
}

/**
 * One ticket a planning session created, as `public.plan_tickets` holds it.
 *
 * `session_id` is deliberately absent: it is a server-generated uuid the desktop
 * never sees, so the store resolves it from `(owner_id, spec_key)` at write time.
 */
export interface PlanTicket {
  /** Tracker id — "PROJ-12" on Jira, "#194" on GitHub. */
  key: string
  url: string
  title?: string
  kind: 'epic' | 'story'
  /** The epic this story hangs under, by `key`. Absent on an epic or a lone story. */
  parentKey?: string
}

/**
 * One ticket as it comes BACK out of `public.plan_tickets` — the detail view's shape,
 * and deliberately not `PlanTicket` above.
 *
 * The two look alike and are not the same object. `PlanTicket` is what the SKILL sends:
 * a ticket it has just filed, so its `url` and its `kind` are known, and there is no
 * session id because the row does not exist yet (the store resolves it from
 * `(owner_id, spec_key)` at write time). This one is what an org member READS: the
 * session id is the whole point of it, every text column is nullable because a row may
 * have been written by another version of the app, and `kind` has already been narrowed
 * from the free text the column holds.
 *
 * THAT NARROWING HAPPENS IN `main/cloud/plans.ts`, not in the renderer module that
 * groups these. Same division as `PlanSession.status` and for the same reason: the cloud
 * read is where a row becomes a typed object in this app, and the ported renderer module
 * (`renderer/utils/planRows.ts`) diverges from its webapp original precisely by not
 * doing row mapping. A story whose `kind` is a word this build has never heard of reads
 * as a story — the leaf — because calling it an epic would invent a parent for others.
 */
export interface PlanTicketRead {
  sessionId: string
  /** Tracker id — "PROJ-12" on Jira, "#194" on GitHub. The row's identity with the session. */
  key: string
  /** Absent when the tracker returned a key but no browse link. Checked again before it is linked. */
  url?: string
  title?: string
  kind: 'epic' | 'story'
  /** The epic this story hangs under, by `key`. Absent on an epic or a lone story. */
  parentKey?: string
  /** What the tree is ordered by, so the stories read in the order they were filed. */
  createdAt?: string
}

/**
 * The plan a ticket CAME OUT OF, as the ticket's own page names it.
 *
 * The four naming fields and nothing else. `id` is what the deep link opens the Plans
 * page on, and the other three are exactly what `planLabel` needs: a plan is called by
 * its title, falling back to its slug and then to its spec key, and the ticket page must
 * call it what the list calls it. Sending a resolved string instead would have put a
 * second copy of that fallback chain in the main process, free to answer differently
 * from the one the list uses.
 *
 * `null` from the read when no plan filed this ticket — much the commonest answer, since
 * most tickets were filed by hand.
 */
export type PlanTicketOrigin = Pick<PlanSession, 'id' | 'title' | 'slug' | 'specKey'>

/**
 * One plan ticket's state AS ITS TRACKER REPORTS IT RIGHT NOW, never as `plan_tickets`
 * remembers it.
 *
 * The column does not exist, and adding one would be the wrong fix: a plan is filed once
 * and then the tickets live their own life — closed, moved through a sprint, reopened —
 * so a status written at creation time would be a number that was true for an afternoon
 * and misleading ever after. This is read live, batched, when the plan's page opens.
 *
 * DISCRIMINATED BY TRACKER for `TaskSelection`'s reason: GitHub has two states and Jira
 * has as many as the site defines, coloured by a CATEGORY rather than by a name. Folding
 * them into one string would make every renderer re-derive which it was looking at, and
 * the two pills are already drawn by two different components.
 */
export type PlanTicketState =
  | { tracker: 'github'; state: 'OPEN' | 'CLOSED' }
  | { tracker: 'jira'; name: string; category: JiraStatusCategory }

/**
 * Every state one plan's tickets are in, by the key `plan_tickets` holds — `#412`,
 * `PROJ-1234`, exactly as the row spells it, so the renderer looks a row up by the
 * string it already has.
 *
 * A KEY THAT IS ABSENT IS NOT A FAILURE AND NOT A CLOSED TICKET: it is "no answer",
 * which is the honest state for a repository this machine has not configured, a tracker
 * it has no credential for, a ticket deleted since, and a read that failed. All four
 * render identically — the row simply carries no pill — which is why they are one state
 * here rather than an error union nothing would branch on.
 */
export type PlanTicketStates = Record<string, PlanTicketState>

/**
 * The ticket an agent works on, as the coder column's identity header shows it: its
 * title, where its tracker says it stands, and who it is assigned to. Read one ticket at a
 * time by `tasks:ticketHeader`, so three small fields rather than the detail panel's body
 * and comments.
 */
export interface TicketHeader {
  title: string
  state: PlanTicketState
  /**
   * The assignee's display name (Jira), or name then login (GitHub). Absent when nobody
   * is assigned. A name only: the renderer's CSP blocks remote avatars.
   */
  assignee?: string
}

/**
 * A spec upload. The store resolves everything else — the slug, the spec key, the
 * repository, the title and the status — from `specPath` and from the agent, so a
 * caller (and the offline spool) only has to carry these.
 */
export interface PlanSpecInput {
  /** app agent id ("claude-…"), mapped to the agents.id uuid by the store. */
  agentId: string
  /** ABSOLUTE path to the spec file. Hashed into `spec_key`, never stored raw. */
  specPath: string
  /**
   * The spec markdown. Absent when the file does not exist YET — the session row is
   * still created, which is what records a plan whose agent was closed before any
   * spec was written. An absent spec leaves the stored one untouched.
   */
  spec?: string
  /**
   * Whether the file was read and found too large — the one refusal worth recording
   * rather than swallowing. Sent `true` with no `spec` beside it, and `false` on every
   * successful read, so a spec cut back under the ceiling clears the flag.
   *
   * OPTIONAL, and it has to be: three callers build an input without consulting a file
   * at all (`savePlanTickets`, the outbox's session creation, `recordPlanSession`), and
   * a required boolean would make them assert something they did not measure. Absent
   * means "this write has no opinion", which the store turns into an omitted column —
   * see `planSessionRow`.
   */
  specOversize?: boolean
}

/** The tickets of ONE planning session, identified the same way as a spec upload. */
export interface PlanTicketsInput {
  agentId: string
  specPath: string
  tickets: PlanTicket[]
}

/**
 * A repository as the Plans list needs it: the name a card prints, and the id the
 * filter matches sessions on. Nothing else — this is not `RepositoryConfig`, which is
 * keyed locally and knows about paths, while a plan is bound to the CLOUD row's uuid.
 */
export interface PlanRepoRef {
  id: string
  name: string
}

/**
 * Everything the Plans page renders, unaggregated — the read `plans:list` answers with.
 *
 * Unaggregated on purpose: assembling the cards is `renderer/utils/planRows.ts`'s job,
 * so the sort, the filter and the empty states stay view concerns that can be tested
 * without a Supabase client. Same division as the webapp's `lib/planSessions.ts` /
 * `lib/planSessionRows.ts`.
 *
 * NO ORG FILTER is applied anywhere on the way here: RLS on `plan_sessions` already
 * returns exactly what the reader may see — their own sessions, plus every session on a
 * repository shared with one of their organizations.
 */
export interface PlanOverview {
  sessions: PlanSession[]
  /**
   * The session each ticket belongs to, one id per ticket — the counts on the rows,
   * tallied by `buildPlanCards`. A bare id and nothing around it: the list prints a
   * NUMBER, so pulling a few hundred hydrated ticket rows across the bridge to render
   * thirty of them would be paying for a column nothing shows.
   */
  ticketSessionIds: string[]
  /**
   * The session each COMMENT belongs to, one id per comment — the same shape and the same
   * reason as the tickets above, for the second count a row carries.
   *
   * REPLIES ARE IN IT. What the row says is how much has been said about the plan, and an
   * answer to a comment is something that was said; threading it is the detail page's job.
   */
  commentSessionIds: string[]
  repos: PlanRepoRef[]
  /** owner id → email, so a session shows a readable author. */
  emailByOwner: Record<string, string>
  /**
   * owner id → `data:` URL of that person's photo, for the face beside their address.
   *
   * ONLY the owners that actually appear in `sessions`, never the full rosters: these
   * are tens of kilobytes of base64 each, and shipping a whole organization's photos to
   * render a list of thirty rows is the cost `listMemberAvatars` exists to avoid.
   * Someone with no photo is simply absent, and the row draws the generic icon.
   */
  avatarByOwner: Record<string, string>
  /**
   * Whether the reader belongs to an organization at all — the difference between "nobody
   * has planned anything yet" and "there is nowhere for a plan to come from", which is
   * the only thing the page's empty state cannot work out from the sessions themselves.
   *
   * Answered here because `listPlanSessions` lists the organizations anyway, for the
   * rosters. The page asking the org hook instead would re-run that list and add a roster
   * and an invitations read per org, for one boolean.
   */
  hasOrg: boolean
  /**
   * Whether the session read came back AT its cap, and therefore may be missing older
   * sessions.
   *
   * The read is ordered newest-first and limited (`cloud/plans.ts`), because PostgREST
   * stops at its own row ceiling anyway and an unordered read that hits it returns an
   * arbitrary subset. What this flag buys is that the page can SAY so — a list silently
   * missing its tail reads exactly like a complete one.
   */
  truncated: boolean
  /**
   * Whether any of the reads behind this overview errored.
   *
   * NOT the same thing as an empty overview, which is why it is a field and not an
   * inference from the rows. Cloud off or signed out returns nothing and `failed: false`:
   * there is nowhere to read from, the page says "no organization", and that is the
   * honest reading of it. A dropped connection or a refused query returns nothing and
   * `failed: true`, and every empty state the page could otherwise draw over it — no
   * plan, no organization, an unknown repository, a count of zero — would be a claim
   * about the world it has no evidence for. The page shows an error and offers the read
   * again instead.
   */
  failed: boolean
}

/**
 * ONE plan, as the detail sub-page reads it — the answer to `plans:detail`.
 *
 * THE SESSION AND ITS TICKETS, AND NOTHING ELSE. No repository, no author, no photo, and
 * that is a decision about where the header comes from: the renderer already holds the
 * `PlanCard` of the row that was clicked, with the repository name, the address and the
 * face already resolved. Re-reading them here would cost a `listMembers` per
 * organization plus an avatar download on every open, to produce a header that can only
 * ever agree with the one the list already drew — or, if a roster answered differently
 * this time, DISAGREE with the row the reader just pointed at.
 *
 * What the list does NOT have is exactly what is here: the spec markdown, which the list
 * read deliberately leaves out of its columns, and the tickets themselves rather than a
 * count of them.
 *
 * `session: null` is "no such plan", which is also what "not yours" looks like — RLS
 * answers both with an empty result and the page says that much and no more. It is a
 * different thing from `failed`, exactly as on the overview: one is an answer, the other
 * is the absence of one.
 */
/**
 * Where a repository stands against its remote: `config:getRepoSync`. `upstream` null is a
 * branch that was never pushed (or a detached HEAD), whose counts are then 0.
 */
export interface RepoSync {
  upstream: string | null
  /** Commits on HEAD that the upstream does not have: what a push would send. */
  ahead: number
  /** Commits on the upstream that HEAD does not have, as of the last fetch. */
  behind: number
  /** HEAD's commit. `at` in epoch milliseconds, 0 when git gave nothing parseable. */
  lastCommit: RepoSyncCommit | null
  /** The commits a push would send, newest first, at most UNPUSHED_SHOWN of them. Empty with no upstream. */
  unpushed: RepoSyncCommit[]
  /** The upstream's own tip: the last commit already on origin. Null with no upstream. */
  lastPushed: RepoSyncCommit | null
}

export interface RepoSyncCommit { shortHash: string; subject: string; at: number }

/** A git command the app ran for the reader (Pull, Push): its outcome, and git's reason on failure. */
export interface RepoGitRunResult {
  ok: boolean
  error?: string
}

export interface PlanDetail {
  session: PlanSession | null
  tickets: PlanTicketRead[]
  /**
   * The user ids invited to edit the plan (`plan_collaborators`), whatever its policy: the
   * rows only grant anything under `invited`, but they are kept across a switch away and
   * back. Empty on a plan with none; NULL on a read that could not list them, which the
   * managers' panel says rather than drawing "nobody is invited". Either way the list is
   * decoration for that panel, never what decides who may write.
   */
  collaborators: string[] | null
  failed: boolean
}

/**
 * Where a plan's spec file is on THIS machine, for the one thing that needs a path the
 * cloud does not carry: launching `/magic:plan-change` on it.
 *
 *  * `ok`         — `path` is the spec file, on disk right now; `repoPath` is the root of
 *                   the configured repository it lives in, where the new agent opens.
 *  * `not_owner`  — somebody else's plan: their file is on their disk, not here.
 *  * `no_file`    — mine, but no spec file with this plan's key exists here (another
 *                   laptop, a deleted file, a repository no longer bound to a folder).
 *  * `failed`     — the plan could not be read, so nothing is known either way.
 */
export type PlanLocalSpec =
  | { ok: true; path: string; repoPath: string }
  | { ok: false; reason: 'not_owner' | 'no_file' | 'failed' }

/**
 * Where a comment is attached, in line numbers — the shape `plan_comments.anchor`
 * stores as jsonb.
 *
 * A STRUCTURAL MIRROR of `renderer/utils/commentAnchors.ts`'s `LineRange`, declared
 * here rather than imported from it, and the duplication is the lesser of the two
 * evils: `commentAnchors` is a RENDERER module and this file is read by the main
 * process, which must not reach across that line for a three-field record. The two
 * are structurally identical, so the renderer assigns one to the other without a
 * cast; a field added to one and not the other is a compile error at the first call
 * site that does.
 *
 * Null for every comment the app writes today. Markdown comments are anchored to a
 * QUOTE — the prose react-markdown paints carries no mapping back to the file's
 * lines — so `anchor: null` plus a quote is what a plan comment is. The column exists
 * because a diff-anchored plan comment is the obvious next thing to want, and adding
 * the field later would mean a migration on a table that already holds rows.
 */
export interface PlanCommentAnchor {
  side: 'new' | 'old'
  startLine: number
  endLine: number
}

/**
 * Whether a value is exactly one of those — the ONE test, for every side of the bridge.
 *
 * BESIDE THE TYPE AND NOT IN EITHER CALLER, because there are two of them and they want
 * the same answer for opposite reasons: `ipc/plans-handlers.ts` refuses a create whose
 * anchor is not one of these, and `cloud/planComments.ts` narrows what came back out of a
 * jsonb column. Two spellings stood in those two files for a revision and had already
 * disagreed about `1.5` — the handler rejected it and the reader passed it through — which
 * is exactly the drift a shared predicate exists to stop. Integers, because the fields are
 * LINE NUMBERS.
 *
 * Checked field by field rather than cast: `anchor` is jsonb, so what comes back is
 * `unknown` and could be anything a future writer put there, and a malformed anchor read
 * as a `LineRange` would send `rangeCovers` arithmetic on `undefined`. Refusing it leaves
 * the comment quote-anchored, which is what every comment the app writes today already is.
 *
 * This file is the right home for the reason it is the right home for the type: it is the
 * one module the main process, the preload bridge and the renderer all read, and it
 * imports nothing — so a test may load it without pulling in `@supabase/supabase-js`.
 */
export function isPlanCommentAnchor(value: unknown): value is PlanCommentAnchor {
  if (typeof value !== 'object' || value === null) return false
  const { side, startLine, endLine } = value as Record<string, unknown>
  return (side === 'new' || side === 'old')
    && Number.isInteger(startLine) && Number.isInteger(endLine)
}

/**
 * One comment on a plan's spec, as `public.plan_comments` holds it.
 *
 * camelCase from snake_case, the way `PlanSession` is, and mapped in exactly one
 * place (`main/cloud/planComments.ts`). The renderer never sees a row.
 *
 * `quote` IS THE ANCHOR. `locateQuote` looks for it in whatever text the spec
 * currently renders as, and answering `null` is what makes the comment ORPHANED —
 * which is a state the page draws, never a reason to drop the row. See
 * `renderer/utils/planComments.ts`.
 */
export interface PlanComment {
  id: string
  sessionId: string
  authorId: string
  /**
   * The comment this one replies to, or undefined for the head of a thread.
   *
   * `on delete set null` in the table rather than a cascade, deliberately: deleting
   * your own comment must not silently take a colleague's replies with it. A reply
   * whose parent has gone is promoted to a thread of its own — see `buildPlanCommentThreads`.
   */
  parentId?: string
  anchor: PlanCommentAnchor | null
  quote: string
  body: string
  /** Set by nothing yet; the column is there so resolving a thread needs no migration. */
  resolvedAt?: string
  createdAt?: string
  updatedAt?: string
}

/**
 * Every comment on ONE plan, with just enough about their authors to draw them.
 *
 * THE AUTHORS TRAVEL WITH THE COMMENTS, unlike the plan detail read — which
 * deliberately carries neither, because the header is drawn from the row the reader
 * clicked. There is no row behind a comment: the reader has never seen these people
 * on this page, and a uuid is not an attribution. The two maps are the same pair
 * `PlanOverview` carries and are built by the same `fetchAuthors`, so a colleague is
 * named and pictured identically in the list and in the thread.
 *
 * `failed` for the reason every other cloud read here carries one: a read that
 * errored has no comments, and so does a plan nobody has commented on. Drawing "no
 * comments yet" over a dropped connection is a claim about a colleague's silence
 * that nothing here has evidence for.
 */
export interface PlanCommentsRead {
  comments: PlanComment[]
  /** author id → email, so a comment shows a readable author. See `planAuthor`. */
  emailByAuthor: Record<string, string>
  /** author id → `data:` URL of their photo. Absent for anyone who has none. */
  avatarByAuthor: Record<string, string>
  /**
   * The plan has MORE comments than this read brought back, and the ones missing are the
   * most recent. The list is capped and ordered oldest-first — a thread whose head was
   * dropped would have every reply promoted to a thread of its own — so what falls off is
   * the end of the conversation, which is exactly the part a reader would otherwise assume
   * was never written. Drawn as a line under the spec; never a reason to hide the comments
   * that did come back.
   */
  truncated: boolean
  failed: boolean
}

/**
 * One colleague who has a plan open right now, as the plan's presence channel reports them
 * (#306). The three fields are EVERYTHING the channel carries: no name, no photo. A photo is
 * a `data:` URL tens of kilobytes long, and presence is re-sent to every reader on every
 * join; the renderer resolves the face from what it already holds (the org's member
 * avatars, the comments' authors) and falls back to an initial.
 */
export interface PlanPresenceMember {
  userId: string
  email: string
  /**
   * The handle they picked (`profiles.username`), or null when they have none. Carried by
   * presence because it is the only way a reader can learn it: `profiles_select` lets a
   * user read their own row and nobody else's. Each reader sends their own. Absent from an
   * older build's payload, which reads as null.
   */
  username: string | null
  /** When they opened the plan, ISO. Orders the stack: the first to arrive comes first. */
  joinedAt: string
}

/**
 * Who else is on a plan, for ONE plan. `sessionId` travels with the list so a late event
 * about the plan the reader just left cannot land on the one they opened next. The reader
 * themselves is never in `members`: the main process removes them.
 */
export interface PlanPresence {
  sessionId: string
  members: PlanPresenceMember[]
}

/**
 * Something moved on the open plan, and the page should read it again. PAYLOAD-BLIND on
 * purpose: the row is not forwarded, the renderer re-reads through the same channel it
 * opened the plan with, so a live update and a reopen can never draw two different things.
 *
 * `spec` is a change to the session row (its spec, its status, who may edit it); `comments`
 * a comment written, edited or deleted.
 */
export interface PlanLiveChange {
  sessionId: string
  kind: 'spec' | 'comments'
}

/** What a view hands over to create a comment: everything the database does not mint. */
export interface NewPlanComment {
  sessionId: string
  /** Undefined for the head of a thread, the parent's id for a reply. */
  parentId?: string
  anchor: PlanCommentAnchor | null
  quote: string
  body: string
}

/**
 * An external link pinned to a plan — the Figma file, the Notion page, the Claude artifact
 * the plan is about. A ROW OF ITS OWN in `plan_links`, never a line of the spec: the spec is
 * the agent's document and is rewritten by the next upload. See 20260923110000.
 *
 * `kind` is FREE TEXT, the way `plan_sessions.status` is: the tools the app knows are listed
 * in `renderer/utils/externalLinks.ts`, and a kind a newer build wrote draws as a plain link.
 */
export interface PlanLink {
  id: string
  sessionId: string
  authorId: string
  url: string
  kind: string
  title?: string
  createdAt?: string
}

/** What adding a link sends. The author is not in it: the main process signs the row. */
export interface NewPlanLink {
  sessionId: string
  url: string
  kind: string
  title?: string
}

/**
 * One plan's links, with their authors resolved the way the comments' are. `failed` is a
 * read that did not happen, not a plan with no links — the page says one and not the other.
 */
export interface PlanLinksRead {
  links: PlanLink[]
  emailByAuthor: Record<string, string>
  failed: boolean
}

/**
 * Who changed a plan's spec: by hand in the app, or through a Claude agent. The table says
 * `human` and `agent`, and a hand edit never names an agent. See 20260923120000.
 */
export type PlanRevisionSource = 'human' | 'agent'

/**
 * One revision of a plan's spec, WITHOUT its text: the history lists dozens of them and
 * each carries a full copy of a spec of up to 1 MiB. The text is only read to diff two of
 * them (`PlanRevisionDiff`).
 *
 * Every save that changes the spec is its own revision since 20260923140000. Revisions
 * written before it may hold a run of saves folded together, which is why there are two
 * dates: `createdAt` is when the run began, `updatedAt` its latest save — and the one the
 * timeline is ordered by.
 */
export interface PlanRevision {
  id: string
  /** Absent once the author's account is deleted: the change stays, the name goes. */
  authorId?: string
  source: PlanRevisionSource
  /**
   * The agent's name when the revision was recorded — a snapshot, since the agent may be
   * archived since or unreadable to this reader. Absent for a hand edit, and for an agent
   * revision on a session whose agent was already gone.
   */
  agentName?: string
  createdAt: string
  updatedAt: string
}

/**
 * A link pinned to a plan or taken off it, with the link as it was — a removed link has no
 * row in `plan_links` any more, so the event is all that is left of it. See 20260923130000.
 */
export interface PlanLinkEvent {
  id: string
  linkId: string
  action: 'added' | 'removed'
  url: string
  kind: string
  title?: string
  /** Absent once the actor's account is deleted. */
  actorId?: string
  createdAt: string
}

/**
 * The statuses a plan can be given. The planner agent sets the first two on its own; the
 * last three only a person sets, from the plan's page: `in_progress` while the plan is
 * being implemented, then `done` or `abandoned`. A status set by hand is held against
 * the agent's later uploads, and every change is recorded — see 20260923150000.
 */
export const PLAN_STATUSES = ['planning', 'planned', 'in_progress', 'done', 'abandoned'] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

/**
 * What the workflow editor starts from (`config:getRepositoryWorkflowOverlay`): the
 * repository's stored overlay, and the revision of the row it came from (null: no row,
 * the default flow). The revision goes back with the save, so a flow someone else
 * changed in the meantime is not overwritten.
 */
export interface RepositoryWorkflowOverlay {
  overlay: WorkflowOverlay
  revision: string | null
}

/**
 * One change to a repository's workflow or to its /magic:start settings, as the audit
 * trigger recorded it (`settings_events`, 20260801110000 and 20260930090000). `before` and
 * `after` are the raw jsonb: the stored overlay (null when there was no row, the default
 * flow) or the `start` column. Untrusted: the renderer parses them before drawing anything.
 */
export interface WorkflowHistoryEvent {
  id: string
  scope: 'workflow' | 'start'
  before: unknown
  after: unknown
  /** Absent once the actor's account is deleted, or for a change made outside the app. */
  actorId?: string
  occurredAt: string
}

/**
 * A repository's workflow history (`config:getRepositoryWorkflowHistory`), newest first,
 * with its people resolved the way a plan history's are. `truncated`: the oldest events
 * were not read. `failed`: the read did not happen, not a flow nobody changed.
 */
export interface WorkflowHistoryRead {
  events: WorkflowHistoryEvent[]
  emailByAuthor: Record<string, string>
  avatarByAuthor: Record<string, string>
  truncated: boolean
  failed: boolean
}

export const EMPTY_WORKFLOW_HISTORY: WorkflowHistoryRead = {
  events: [], emailByAuthor: {}, avatarByAuthor: {}, truncated: false, failed: false,
}

/**
 * What saving a repository's workflow came to (`config:saveRepositoryWorkflow`).
 *  - saved:    stored, and served from now on. `workflow` is what the skills now get,
 *              `overlay` what the editor keeps editing (null when it went back to the
 *              default flow, which is also what an empty overlay saves as), `revision`
 *              the one the next save is based on.
 *  - invalid:  refused before any write; `problems` says why, step by step.
 *  - denied:   the backend refused it: only the repository's owner, or an admin of its
 *              organization, may edit its workflow.
 *  - conflict: someone else saved this workflow since the editor read it. Nothing was
 *              written; the editor keeps its draft and offers to reload theirs.
 *  - failed:   no answer (offline, a repository without a cloud id yet): nothing changed.
 */
export type RepositoryWorkflowSaveResult =
  | { status: 'saved'; workflow: ResolvedWorkflow; overlay: WorkflowOverlay | null; revision: string | null }
  | { status: 'invalid'; problems: WorkflowProblem[] }
  | { status: 'denied' }
  | { status: 'conflict' }
  | { status: 'failed'; message: string }

/**
 * How far a repository's copy of a skill has reached its members
 * (`skills:repoSkillStatus`, see main/skill-share-status.ts):
 *  - missing:     the repository has no such skill or command
 *  - uncommitted: in the checkout, untracked or changed since HEAD
 *  - unpushed:    committed, not on `origin/<branch>` as last fetched, or different there
 *  - shared:      on `origin/<branch>`, as it is at HEAD
 *  - unknown:     the repository has no local folder (or no git) on this machine
 * `branch` is the remote development branch looked at, when one resolved.
 */
export type SkillShareStatus = 'missing' | 'uncommitted' | 'unpushed' | 'shared' | 'unknown'

export interface SkillShareResult {
  status: SkillShareStatus
  branch?: string
}

/**
 * A repository's workflow changed (`workflow:changed`): saved from this app, or from
 * elsewhere and reached us over Realtime. `name` is its config key, or null when the
 * repository is no longer in the config. The payload names the repository only: read
 * the workflow again.
 */
export interface WorkflowChange {
  repoId: string
  name: string | null
}

/** What the database made of a status change. */
export type PlanStatusUpdateResult =
  | { status: 'saved'; updatedAt: string }
  | { status: 'denied' }
  | { status: 'failed' }

/**
 * What the database made of a change of edit policy. The write moves the row's
 * `updated_at`, like a status change, so the new value comes back for the spec editor's
 * conflict guard. `denied` is a reader who may not manage the plan (42501, or no row).
 */
export type PlanEditPolicyUpdateResult = PlanStatusUpdateResult

/** What the database made of inviting a member to edit a plan, or of removing them. */
export type PlanCollaboratorWriteResult =
  | { status: 'saved' }
  | { status: 'denied' }
  | { status: 'failed' }

/**
 * A plan's status changed: from what, to what, by whom, and whether by hand or by the
 * planner agent. Written by a trigger on `plan_sessions` (20260923150000). `from`/`to` are
 * the column's free text, so a word this build does not know can arrive here.
 */
export interface PlanStatusEvent {
  id: string
  from?: string
  to: string
  source: PlanRevisionSource
  /** Absent once the actor's account is deleted. */
  actorId?: string
  createdAt: string
}

/**
 * One plan's history: its spec revisions, its link events and its status changes, with their people resolved
 * the way the comments' are. Two lists rather than one merged timeline, because they are two
 * tables with two caps; the page interleaves them by date.
 *
 * `truncated` is any list reaching its cap — the OLDEST entries are the ones missing.
 * `failed` is a read that did not happen, not a plan with no history.
 */
export interface PlanHistoryRead {
  revisions: PlanRevision[]
  linkEvents: PlanLinkEvent[]
  statusEvents: PlanStatusEvent[]
  emailByAuthor: Record<string, string>
  avatarByAuthor: Record<string, string>
  truncated: boolean
  /**
   * Revisions older than the last one in `revisions` exist but were not read. The oldest
   * revision shown is then NOT the first one there is, and must not be diffed against nothing.
   */
  olderRevisions: boolean
  failed: boolean
}

/** A plan with no history, or no plan at all. Spread with `failed: true` for a read that failed. */
export const EMPTY_PLAN_HISTORY: PlanHistoryRead = {
  revisions: [], linkEvents: [], statusEvents: [], emailByAuthor: {}, avatarByAuthor: {}, truncated: false, olderRevisions: false, failed: false,
}

/**
 * The difference between two revisions of a spec, ready for `CodeView`: the NEWER text,
 * highlighted, with the lines the older one had and it does not injected as removed rows —
 * the shape a changed file's preview has. See `plans:history:diff`.
 *
 * `failed` covers everything that is not a diff: a revision not visible or gone, the read
 * refused, the highlighter unavailable. The page says one thing for all of them.
 */
export type PlanRevisionDiff =
  | {
      failed: false
      /** The newer revision's text. */
      content: string
      highlightedHtml: string | null
      /** The changed regions alone, when there is something to collapse. As `FilePreviewResult`'s. */
      changesOnlyHtml?: string
      additions: number
      deletions: number
    }
  | { failed: true }

// ---------------------------------------------------------------------------
// Cloud: usage logs & org stats. One aggregated snapshot is written per session at
// session end (never per statusLine event). Writing is gated by
// Config.usageLogsEnabled, which is ON by default (an explicit false opts out);
// reading the org aggregate is open to any org member (RLS scopes it to the org).
// ---------------------------------------------------------------------------

/** Aggregated end-of-session snapshot to append to the usage_events table. */
export interface UsageEventInput {
  /** app agent id ("claude-…"), mapped to the agents.id uuid by the store. */
  agentId: string
  /** model.display_name at session end — a label, not something to group on. */
  model?: string
  /** model.id at session end (e.g. "claude-opus-4-8"), the stable identity. */
  modelId?: string
  /** Context window of that model, in tokens — a capacity, not a counter, which is
   *  why it is recorded while `tokens` stays null (see appendUsage). */
  contextWindowSize?: number
  /** Every model.id seen during the session, in order of first appearance. More
   *  than one means a /model switch, so the fields above describe the last one only. */
  modelIds?: string[]
  costUsd?: number
  linesAdded?: number
  linesRemoved?: number
  durationMs?: number
  /** epoch ms; defaults to now when omitted. */
  occurredAt?: number
  /** Idempotence key, minted at emission. See main/store/outbox.ts. */
  clientEventId?: string
}

/**
 * One skill invocation, appended to the skill_invocations table.
 *
 * Unlike the activity feed (which records status transitions, so re-running the
 * same skill logs nothing the second time), this counts every single run.
 * The skill's `args` are deliberately NOT collected: they are free text that can
 * carry product context, and RLS makes these rows readable org-wide.
 */
export interface SkillInvocationInput {
  /**
   * app agent id ("claude-…"), mapped to the agents.id uuid by the store.
   * Undefined when the skill ran in a Claude Code the app did not spawn — the
   * run still counts, it just has no agent to attribute it to.
   */
  agentId?: string
  /** Skill name as Claude Code reports it, e.g. "magic-commit" or "plugin:skill". */
  skill: string
  /** epoch ms; defaults to now when omitted. */
  occurredAt?: number
  /** Idempotence key, minted at emission. See main/store/outbox.ts. */
  clientEventId?: string
}

/** How a skill run ended, as the skill itself reported it. */
export type SkillRunOutcome = 'success' | 'failed' | 'cancelled'

/**
 * The closing half of a skill run, reported by the skill's own final step.
 *
 * There is no "skill finished" hook to derive this from — PostToolUse on the Skill
 * tool fires when the instructions load, not when the workflow ends — so this is a
 * voluntary signal, and a run that never sends it reads as abandoned rather than
 * missing. See supabase/migrations/20260801090000_skill_runs.sql.
 */
export interface SkillRunEndInput {
  /** app agent id ("claude-…"); undefined for a Claude Code the app did not spawn. */
  agentId?: string
  /** Skill name; the plugin prefix is folded on both sides when matching. */
  skill: string
  outcome: SkillRunOutcome
  /**
   * epoch ms of when the skill FINISHED — not of when this was sent. A close queued
   * offline for an hour must not add an hour to the run's duration.
   */
  occurredAt: number
}

/**
 * How many times one organization has run each skill, all time — keyed by the skill
 * name with any plugin prefix already folded away by the RPC, so "magic-commit" and
 * never "magic-slash:magic-commit".
 *
 * A plain record rather than a Map because this crosses the contextBridge, whose
 * serialisation is narrower than the structured-clone algorithm the raw IPC channel
 * uses. A skill the org has never run is ABSENT rather than 0, which is the RPC's own
 * shape: it returns no row at all, and `?? 0` at the read site is where absence
 * becomes the number to print.
 *
 * These are the TEAM's totals. A run is attributed to an org through its agent, whose
 * org comes from the agent's repositories, so work on a personal repository belongs
 * to no organization and appears in nobody's counts.
 */
/**
 * What happened across every run of ONE skill, all time.
 *
 * `total` is runs STARTED, which is the only figure the guaranteed signal can give:
 * the counter fires before the skill body does. `completed` is those that reported
 * finishing, and their difference — once old enough to have stopped being in flight —
 * is `abandoned`. Reading the three together is the point: a skill people start and
 * do not finish used to be indistinguishable from a popular one.
 *
 * `total` is deliberately NOT completed + abandoned: a run started ten minutes ago is
 * neither, it is still going.
 */
export interface SkillRunCounts {
  total: number
  completed: number
  abandoned: number
  /** Median of the completed runs, in ms. Null until at least one has finished. */
  medianDurationMs: number | null
}

export type SkillCounts = Record<string, SkillRunCounts>

/**
 * Skill TIME, as opposed to the skill COUNTS above: how long the SIGNED-IN USER has
 * spent inside the /magic:* skills, all time and this week.
 *
 * The one figure on the Team page that is not scoped by the tab on screen, and that is
 * the point rather than an omission — a person's week is not divided by which
 * repository an agent happened to touch. There is deliberately no org variant: the
 * `skill_hours` RPC scopes itself to `auth.uid()` and cannot be bent into one.
 *
 * THE DURATIONS ARE A FLOOR. Only a run that reported finishing carries a duration, so
 * an interrupted one weighs nothing, and `close_skill_run` will not attach an end more
 * than four hours out. Copy on screen has to survive that being pointed out, which is
 * why the card carries the caveat.
 */
export interface SkillHours {
  totalSeconds: number
  weekSeconds: number
  /**
   * ISO date of the first MEASURED run — not the first run. Null means nothing has been
   * measured, the one state the card cannot phrase as a period.
   */
  firstMeasuredAt: string | null
  /**
   * ISO date of the last run STARTED, closed or not — which is what "last used" means,
   * and why it is not restricted to closed runs like the durations are. It can therefore
   * be more recent than the period the hours cover.
   */
  lastRunAt: string | null
  /** What that last run was working on — the agent's name, or null when there is none. */
  lastRunAgent: string | null
}

/** A single usage_events row, normalized for client-side aggregation. */
export interface UsageStatRow {
  userId: string | null
  agentId: string | null
  model: string | null
  costUsd: number
  tokens: number | null
  linesAdded: number
  linesRemoved: number
  durationMs: number
  /** ISO timestamp of when the session ended. */
  occurredAt: string
}

/** Org-wide usage rows for the dashboard, aggregated client-side by the renderer. */
export interface UsageStats {
  rows: UsageStatRow[]
  /** True when the query hit its row cap, so the aggregated totals are partial (under-counted). */
  capped: boolean
}

/**
 * One org-wide activity_events row, normalized for the Team page's flow metrics.
 *
 * Distinct from HistoryEntry (the personal History feed) on two counts: it spans
 * every member, and it carries `userId` so an in-flight item can be attributed.
 */
export interface OrgActivityEvent {
  id: string
  userId: string | null
  /**
   * agents.id uuid. The DB nulls this when the agent row is deleted (composite FK
   * with `on delete set null`), and closing an agent deletes its row — so EVERY
   * event of a finished ticket has agentId === null. Reliable only for agents that
   * are still alive; `ticketId` is the durable correlation key.
   */
  agentId: string | null
  action: HistoryAction
  ticketId: string | null
  repositories: string[]
  /** ISO timestamp of when the event occurred (client-written, so clocks can skew). */
  occurredAt: string
}

/** Org-wide activity rows for the Team page, aggregated client-side by the renderer. */
export interface OrgActivity {
  events: OrgActivityEvent[]
  /** True when the query hit its row cap: the window is partial, so trim the analysis to `since`. */
  capped: boolean
  /** ISO timestamp of the oldest event the analysis may trust. */
  since: string
}

export interface Invitation {
  id: string
  email: string
  role: MembershipRole
  status: InvitationStatus
  token: string
  expiresAt?: string | null
  createdAt?: string
}

/** Shared org config the invitee inherits (never includes local repo paths). */
export interface OrgSharedConfig {
  languages?: Record<string, string>
  commit?: {
    style?: string
    format?: string
    coAuthor?: boolean
    includeTicketId?: boolean
    /** See RepositoryConfig['commit']. Inherited like every other commit setting:
     *  the DB function projects the whole `commit` object, so a team's protection
     *  rule reaches its members rather than being re-decided per machine. */
    allowOnProtectedBranch?: boolean
    /** See RepositoryConfig['commit']. Inherited the same way. */
    pushAfterCommit?: boolean
  }
  pullRequest?: {
    autoLinkTickets?: boolean
    watchCI?: boolean
    testAccounts?: string        // 'off' | 'reference' | 'inline'
    testAccountsSource?: string
    templateCheckboxes?: string  // 'never' | 'type' | 'all'
    bodyVerbosity?: string       // 'concise' | 'normal' | 'detailed'
    hideIrrelevantSections?: boolean
    draft?: boolean
    assignAuthor?: boolean
  }
  repoKeywords?: Record<string, string[]>
}

/** GitHub CLI auth status — DISPLAY ONLY. No token is ever stored. */
export interface GitHubAuthStatus {
  loggedIn: boolean
  account?: string
}

/**
 * Atlassian account connection — DISPLAY ONLY.
 *
 * The credential itself never crosses the bridge: it is encrypted by the OS
 * keychain and lives only in the main process (`main/jira/token-store.ts`, whose
 * `StoredJiraCredential` is deliberately NOT declared here). What the renderer gets
 * is a name to show, a site to name, and two booleans to branch on.
 *
 * `unverified` means Atlassian last refused the stored credential — the user
 * probably revoked the app. It is a MARK, not a deletion (a site outage answers 401
 * too), and it is what lets Settings offer "Reconnect" instead of a generic error.
 *
 * `configured` is about the BUILD, not the user: false when no Atlassian client id
 * was baked in, in which case the section says so rather than offering a button
 * that could only fail.
 */
export interface JiraAuthStatus {
  connected: boolean
  accountName?: string
  siteUrl?: string
  unverified?: boolean
  configured: boolean
}

/**
 * Why a connect attempt ended without a credential — DISPLAY ONLY, and the reason
 * the renderer can say something specific instead of leaving the section unchanged.
 *
 * A code rather than a sentence: the message is translated in the renderer, which
 * is the side that knows the user's language.
 *
 * `keychain` is `failed`'s one named special case, and it is named because the
 * acceptance criteria ask for it: when the OS keychain is unavailable the credential
 * cannot be encrypted, so nothing is stored and nothing is claimed. Told apart from a
 * generic failure it is actionable (unlock the keychain, or sign in to the desktop
 * session properly); folded into `failed` it is "Could not connect", which sends the
 * user to look for a problem with their Atlassian account instead.
 */
export type JiraDisconnectReason = 'cancelled' | 'timeout' | 'failed' | 'keychain'

/**
 * Why a connect attempt could not even be STARTED — the synchronous half of the
 * outcome, answered by `jira:connect` itself.
 *
 * A code, exactly like `JiraDisconnectReason`, and for exactly the same reason: the
 * main process authors no user-facing sentence, because it cannot know the user's
 * language. The renderer maps each code to a message in `i18n/en.ts` / `i18n/fr.ts`,
 * so every string the user reads goes through both catalogues.
 *
 *  • `notConfigured`  — no Atlassian client id in this build (see `jira/constants.ts`)
 *  • `noCallbackServer` — the loopback status server is not listening, so the browser
 *    would have nowhere to come back to
 *  • `browser` — `shell.openExternal` refused; the consent screen never opened
 *  • `unexpected` — the bridge call itself failed. Synthesised by the RENDERER, never
 *    sent by the main process: a rejected `ipcRenderer.invoke` carries Electron's own
 *    wrapper text (`Error invoking remote method …`), and that must never reach a toast.
 */
export type JiraConnectFailure = 'notConfigured' | 'noCallbackServer' | 'browser' | 'unexpected'

/**
 * What `jira:connect` answers.
 *
 * `started: true` means the consent screen is on its way and nothing more: the
 * credential arrives minutes later, through the loopback server, and is announced by
 * `jira:statusChanged`. The status carried here is therefore still the disconnected
 * one — it exists so an awaiting caller gets the same object the push will replace.
 *
 * A failure RESOLVES rather than rejecting, so the renderer never has to read an
 * `Error.message` to find out what happened.
 */
export type JiraConnectResult =
  | { started: true; status: JiraAuthStatus }
  | { started: false; failure: JiraConnectFailure }

export interface PRTemplate {
  exists: boolean
  path?: string
  fullPath?: string
  content?: string
}

export interface GitCheckResult {
  isGit: boolean
  exists: boolean
  expandedPath?: string
}

export interface CommandHistoryEntry {
  command: string
  timestamp: number
  count: number  // Usage frequency
}

export type HistoryAction =
  /** A planning session opened on an idea (status 'planning'). */
  | 'planning'
  /** The plan reached a spec ready to become a ticket (status 'planned'). */
  | 'planned'
  | 'started'
  | 'committed'
  | 'pr_created'
  /**
   * A reviewer picked the PR up (status 'in review'). Historic rows also carry
   * this value for 'Review addressed' — which is why the flow metrics treat a
   * bare `review` as a WEAK first-response signal and prefer the explicit
   * verdicts. Rows written from now on distinguish the two.
   */
  | 'review'
  /** The author pushed fixes answering a review (status 'Review addressed'). */
  | 'review_addressed'
  | 'merged'
  | 'review_approved'
  | 'review_changes_requested'
  /** The PR's CI went green (status 'CI green'), reported by magic-pr's watcher. */
  | 'ci_green'
  /**
   * /magic:review at work on a colleague's PR (status 'reviewing'), and that review over
   * (status 'reviewed'). Logged by the REVIEWER's session, never `review`: that one is what
   * the author's session records, and the flow metrics read it as the PR's first response.
   */
  | 'reviewing'
  | 'reviewed'
  /** The work is finished and waiting for a PR (status 'ready for PR'). */
  | 'ready_for_pr'
  | 'waiting'
  | 'completed'
  | 'agent_created'
  | 'agent_closed'
  | 'agent_renamed'
  | 'agent_errored'
  // There is no `done` action, though there is a `done` STATUS: magic-done now reports
  // status 'done', which maps to `merged` exactly like the 'PR merged' it replaced,
  // so the flow metrics count one merge whichever of the two a session carries.

/**
 * One activity event on its way to `activity_events`. Write-only: nothing reads
 * these rows back per-user, so the shape carries no DB id — the row gets its own.
 */
export interface HistoryEntry {
  agentId: string
  agentName: string
  action: HistoryAction
  ticketId?: string
  description?: string
  repositories: string[]
  timestamp: number
  /** Idempotence key, minted at emission. See main/store/outbox.ts. */
  clientEventId?: string
}

/**
 * A named reason nothing is reaching the event tables. Codes rather than sentences,
 * so the renderer can translate them and the main process stays language-free.
 */
export type TelemetryHealthIssue =
  /** The PreToolUse hook is absent from ~/.claude/settings.json — no run is counted. */
  | 'hook-missing'
  /** `jq` is not on PATH; the hook parses Claude Code's payload with it and silently emits nothing. */
  | 'jq-missing'
  /** No Supabase session, so every write is a no-op. */
  | 'signed-out'
  /** The retry queue hit its cap and dropped its oldest events; some activity is permanently lost. */
  | 'queue-overflowed'

/**
 * Whether telemetry is actually being recorded, and what is holding it up.
 *
 * Exists because every link in the chain fails quietly (see main/usage/telemetry-health.ts):
 * without this, an empty dashboard and a broken pipeline are indistinguishable.
 */
export interface TelemetryHealth {
  /** The user's recording opt-in. False is a CHOICE, never an issue. */
  recordingEnabled: boolean
  signedIn: boolean
  hookInstalled: boolean
  jqInstalled: boolean
  /** Events written but not yet accepted by the backend; they retry on their own. */
  queuedEvents: number
  /** Skill runs the hook recorded that the app has not yet read. Drains on its own. */
  spooledSkillRuns: number
  /** Events lost to queue overflow since launch. Never recoverable. */
  droppedEvents: number
  /** Empty when everything that should be recording is. */
  issues: TelemetryHealthIssue[]
}

/**
 * Machine setup — what the `curl | bash` install script used to check and configure,
 * now owned by the app (see main/setup/).
 *
 * Codes and booleans only, no sentences: the main process stays language-free and the
 * renderer translates, same contract as TelemetryHealth above.
 */
export type PrerequisiteId = 'claude' | 'node' | 'git' | 'jq' | 'gh'

export interface PrerequisiteStatus {
  id: PrerequisiteId
  installed: boolean
  /** Installed, but below the minimum major version. Treated like missing. */
  outdated: boolean
  /** Detected version for display, e.g. "20.11.0". Null when absent or unparseable. */
  version: string | null
  /** Minimum major version, when one is enforced. */
  minVersion: string | null
  /** False for tools whose absence only degrades a feature (`gh`). */
  required: boolean
  /** Command that installs it, to show or to copy. Null when we can only link to docs. */
  installCommand: string | null
  /** True when the app can run installCommand itself — macOS with Homebrew present. */
  installable: boolean
  /** Where to send someone Homebrew cannot help (Claude Code's own installer). */
  docsUrl: string | null
  /**
   * The probe ran out of time: `installed: false` is then a guess, not an answer. Set only
   * when it is the case. The setup screens keep showing the tool as missing; the health
   * report reads this to say "unknown" instead.
   */
  checkFailed?: boolean
}

/**
 * `atlassian` and `github` back an integration and are provisioned on their own; `slack` is
 * OPTIONAL, added only when the user asks (the workflow's Slack actions use it).
 */
export type McpServerId = 'atlassian' | 'github' | 'slack'

/** The servers no integration requires: shown with their health, never repaired behind the user's back. */
export const OPTIONAL_MCP_SERVER_IDS: readonly McpServerId[] = ['slack']

export interface McpServerStatus {
  id: McpServerId
  /**
   * - `configured` — registered at the URL this version provisions.
   * - `missing`    — absent; the app adds it on its own.
   * - `legacy`     — registered differently (the deprecated stdio GitHub package, or a
   *                  URL the user chose). Never rewritten without asking; see main/setup/mcp.ts.
   */
  state: 'configured' | 'missing' | 'legacy'
  url: string | null
  /** Set for a stdio server: the command it spawns. */
  command?: string | null
  /**
   * ~/.claude.json is there and could not be read: `missing` is then the answer the setup
   * screens always had, and not a fact about the server.
   */
  registryUnreadable?: boolean
}

/**
 * One server as `claude mcp list` reports it, after it asked each one for its health.
 *
 * - `connected`  — answered.
 * - `needs-auth` — registered, but the user has not signed in yet (`/mcp` in a session).
 * - `failed`     — registered and unreachable; `detail` says why.
 * - `unknown`    — a line this build does not know how to read.
 */
export interface McpServerHealth {
  /** As the CLI prints it: `atlassian`, or `claude.ai Slack` for a connector. */
  name: string
  /** `claude-ai`: a connector of the user's claude.ai account, which Claude Code exposes in every session. */
  source: 'claude-code' | 'claude-ai'
  /** The URL, or the command of a stdio server. */
  target: string
  state: 'connected' | 'needs-auth' | 'failed' | 'unknown'
  detail?: string
}

/** The last health check, kept until the next one: the check costs seconds. */
export interface McpHealthReport {
  /** Epoch ms. */
  checkedAt: number
  /** False when `claude mcp list` could not run at all (no CLI, timeout): `servers` is then empty. */
  ok: boolean
  servers: McpServerHealth[]
}

/**
 * A server as the Connections tab shows it: what the registry says, and what the last
 * health check said about it or about a claude.ai connector to the same service.
 */
export interface McpServerState {
  id: McpServerId
  /** An enabled integration needs it (Atlassian, GitHub): the app adds it at launch, and never offers to take it off. */
  required: boolean
  status: McpServerStatus
  /** The health of the server Claude Code will actually use for it, or null before any check. */
  health: McpServerHealth | null
}

/** What the Connections tab's CLI row found of `gh`, the GitHub MCP server's sign-in. */
export interface GhCliStatus {
  checkedAt: number
  installed: boolean
  /** `2.62.0`, or null when absent or unreadable. */
  version: string | null
  /** `gh auth status` passes for github.com: `gh auth token` has a token to hand the MCP server. */
  loggedIn: boolean
  account: string | null
  /**
   * The check itself could not run (the shell timed out): `installed` and `loggedIn` are
   * then unknown, not false, and nothing should be read as a fault.
   */
  checkFailed?: boolean
}

/** What the background setup check last found: `claude mcp list` and `gh`. */
export interface SetupHealthSnapshot {
  /** The MCP servers with the health the last run found (`report` null before it). */
  mcp: { servers: McpServerState[]; report: McpHealthReport | null } | null
  /** The last `gh` check, or null before the first run. */
  gh: GhCliStatus | null
}

export interface SetupStatus {
  prerequisites: PrerequisiteStatus[]
  /** Whether Homebrew is available, i.e. whether one-click installs are offered. */
  homebrew: boolean
  /** The servers an integration needs. The optional ones are not here: see McpServerState. */
  mcpServers: McpServerStatus[]
  integrations: { github: boolean; atlassian: boolean }
  /** False until the user has been asked once — drives the first-run wizard. */
  integrationsChosen: boolean
  installedSkills: string[]
  missingSkills: string[]
  /** A required prerequisite is missing or too old: no skill can run. */
  blocked: boolean
  /**
   * Whether to open the first-run wizard. Decided in the main process (see
   * main/setup/status.ts) so the rule for "is this machine ready" lives in one place
   * rather than being restated by every surface that asks.
   */
  needsSetup: boolean
}

export type ScriptCategory = 'dev' | 'build' | 'test' | 'lint' | 'other'
export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'bun'

export interface PackageScript {
  name: string
  command: string
  category: ScriptCategory
}

/**
 * One `package.json` of a repository, with the scripts it can run.
 *
 * A repository is offered as a LIST of these and not as one flat script list, because a
 * monorepo has several packages defining the same `dev` and the same `build`, and the
 * package they belong to is the only thing that tells them apart. Single-package
 * repositories simply come back with one entry.
 */
export interface ScriptPackage {
  /** Repo-relative directory of the package — `''` for the repository root. */
  workspace: string
  /** What the dropdown heads the group with: the directory name (repo name at the root). */
  label: string
  /** Resolved per package, by walking up to the repository's lockfile. */
  packageManager: PackageManager
  /** Ordered by category (dev first, `other` last), then by name. */
  scripts: PackageScript[]
}

export interface ProjectScripts {
  /** Packages with at least one script, root first. Empty for a repository with none. */
  packages: ScriptPackage[]
}

export interface ScriptTerminalInfo {
  id: string
  scriptName: string
  fullCommand: string
  agentId: string
  agentName: string
  /**
   * The ATTACHED repository the script belongs to, which is what its card is filed
   * under — never the package directory it actually runs in. That one is `workspace`,
   * and keeping the two apart is what puts a `webapp/dev` card on the repository card
   * that launched it.
   */
  projectPath: string
  /**
   * Repo-relative package directory the script runs in, absent at the repository root.
   *
   * Also what distinguishes two running scripts of the same name: `dev` in `webapp` and
   * `dev` in `desktop` are two processes, and only this tells the surfaces that list
   * them — and the dropdown greying out an already-running entry — which is which.
   */
  workspace?: string
  state: 'running' | 'error'
  /**
   * The local URLs this script announced it serves on, in the order they were printed.
   *
   * A list and not a single URL because one script routinely starts several servers —
   * `dev:local` running the API next to the front end — and the first one to boot is not
   * the one the person wants to open. Empty (or absent) for every script that serves
   * nothing — a linter, a test run, a build — which is exactly what makes it the test
   * for "offer to open this in a browser". Filled from the script's own output (see
   * `src/server-url.ts`), never guessed from its name.
   */
  serverUrls?: string[]
}

/** One selectable answer of an `AskUserQuestion` call. */
export interface TrayQuestionOption {
  label: string
  description?: string
  /** What picking it would produce (a PR body, a snippet), markdown: the TUI shows it beside the options. */
  preview?: string
}

/**
 * One of the questions of an `AskUserQuestion` call, which may carry several.
 * `prompt` is the tool's own `question` text, verbatim: it is the key an answer is
 * filed under (see `TrayAnswerChoice` `answers`).
 */
export interface TrayQuestionItem {
  prompt: string
  header?: string
  options: TrayQuestionOption[]
  multiSelect?: boolean
}

/**
 * A question an agent is blocked on, surfaced in the menu bar panel so it can be
 * answered without bringing the app to the front (see main/questions/).
 *
 * `token` is what makes a late click safe: it is minted per question, and
 * `tray:answerQuestion` compares it against the store BEFORE writing anything to
 * the PTY. Answer the same question in the main window and the store is cleared,
 * so a click on the panel's now-stale card writes nothing at all.
 *
 * `unsupported` marks a question the panel cannot answer (several questions in one
 * call, no readable option, or the user has since typed in the terminal): the card
 * is still shown, but only offers "Open agent".
 */
export interface TrayQuestion {
  token: string
  /** `ask` = an AskUserQuestion tool call; `permission` = a permission prompt. */
  kind: 'ask' | 'permission'
  prompt: string
  /**
   * Empty for `permission`: the panel renders Allow / Deny from its own catalogue
   * rather than parroting the TUI's wording, which we never see.
   */
  options: TrayQuestionOption[]
  /**
   * Several options may be picked at once — the card renders checkboxes and a submit
   * button instead of one-click rows, and the answer carries every index.
   */
  multiSelect?: boolean
  /** Last lines of the terminal, ANSI-stripped — the real prompt, for permissions. */
  preview?: string
  receivedAt: number
  unsupported?: boolean
  /** Every question of an `ask`, the first one included (`prompt` and `options` repeat it). */
  questions?: TrayQuestionItem[]
  /**
   * The app holds the agent's AskUserQuestion hook open: Claude Code shows no dialog of
   * its own, and the answer goes back through the hook instead of being typed into the
   * TUI. Every form is answerable then — several questions, a free-text answer. See
   * main/questions/pending-questions.ts.
   */
  held?: boolean
}

/**
 * What the user clicked on a question card. Indexes are 0-based and refer to
 * `TrayQuestion.options` (for a permission, index 0 is Allow).
 *
 * `options` is the multiSelect answer: every box the user ticked, submitted in one
 * go. It is a separate variant rather than an array on `option` so that a card and
 * a question that disagree about multiSelect cannot silently half-work — `keysFor`
 * matches the variant against the question and refuses the mismatch.
 */
export type TrayAnswerChoice =
  | { kind: 'option'; index: number }
  | { kind: 'options'; indexes: number[] }
  | { kind: 'deny' }
  /**
   * One answer per question of a held `ask`, in order: an option's label, several
   * labels joined by ", " (Claude Code's own spelling for a multiSelect), or free text.
   */
  | { kind: 'answers'; answers: string[] }

/**
 * Why an answer was refused. `stale`: the question was answered, replaced or expired;
 * `unsupported`: it cannot be answered from a choice; `busy`: another answer to it is
 * being typed; `write-failed`: the terminal did not take the keystrokes (the question is
 * kept); `invalid`: a choice that does not fit the question.
 */
export type TrayAnswerRefusal = 'stale' | 'unsupported' | 'busy' | 'write-failed' | 'invalid'

/**
 * Outcome of `tray:answerQuestion`. `ok: false` means the agent was not answered,
 * which is the only distinction the panel acts on; for every reason but
 * `write-failed` (some keystrokes may have landed, so the question is kept to be
 * finished by hand), nothing at all reached the PTY. `reason` is for the iPhone
 * (remote/PROTOCOL.md §10), which tells its user why; the panel ignores it.
 */
export interface TrayAnswerResult {
  ok: boolean
  reason?: TrayAnswerRefusal
}

/**
 * One row of the menu bar panel (renderer/pages/TrayPopover). A flattened
 * AgentSummary: `createdAt` is a number because it crosses IPC, where a Date
 * would arrive as a string.
 */
export interface TrayAgent {
  id: string
  name: string
  state: TerminalState
  ticketId: string
  title: string
  createdAt: number
  /** Absent for the overwhelmingly common case: an agent nobody is waiting on. */
  pendingQuestion?: TrayQuestion
}

/**
 * The panel's view of the updater — deliberately narrower than main's
 * `UpdateStatus`, because the panel only has a version chip in its header to say
 * this with: it either offers a check, reports one in flight, or offers a restart.
 */
export type TrayUpdate =
  | { phase: 'idle' }
  | { phase: 'checking' }
  /** Found AND being fetched — the download starts on its own (see `autoDownload`). */
  | { phase: 'downloading'; percent: number }
  | { phase: 'ready'; version: string }
  | { phase: 'error' }

/** Everything the menu bar panel paints, in one poll (see `tray:getState`). */
export interface TrayState {
  version: string
  update: TrayUpdate
  agents: TrayAgent[]
}

/**
 * Where a modified file changed, as line numbers in the file as it stands now.
 *
 * `removedBefore` is a "sits before" position, not a line that exists: a deletion is
 * rendered as an extra visual row inserted ahead of that line. Neither array is a DOM
 * row index for that reason — anything positioning against the rendered document has
 * to measure it, not count these.
 */
export interface ChangedLines {
  added: number[]
  removedBefore: number[]
}

/** How git describes what happened to a file, as the sidebar's stats report it. */
export type ChangedFileStatus = 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked'

/**
 * One entry of a repository's uncommitted-changes list.
 *
 * It lives HERE rather than beside the sidebar that first read it because the store
 * now holds a snapshot of these — the review drawer stacks every changed file of a
 * repository, and the list it renders is frozen at the moment the reader clicked so
 * the five-second git poll cannot re-key the cards mid-read. The store may not import
 * from a component folder, so the shape moved to the shared module instead of the
 * dependency being pointed the wrong way.
 *
 * `additions`/`deletions` are the repository's own count, not a measurement of the
 * rendered document. An untracked file has no diff for git to count, so its additions
 * are counted from the file itself — every line of it is new — and its deletions are 0.
 * Both still arrive as 0 where there is nothing countable (a binary file, one too large
 * to read on the poll), so every reader of these two has to treat "both zero" as "no
 * figure to show" rather than as "nothing changed".
 */
export interface ChangedFile {
  path: string
  additions: number
  deletions: number
  status: ChangedFileStatus
}

/** Everything `config:readFile` can answer, as the renderer receives it. */
export type FilePreviewResult =
  | {
      encoding: 'utf8'
      content: string
      highlightedHtml: string | null
      /**
       * The same document with everything but the changed regions left out, each
       * kept with a few lines of unchanged code around it and every cut marked.
       *
       * Present only where there is something to collapse: a modified or renamed
       * file whose changes do not already cover it. Absent on an added, untracked or
       * deleted file — every line there is a change, so the collapsed view would be
       * the full one — and absent when the file is short enough that the context
       * reaches both ends. Its absence is the signal the preview's header reads to
       * decide whether to offer the expand toggle at all.
       *
       * `highlightedHtml` above stays the whole file either way. This is a second
       * rendering of the same read, not a replacement for it: the toggle switches
       * between the two without going back to disk.
       *
       * One spelling of "absent", deliberately: the field is either a string or
       * missing. Admitting `null` as well would give a two-state fact three states,
       * and every reader would have to normalise before asking the only question
       * anyone asks of it — is there a second rendering or not.
       */
      changesOnlyHtml?: string
      size: number
      mimeHint: string
      /**
       * Present only for a file read against a diff. On an added, untracked or
       * deleted file every line is changed, so the positions would say nothing the
       * status does not already say — and spelling out `[1..n]` for a large file
       * would be pure IPC weight.
       */
      changedLines?: ChangedLines
    }
  | { encoding: 'binary'; size: number; mimeHint: string; content?: never }
  | { encoding: 'image'; content: string; size: number; mimeHint: string }
  | { error: 'too_large'; size: number }
  | { error: 'path_traversal' | 'not_found' }

export interface BranchCommit {
  hash: string
  shortHash: string
  subject: string
  author: string
  date: string
  relativeDate: string
  isPushed: boolean
}

export interface UserProfile {
  name: string
  role: 'product' | 'dev' | 'design' | 'qa' | 'ops' | 'manager' | 'other'
  technical_level: 'beginner' | 'intermediate' | 'expert'
  communication_style?: 'simple' | 'technical' | 'detailed'
  languages?: string[]
  freeText?: string
  /**
   * The `avatars` Storage object path of the profile photo (`<uid>/avatar.webp`),
   * or absent. Mapped from `profiles.avatar_url` by CloudStore.loadProfile.
   *
   * INERT, and worth knowing before building on it: `loadProfile` returns null
   * unless name/role/technical_level are all set, so a user who set a photo
   * without filling their profile in yields no UserProfile at all and this field
   * is never seen. The avatar is therefore read through
   * CloudStore.getAvatarDataUrl(), which selects the column on its own. This
   * declaration exists so the type matches the row, and it is deliberately not
   * written by saveProfile — see that method.
   */
  avatar_url?: string
}

// The display labels for these fields used to live here as English literals.
// They are now catalogue keys in i18n/profileLabels.ts — this module cannot hold
// them, because it is what i18n/ imports (LanguageId, LANGUAGE_LOCALE), and
// reaching back for MessageKey would close the cycle.

// ---------------------------------------------------------------------------
// Remote access: the iPhone companion's relay (#352, main/remote/PROTOCOL.md)
// ---------------------------------------------------------------------------

/** A paired iPhone, as the settings page lists it. Its key never leaves the main process. */
export interface RemoteDevice {
  phoneId: string
  name: string
  /** Epoch ms. */
  pairedAt: number
  /** Epoch ms of the last message the phone sent, to the minute. Absent until it sends one. */
  lastSeenAt?: number
}

/**
 * Where the relay stands. `off`: remote mode is off, nothing is joined or published.
 * `signed-out`: remote mode is on but there is no cloud session to join with.
 */
export type RemoteRelayStatus = 'off' | 'signed-out' | 'reconnecting' | 'live'

export interface RemoteState {
  /** Remote mode. Mac-local, off by default, never written to the cloud. */
  enabled: boolean
  status: RemoteRelayStatus
  /** The paired devices of the signed-in account. Empty when signed out. */
  devices: RemoteDevice[]
  /** The name this Mac announces to its phones (os.hostname, cleaned). */
  macName: string
}

/**
 * One pairing in progress, driven by the main process:
 * - `waiting`: the QR is up; `qr` and `expiresAt` change every 60 s (a fresh token each time).
 * - `confirm`: a phone scanned it; `code` and `deviceName` await the user's decision.
 * - `paired`: approved; the device is in `RemoteState.devices`.
 * - `rejected`: the token expired, was already used, or the user declined.
 */
export interface RemotePairing {
  phase: 'waiting' | 'confirm' | 'paired' | 'rejected'
  /** The QR's text (PROTOCOL.md §7), present in `waiting`. */
  qr?: string
  /** Epoch ms at which `qr` stops being accepted. */
  expiresAt?: number
  /** The 4-digit code, present in `confirm`. */
  code?: string
  deviceName?: string
  reason?: 'expired' | 'used' | 'declined'
  /**
   * The `startPairing` call this pairing belongs to: a fresh id per call, on every pairing it
   * emits. `cancelPairing(attemptId)` closes that attempt only, so a late cleanup for an older
   * call cannot close a newer one.
   */
  attemptId?: string
}
