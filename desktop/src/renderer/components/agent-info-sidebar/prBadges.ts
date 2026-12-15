import type { PRTone } from '@ds/desktop'
import { CheckCircle2, Circle, MinusCircle } from '@ds/desktop/icons'
import type { MessageKey } from '../../i18n'
import type { PRReviewThread, RepositoryMetadata } from '../../../types'

/**
 * The pull request's vocabulary: which word and which tint each GitHub enum wears.
 *
 * HERE AND NOT IN THE DESIGN SYSTEM because every entry names a `MessageKey` — the
 * catalogue is the app's, and the design system receives strings already translated.
 * HERE AND NOT IN `usePRWatchCard` because two surfaces read them: the sidebar's pull
 * request card and the comments panel (`pr-comments/*`). Two copies of a mapping from an
 * API enum to a word and a tint is how the row and the panel end up disagreeing about
 * `DISMISSED`.
 */

/**
 * The review verdict as a badge.
 *
 * On an open PR the state is the one thing the reader already knows — the card is there,
 * so the PR is open — while "Changes requested" is what they opened the sidebar to find
 * out. Same tint scale as the state badge, so whichever of the two ends up in the slot
 * reads as the same badge.
 */
export const REVIEW_BADGE: Record<
  NonNullable<RepositoryMetadata['prReviewStatus']>,
  { label: MessageKey; tone: PRTone }
> = {
  approved: { label: 'prReview.approved', tone: 'green' },
  'changes-requested': { label: 'prReview.changesRequested', tone: 'red' },
  commented: { label: 'prReview.commented', tone: 'blue' },
  pending: { label: 'prReview.pending', tone: 'yellow' },
}

/**
 * GraphQL review verdicts, mapped onto the badge vocabulary the card already speaks.
 *
 * PENDING never reaches the list — an unsubmitted draft only its author can see. But
 * DISMISSED does: `reviews(last:30)` returns a retracted review, body and all, and this
 * map has no key for it because `REVIEW_BADGE` is typed on `prReviewStatus`, which has
 * none either. So a verdict may legitimately fail to map, and the row falls back to a
 * neutral marker rather than rendering unlabelled — otherwise a dismissed review would be
 * indistinguishable from a PR conversation comment.
 */
export const REVIEW_STATE_BADGE: Record<string, keyof typeof REVIEW_BADGE> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes-requested',
  COMMENTED: 'commented',
}

/**
 * The three states a review thread can be in, as the row's trailing pill.
 *
 * Icon plus a word, not a tinted capsule: the review verdicts beside it already own the
 * tinted-capsule treatment, and a second one in the same row would read as a second
 * verdict. The panel draws the icon one size up, but the size is at the call site rather
 * than in here, so there is nothing in this map for it to fork.
 */
export const THREAD_STATE: Record<
  PRReviewThread['state'],
  { Icon: typeof CheckCircle2; tone: PRTone; label: MessageKey; strong?: boolean }
> = {
  open: { Icon: Circle, tone: 'blue', label: 'agentInfo.pr.threadOpen' },
  // The one state drawn as a BADGE rather than a word beside an icon. Resolved is the
  // state the reader is looking for: it is what separates "still to do" from "done" in a
  // list of twenty threads, and the badge is what lets a row be skipped at a glance.
  resolved: {
    Icon: CheckCircle2,
    tone: 'green',
    label: 'agentInfo.pr.commentResolved',
    strong: true,
  },
  // The diff moved out from under it, so the line it hangs on no longer exists — quiet
  // rather than tinted: nothing is wrong, it is just stale.
  outdated: { Icon: MinusCircle, tone: 'muted', label: 'agentInfo.pr.threadOutdated' },
}

/**
 * The `owner/repo` and the number, off a pull request URL.
 *
 * Both surfaces that name a PR — the card's header and the comments panel's — identify it
 * the same way and from the same string, so the grammar is written once.
 *
 * Deliberately loose, and not the anchored `parsePRUrl` in `main/github.ts`: that one is
 * the gate on what the app will act on, and it lives in a module that pulls in
 * `child_process`, so the renderer cannot have it. This one only decides what a header
 * prints.
 *
 * `undefined` on both halves rather than a null object, so a caller can fall back per
 * field — the panel prints the number without the slug when only one parses.
 */
export function prUrlParts(url: string): { repoSlug?: string; prNumber?: string } {
  const parsed = url.match(/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/)
  return parsed ? { repoSlug: `${parsed[1]}/${parsed[2]}`, prNumber: parsed[3] } : {}
}
