import { CardHeading, type CardCollapse, type CardHeadingTone } from './CardHeading'
import { ExternalLink, Eye } from './icons'
import { Icon } from './Icon'
import { Reveal } from './Reveal'
import { RowList } from './RowList'
import { Status, type StatusTone } from './Status'

/**
 * CLAUDE'S REVIEW OF A COLLEAGUE'S PULL REQUEST, in the reviewer's column (#349).
 *
 * TWO MOMENTS. While Claude asks what to post, the card is the draft: the proposed verdict, the
 * figures, and every comment, most important first. Once the review is posted or declined, each
 * row says whether it went out, and a posted one opens its comment on GitHub.
 *
 * A STRIP OF FIGURES, then the list. A figure the caller leaves out takes no room: the others
 * share the width. No comment, no list: the heading already says so.
 *
 * NOTHING TO CHOOSE here: picking and editing the comments happens in the chat.
 *
 * IT FOLDS under its heading when the caller gives `collapse`: the heading keeps the count, the
 * figures and the comments go. The column folds it once the review is out.
 */

/** The verdict's own ink: settled is green, waiting on the author orange, the rest plain. */
export type ReviewResultVerdictTone = 'orange' | 'green' | 'ink'

const VERDICT_INK: Record<ReviewResultVerdictTone, string> = { orange: 'text-orange', green: 'text-green', ink: 'text-ink' }

/** The ink of a posted comment's badge: went out (green), answered (accent), unanswered (neutral). */
export type ReviewResultPostedTone = 'green' | 'accent' | 'neutral'

const POSTED_INK: Record<ReviewResultPostedTone, string> = { green: 'text-green', accent: 'text-accent', neutral: 'text-text-secondary' }

export interface ReviewResultFigure {
  /** "1 of 3", "5 / 10". */
  value: string
  /** Under it: "Requirements", "Confidence". */
  label: string
}

export interface ReviewResultComment {
  /** Stable across renders. */
  id: string
  /** On the plate, translated: "To address", "Minor · tests". */
  label: string
  tone: StatusTone
  /** `retry.ts:41`, `retry.ts` for a whole file, absent for the whole PR. */
  location?: string
  text: string
  /**
   * Once posted: "Posted", with the comment's address, or "Not posted" without. Absent in a draft.
   * Once the author pushed since the review (#406), who answered: "Reply from paul" (`accent`)
   * or "No reply" (`neutral`). Green, "Posted"'s own ink, when left out.
   */
  posted?: { label: string; url?: string; tone?: ReviewResultPostedTone }
  /** Stepped back: a comment that did not go out. */
  muted?: boolean
}

export interface ReviewResultCardProps {
  /** "Claude's review". */
  title: string
  /** At the far end of the heading: "4 comments", "3 of 4 posted", "No comment". */
  value: string
  tone: CardHeadingTone
  verdict: { value: string; note: string; tone: ReviewResultVerdictTone }
  /** Absent when nothing checkable was asked. */
  requirements?: ReviewResultFigure
  /** Absent when the score is off. */
  confidence?: ReviewResultFigure
  /** Most important first. Empty, the list is left out. */
  comments: ReviewResultComment[]
  onOpenComment: (url: string) => void
  /** Folds the figures and the comments under the heading, which keeps the count. Absent, always out. */
  collapse?: CardCollapse
  /** Margins. Not the padding or the hairline that closes the band. */
  className?: string
}

const CELL = 'min-w-0 px-3 py-2.5 flex flex-col'
const POSTED = 'ml-auto flex items-center gap-1.5 text-[13px] flex-shrink-0'

function Figure({ value, label, className, wide = false }: ReviewResultFigure & { className: string; wide?: boolean }) {
  return (
    <div className={`${wide ? 'flex-[1.7]' : 'flex-1'} ${CELL}`}>
      <span className={`text-base font-bold leading-snug truncate ${className}`} title={value}>{value}</span>
      <span className="text-[13px] text-text-secondary truncate" title={label}>{label}</span>
    </div>
  )
}

export function ReviewResultCard({
  title,
  value,
  tone,
  verdict,
  requirements,
  confidence,
  comments,
  onOpenComment,
  collapse,
  className = '',
}: ReviewResultCardProps) {
  return (
    <section className={`px-4 py-5 flex flex-col border-b border-line-subtle ${className}`.trim()}>
      <CardHeading icon={Eye} title={title} value={value} tone={tone} collapse={collapse} />
      <Reveal open={collapse?.open ?? true}>
        {/* The gap under the heading is INSIDE the fold, so it goes with the figures. */}
        <div className="pt-4 flex flex-col gap-4">
          <div className="rounded-xl bg-ink/5 flex divide-x divide-line-subtle">
            <Figure value={verdict.value} label={verdict.note} className={VERDICT_INK[verdict.tone]} wide />
            {requirements && <Figure {...requirements} className="text-ink" />}
            {confidence && <Figure {...confidence} className="text-ink" />}
          </div>
          {comments.length > 0 && (
            <RowList>
              {comments.map((comment) => {
                const { posted } = comment
                const url = posted?.url
                return (
                  <li key={comment.id} className="px-3 py-3 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Status label={comment.label} tone={comment.tone} strength="soft" size="sm" />
                      {comment.location && (
                        <span className="font-mono text-[13px] text-text-secondary truncate" title={comment.location}>
                          {comment.location}
                        </span>
                      )}
                      {posted && url && (
                        <button
                          type="button"
                          onClick={() => onOpenComment(url)}
                          className={`${POSTED} ${POSTED_INK[posted.tone ?? 'green']} p-0 border-none bg-transparent cursor-pointer rounded-md hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50`}
                        >
                          {posted.label}
                          <Icon glyph={ExternalLink} size="sm" tone="inherit" />
                        </button>
                      )}
                      {posted && !url && (
                        <span className={`${POSTED} ${comment.muted ? 'text-text-secondary' : POSTED_INK[posted.tone ?? 'green']}`}>
                          {posted.label}
                        </span>
                      )}
                    </div>
                    <p className={`m-0 text-sm leading-snug break-words ${comment.muted ? 'text-text-secondary' : 'text-ink'}`}>
                      {comment.text}
                    </p>
                  </li>
                )
              })}
            </RowList>
          )}
        </div>
      </Reveal>
    </section>
  )
}
