import type { PRReviewer, PRStatusSnapshot, RepositoryMetadata, TerminalMetadata } from '../../types'

/**
 * How the PR watcher moves a session's status forward from what it reads on GitHub.
 *
 * Its own module, importing nothing but types, for the reason `merge-detection.ts`
 * gives: `watcher.ts` reaches `node-pty` and `electron`, and this is the part worth a
 * unit test — a status written at the wrong moment overwrites what somebody chose by
 * hand, and a status never written leaves the session saying `PR created` for a week.
 *
 * Three decisions, kept apart on purpose:
 *  - `detectPRStatusEvent` says what HAPPENED on the PR since the last persisted read,
 *    if anything — and only a FRESH event counts. Everything is measured against the
 *    agent's persisted repositoryMetadata, like `reviewNotificationEvent`: the
 *    in-memory map is empty after every launch, and a review that landed overnight is
 *    still news the morning after. A field a row written by an older version does
 *    not carry is "no baseline", which announces nothing — nothing is known to have
 *    changed, and that read must not overwrite a status picked in the select. The
 *    one exception is the very first read of a PR (`isFirstRead`), where the
 *    reviewers requested at creation are news.
 *  - `nextSessionStatus` says whether that event may MOVE the status: only forwards,
 *    never over `done`, with one way back: a new round of changes requested reopens
 *    `Review addressed`. A status chosen by hand therefore holds until the next event,
 *    and even then only an event further down the workflow replaces it.
 *  - `changesAwaitAnswer` reads the PR as it STANDS, fresh or not: a human reviewer has the
 *    last word on an open thread, whether their review asked for changes or only commented. An event is seen once, so one missed (read
 *    by an older version, or overwritten by a skill finishing at the same moment) left the
 *    session saying "nothing to do" for good. This is what catches it up.
 */

export type SessionStatus = NonNullable<TerminalMetadata['status']>

/** The statuses the watcher can set — each is the session's name for a PR event. */
export type PRStatusEvent = 'in review' | 'changes requested' | 'PR merged'

/**
 * The coder workflow, in order. A COPY of `STATUSES_BY_TYPE.coder`
 * (renderer/components/agent-info-sidebar/utils.ts), not an import: main must not
 * reach into the renderer's tree. The test pins the two together.
 *
 * The order is a line and reviewing is a loop: `Review addressed` sits after `changes
 * requested`, yet a reviewer can ask again once the fixes are pushed. `nextSessionStatus`
 * makes that one exception.
 */
export const CODER_STATUS_ORDER: readonly SessionStatus[] = [
  '',
  'in progress',
  'committed',
  'ready for PR',
  'PR created',
  'CI green',
  'in review',
  'changes requested',
  'Review addressed',
  'PR merged',
  'done',
]

/** Position in the coder workflow; -1 for a status outside it (a planner's). */
export function statusRank(status: string | undefined): number {
  return CODER_STATUS_ORDER.indexOf((status ?? '') as SessionStatus)
}

function pendingLogins(list: readonly PRReviewer[]): Set<string> {
  return new Set(list.filter(r => r.verdict === 'pending').map(r => r.login))
}

/**
 * Whether `reviewer`'s verdict comes from a review submitted after `baseline` (epoch
 * ms). No timestamp on either side proves nothing, and announces nothing.
 */
function submittedSince(reviewer: PRReviewer, baseline: number | undefined): boolean {
  if (baseline === undefined || !reviewer.submittedAt) return false
  const at = Date.parse(reviewer.submittedAt)
  return Number.isFinite(at) && at > baseline
}

/** The persisted fields `detectPRStatusEvent` reads. */
export type StatusBaseline = Pick<
  RepositoryMetadata,
  | 'prState'
  | 'prMerged'
  | 'prReviewStatus'
  | 'prReviewerList'
  | 'prLastFeedbackAt'
  | 'prLastCheckedAt'
  | 'prWatchError'
  | 'prReviewUpdatedAt'
>

/** The parts of a read `detectPRStatusEvent` reads. */
export type StatusRead = Pick<
  PRStatusSnapshot,
  'merged' | 'status' | 'reviewerList' | 'reviewRequestsUnavailable' | 'latestReview' | 'unansweredBy'
>

/**
 * Whether this is the very first read of the PR: the watcher has never read it, as
 * right after `/magic:pr` announced it. Nothing a successful read writes is there, and
 * neither is `prLastCheckedAt` — unless all it stamped is a failure (`prWatchError`),
 * which learnt nothing about the PR either.
 *
 * Kept apart from a row written by an older version, which WAS watched (its
 * `prLastCheckedAt`, its `prState`…) but carries no `prReviewerList`: that one has no
 * baseline, and stays silent.
 */
export function isFirstRead(existing: StatusBaseline): boolean {
  const neverReadOk =
    existing.prState === undefined &&
    existing.prMerged === undefined &&
    existing.prReviewStatus === undefined &&
    existing.prReviewerList === undefined &&
    existing.prLastFeedbackAt === undefined &&
    existing.prReviewUpdatedAt === undefined
  return neverReadOk && (existing.prLastCheckedAt === undefined || existing.prWatchError !== undefined)
}

/**
 * What happened on the PR since the last persisted read, as a session status; the
 * furthest one when several happened at once (a merge that lands with its approval
 * reads `PR merged`). `null` when nothing fresh happened, or when there is no
 * baseline to say so.
 *
 *  - `PR merged`: the PR is merged now and the last read saw it open. `prState` is
 *    the baseline — every successful read has written it since it exists.
 *  - `changes requested`: the PR-wide verdict turned to `changes-requested`, or a
 *    reviewer's own verdict did through a review submitted since the last read (a
 *    second reviewer asking for changes on a PR that already had a request, or the same
 *    one asking again, reads the same PR-wide, and is still a fresh request).
 *  - `in review`: a review was requested of somebody who was not awaited before, or
 *    a human other than the author submitted a review or wrote in a review thread
 *    since the last read (`latestReview`). Bots and conversation comments never
 *    count: a deploy bot's comment is not somebody reviewing the PR.
 *
 * On the very first read (`isFirstRead`), the reviewers requested when the PR was
 * opened are fresh too: the baseline is "nobody awaited", not "unknown". Only the
 * requests — a verdict already there on a first read is not known to be news.
 *
 * Request detection is skipped when GitHub refused the requests part of this read
 * (`reviewRequestsUnavailable`): the pending reviewers are unknown then, not absent.
 */
export function detectPRStatusEvent(existing: StatusBaseline, snapshot: StatusRead): PRStatusEvent | null {
  if (snapshot.merged) {
    const sawItOpen = existing.prState !== undefined && existing.prState !== 'merged' && existing.prMerged !== true
    return sawItOpen ? 'PR merged' : null
  }

  const before = existing.prReviewerList

  const verdictTurnedToChanges =
    existing.prReviewStatus !== undefined &&
    existing.prReviewStatus !== 'changes-requested' &&
    snapshot.status === 'changes-requested'
  // Only a review SUBMITTED since the last read: a reviewer re-requested after asking
  // for changes reads `pending`, and when that request is withdrawn — or GitHub
  // withholds the requests — their old `changes_requested` shows again without
  // anybody having submitted anything. `prLastFeedbackAt` is the newest feedback the
  // last read saw, so a review newer than it is one that read could not have seen.
  const reviewerAskedForChanges =
    before !== undefined &&
    snapshot.reviewerList.some(
      r =>
        r.verdict === 'changes_requested' &&
        submittedSince(r, existing.prLastFeedbackAt),
    )
  if (verdictTurnedToChanges || reviewerAskedForChanges) return 'changes requested'

  const awaitedBefore = before ?? (isFirstRead(existing) ? [] : undefined)
  if (awaitedBefore !== undefined && !snapshot.reviewRequestsUnavailable) {
    const awaited = pendingLogins(awaitedBefore)
    if (snapshot.reviewerList.some(r => r.verdict === 'pending' && !awaited.has(r.login))) return 'in review'
  }

  const latest = snapshot.latestReview
  if (existing.prLastFeedbackAt !== undefined && latest && latest.at > existing.prLastFeedbackAt) return 'in review'

  return null
}

/**
 * The status the session moves to on `event`, or `null` to leave it as it is.
 *
 * Forwards only, except that a fresh request for changes reopens `Review addressed`: that
 * status says the PR waits for a new review, and this IS the new review. Held there, the
 * session said "nothing to do on your side" under a reviewer asking for changes.
 *
 * Never over `done`: `done` is the end of the workflow, written by
 * `/magic:done` once the ticket is closed, and no PR event can mean more than that. A
 * status outside the coder workflow (a planner's `planning`) is left alone too — the
 * watcher has no business deciding where an unknown status sits.
 */
export function nextSessionStatus(current: string | undefined, event: PRStatusEvent | null): PRStatusEvent | null {
  if (!event) return null
  if (current === 'done') return null
  const from = statusRank(current)
  if (from < 0) return null
  if (current === 'Review addressed' && event === 'changes requested') return event
  return statusRank(event) > from ? event : null
}

/** Where a PR is open and the ball is said to be in somebody else's court. */
const WAITING_STATUSES: readonly (string | undefined)[] = ['PR created', 'CI green', 'in review', 'Review addressed']

/**
 * Whether a human reviewer still waits for an answer: theirs is the last word on an open
 * thread. Their verdict does not matter: a review that only comments asks for an answer
 * as much as one that requests changes, and GitHub's "Comment" is how most reviewers
 * write. Bots never count, `unansweredBy` leaves them out (`github-graphql.ts`).
 *
 * The thread, not the verdict, says when it is over: `/magic:resolve` replies on every
 * thread it treats, which hands the last word back to the author. A reviewer whose review
 * was re-requested (`pending`) is not waited on either: re-requesting hands the PR back to
 * them, answered thread or not.
 */
export function changesAwaitAnswer(snapshot: StatusRead): boolean {
  if (snapshot.merged) return false
  const rerequested = new Set(snapshot.reviewerList.filter(r => r.verdict === 'pending').map(r => r.login))
  return (snapshot.unansweredBy ?? []).some(login => !rerequested.has(login))
}

/**
 * The reviewer list to persist when GitHub refused the requests part of a read.
 *
 * The awaited reviewers are unknown on such a read, and persisting the list as served
 * would make them look withdrawn — then, on the next read that does see them, look
 * freshly requested, and move the status on a request that is days old. The previous
 * pending entries are carried over instead, unless that reviewer has since reviewed
 * (a review is newer than the request it answers).
 */
export function carryPendingReviewers(
  previous: readonly PRReviewer[] | undefined,
  current: readonly PRReviewer[],
): PRReviewer[] {
  const reviewed = new Set(current.map(r => r.login))
  const carried = (previous ?? []).filter(r => r.verdict === 'pending' && !reviewed.has(r.login))
  return [...current, ...carried]
}

/** What the watcher writes to the session on a read, and which history entries that write already logs. */
export interface StatusWritePlan {
  /** The status to write with the read, absent to leave the session's as it is. */
  status?: PRStatusEvent
  /**
   * History entries the watcher must NOT add itself, because writing `status` already
   * logs them through the metadata listener (STATUS_TO_ACTION): `changesRequested` for
   * `review_changes_requested`, `merged` for `merged`. When the status was held
   * instead (already past it, or `done`), nothing was logged and the watcher's own
   * entry is the only record — so this follows what is written, not what was detected.
   */
  suppressHistory: { changesRequested: boolean; merged: boolean }
}

/**
 * The watcher's whole status decision for one read: the event, whether it moves the
 * session, and which history entries that move already accounts for.
 */
export function planStatusWrite(
  existing: StatusBaseline,
  snapshot: StatusRead,
  currentStatus: string | undefined,
): StatusWritePlan {
  const status =
    WAITING_STATUSES.includes(currentStatus) && changesAwaitAnswer(snapshot)
      ? 'changes requested'
      : nextSessionStatus(currentStatus, detectPRStatusEvent(existing, snapshot))
  return {
    ...(status ? { status } : {}),
    suppressHistory: {
      changesRequested: snapshot.status === 'changes-requested' && status === 'changes requested',
      merged: status === 'PR merged',
    },
  }
}
