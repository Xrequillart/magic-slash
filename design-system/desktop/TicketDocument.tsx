import type { ReactNode, Ref } from 'react'
import { Text, TEXT_FACE } from './Text'
import { TrackerBadge, type Tracker } from './TrackerBadge'

/**
 * A TICKET AS A DOCUMENT: its id, its title, who opened it, what it says, and then the
 * conversation it started.
 *
 * THE DESCRIPTION HAS NO CARD. It is the page, not an object on it, and the replies keep
 * theirs because each of them IS an object: somebody's, with a date. Two hairlines do the
 * rest, one under the heading and one where the ticket stops and the thread begins.
 *
 * THE ID SITS ABOVE THE TITLE and not beside it. A `3xl` title wraps to two lines more
 * often than not, and a chip centred on the pair reads as belonging to neither.
 */

export interface TicketDocumentProps {
  tracker: Tracker
  /** `PER-1234` or `#234`, printed exactly as given. */
  ticketId: string
  title: string
  /** Who opened it, when, and how much was said since. One sentence, already translated. */
  byline: string
  /** The heading block, for a caller that watches it scroll away. */
  headingRef?: Ref<HTMLDivElement>
  /** The description. A node because it is rendered markdown, and the renderer is the app's. */
  children: ReactNode
  /** The replies, normally `CommentCard`s. Absent draws no second hairline either. */
  thread?: ReactNode
  /** Margins and width. */
  className?: string
}

export function TicketDocument({
  tracker,
  ticketId,
  title,
  byline,
  headingRef,
  children,
  thread,
  className = '',
}: TicketDocumentProps) {
  return (
    <article className={`flex flex-col gap-5 min-w-0 ${className}`.trim()}>
      <div ref={headingRef} className="flex flex-col items-start gap-4 min-w-0">
        <TrackerBadge tracker={tracker} ticketId={ticketId} size="md" />
        {/* A real `h1` and not a `Text`, which is a `<span>` and tops out at `2xl`. */}
        <h1 className={`${TEXT_FACE} max-w-full text-3xl font-bold text-ink leading-tight break-words`}>{title}</h1>
        <Text tone="secondary">{byline}</Text>
      </div>
      <div className="border-t border-line-subtle pt-5 min-w-0">{children}</div>
      {thread && <div className="border-t border-line-subtle pt-5 flex flex-col gap-3 min-w-0">{thread}</div>}
    </article>
  )
}
