import type { ReactNode } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { CardHeading } from './CardHeading'
import { FileText, Maximize2 } from './icons'

/**
 * THE SPEC OF A PLANNING AGENT, as one band of its column (board P2 to P7).
 *
 * A BAND LIKE THE CODER'S CARDS, and not the framed card it used to be: the heading with its
 * mark, then the content on a rounded tile, the way "3 files changed" lists its files. The
 * title, the plan badge and the status were in this card's own header; they are the column's
 * subject now (`AgentSubject`), as they are for a coder, so this band says one thing: the
 * document.
 *
 * NO SCROLL OF ITS OWN. The column scrolls, and the spec grows with it: a scroll region
 * inside a scroll region was the price of the old card filling the height that was left.
 */
/**
 * ONE ROW PER SECTION, on the tile the coder's cards list their rows on: each `##` heading of
 * the spec starts a row, ruled off the one above across the whole tile, at the size a row's
 * title has. The document's `#` title is not drawn: it is the column's subject already.
 *
 * Styled from here, on the document the app renders, rather than split into one block per
 * section: the comment layer anchors on the rendered blocks of ONE document, and cutting it in
 * pieces would cut the anchors with it. The rules assume the blocks are the root's children,
 * which is what the markdown view draws.
 */
const SECTIONS = `[&_h1]:!hidden
  [&_h2]:!text-[15px] [&_h2]:!font-medium [&_h2]:!mt-4 [&_h2]:!mb-1.5 [&_h2]:!pt-4 [&_h2]:!pb-0
  [&_h2]:border-t [&_h2]:!border-b-0 [&_h2]:border-line-subtle [&_h2]:-mx-5 [&_h2]:px-5
  [&_h2:first-of-type]:!mt-0 [&_h2:first-of-type]:!pt-0 [&_h2:first-of-type]:border-t-0
  [&_p]:!text-[13px] [&_p]:!text-text-secondary [&_li]:!text-[13px] [&_li]:!text-text-secondary`

export interface SpecCardProps {
  /** "The spec". Translated. */
  title: string
  /** Where it stands, on the right of the heading: the sections written so far, say. */
  value?: string
  /** The comments left on the document: a control of the app's, beside the heading. */
  comments?: ReactNode
  /** Opens the spec wide, in the file drawer. */
  expand: { label: string; onClick: () => void }
  /** The document, rendered by the app (it reads the file and carries the comments). */
  children: ReactNode
  /** Margins, or `BAND` from the column. Not the ground nor the layout. */
  className?: string
}

export function SpecCard({ title, value, comments, expand, children, className = '' }: SpecCardProps) {
  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <div className="flex items-center gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <CardHeading icon={FileText} title={title} value={value} />
        </div>
        {comments}
      </div>
      <div className={`min-w-0 rounded-xl bg-ink/5 overflow-hidden ${SECTIONS}`}>{children}</div>
      <div>
        <Button tone="neutral" size="sm" icon={Maximize2} onClick={expand.onClick}>
          {expand.label}
        </Button>
      </div>
    </Card>
  )
}
