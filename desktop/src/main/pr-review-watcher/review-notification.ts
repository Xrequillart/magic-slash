import type { AggregatedReviewStatus, PRStatusSnapshot, RepositoryMetadata, TerminalMetadata } from '../../types'
import { discussionKey, inThread } from '../../types'

/**
 * What a watcher read has to announce about a PR's reviews, if anything.
 *
 * - `status`: the verdict moved (approved, changes requested, …). Named first
 *   because it is the stronger news, and it usually arrives WITH new feedback.
 * - `feedback`: somebody other than the author reviewed or commented again,
 *   while the verdict stayed put — the second comment on a `commented` PR, a new
 *   round on a `changes-requested` one. The verdict alone never saw these, which
 *   is why the watcher used to stay silent through most of a review.
 *
 * Both are measured against what is PERSISTED in the agent's repositoryMetadata,
 * not against the watcher's in-memory map. That map is empty after every launch,
 * so a review that landed overnight was taken as the starting point and never
 * announced. The persisted record survives the restart, and a field it does not
 * carry yet (a PR never read, a row from an older version) means "no baseline",
 * which announces nothing: the app never looked, so nothing is known to have
 * changed.
 *
 * Its own module, importing only types, for the reason `merge-detection.ts`
 * gives: `watcher.ts` reaches `node-pty`, and this is the part worth a unit test.
 */
export type ReviewNotificationEvent =
  | { kind: 'status'; status: AggregatedReviewStatus }
  | { kind: 'feedback'; author: string; at: number }

export function reviewNotificationEvent(
  existing: Pick<RepositoryMetadata, 'prReviewStatus' | 'prLastFeedbackAt'>,
  snapshot: Pick<PRStatusSnapshot, 'status' | 'latestFeedback'>,
): ReviewNotificationEvent | null {
  if (existing.prReviewStatus !== undefined && existing.prReviewStatus !== snapshot.status) {
    return { kind: 'status', status: snapshot.status }
  }
  const latest = snapshot.latestFeedback
  if (existing.prLastFeedbackAt !== undefined && latest && latest.at > existing.prLastFeedbackAt) {
    return { kind: 'feedback', author: latest.author, at: latest.at }
  }
  return null
}

/** What a reviewer session keeps of a read, to offer a new review once the author pushes (#406). */
export type ReviewerPushState = Pick<RepositoryMetadata, 'prHeadSha' | 'prPushSinceReview' | 'prRepliedUrls' | 'prReplyUnknownUrls'>

/**
 * The reviewer's side of a read (#406): the PR's head, how far the review is behind it, and
 * which posted comments the author answered. Pure, and never the 100 oids themselves: only
 * what is derived from them is persisted.
 *
 * - `prPushSinceReview` only while the head is past the commit the review read. `count` is the
 *   reviewed commit's distance from the newest one in the oids read; that commit missing from
 *   them (a force-push rewrote it, or more than 100 commits since) leaves `count` out.
 * - `prRepliedUrls` only once the review has posted comments with a link; `prReplyUnknownUrls`
 *   for those whose thread has older replies left unread.
 *
 * A comment or a CI run without a push changes neither the head nor the oids, so nothing here.
 */
export function reviewerPushState(
  review: RepositoryMetadata['review'],
  snapshot: Pick<PRStatusSnapshot, 'headSha' | 'commitOids' | 'repliedThreadUrls' | 'unreadReplyThreadUrls'>,
): ReviewerPushState {
  const reviewed = review?.result?.headSha
  const head = snapshot.headSha || undefined
  let push: ReviewerPushState['prPushSinceReview']
  if (reviewed && head && reviewed !== head) {
    const oids = snapshot.commitOids ?? []
    const at = oids.lastIndexOf(reviewed)
    const count = at >= 0 && oids[oids.length - 1] === head ? oids.length - 1 - at : 0
    push = count > 0 ? { from: reviewed, count } : { from: reviewed }
  }
  const replied = new Set(snapshot.repliedThreadUrls ?? [])
  const urls = (review?.result?.comments ?? []).map((comment) => comment.url).filter(inThread)
  const repliedUrls = urls.filter((url) => replied.has(discussionKey(url)!))
  const unread = new Set(snapshot.unreadReplyThreadUrls ?? [])
  const unknownUrls = urls.filter((url) => unread.has(discussionKey(url)!))
  return {
    ...(head ? { prHeadSha: head } : {}),
    ...(push ? { prPushSinceReview: push } : {}),
    ...(urls.length > 0 ? { prRepliedUrls: repliedUrls } : {}),
    ...(unknownUrls.length > 0 ? { prReplyUnknownUrls: unknownUrls } : {}),
  }
}

/** A push to announce to a reviewer session (#406). */
export interface ReviewerPushEvent {
  /** The PR's new head: the event's id, so each push is announced once. */
  sha: string
  /** Commits pushed since the review; absent when unknown. */
  count?: number
  author?: string
}

/**
 * Whether this read saw the author push to a PR the session has reviewed (#406), measured
 * against what is PERSISTED, as `reviewNotificationEvent` is: a session without a recorded head
 * yet (the first read after an update) has no baseline and announces nothing.
 *
 * Only on a `reviewed` session (a review under way is the news), an open PR, a review that
 * says which commit it read, and a head that moved both past that commit and since the last
 * read. The count is given only when it was counted from the commit the review read.
 */
export function reviewerPushEvent(
  existing: Pick<RepositoryMetadata, 'prHeadSha' | 'review'>,
  snapshot: Pick<PRStatusSnapshot, 'headSha' | 'merged' | 'closed' | 'author'>,
  sessionStatus: TerminalMetadata['status'],
  push?: RepositoryMetadata['prPushSinceReview'],
): ReviewerPushEvent | null {
  const reviewed = existing.review?.result?.headSha
  const head = snapshot.headSha
  if (sessionStatus !== 'reviewed' || snapshot.merged || snapshot.closed) return null
  if (!head || !reviewed || reviewed === head) return null
  if (existing.prHeadSha === undefined || existing.prHeadSha === head) return null
  const count = push?.from === reviewed ? push.count : undefined
  return { sha: head, ...(count ? { count } : {}), ...(snapshot.author ? { author: snapshot.author } : {}) }
}
