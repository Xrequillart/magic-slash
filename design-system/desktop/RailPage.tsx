import type { ReactNode } from 'react'

/**
 * ONE THING GIVEN THE WHOLE PAGE, WITH ITS FACTS DOWN THE LEFT: a full-height rail, a
 * hairline, and a column of prose beside it.
 *
 * THE RAIL STAYS WHILE THE DOCUMENT SCROLLS, and that is what the shape is for. A page
 * with its facts under the title has to repeat them somewhere once the title has gone;
 * here they were never in the part that moves.
 *
 * THREE NODES, which this folder is normally suspicious of. A rail holds whichever fields
 * the thing has, a bar whichever moves it offers, and the document is rendered markdown:
 * all three are the app's, and what is drawn HERE is only where they go.
 *
 * ── THE SCROLLING PANE HAS TO BE A SIZE CONTAINER ─────────────────────────────────
 *
 * `100cqh` is the height of the pane this scrolls in, and it is needed twice: the hairline
 * runs to the bottom of the pane under a two-line ticket, and a rail taller than the pane
 * scrolls on its own instead of pinning its last fields out of reach. The caller puts
 * `[container-type:size]` on that pane. Without it the unit falls back to the viewport,
 * which is taller than any modal and leaves the end of a long rail unreachable.
 */

/** The measure. Past this a line of 14px prose is too long to find the start of the next. */
const MEASURE = 'w-full max-w-[780px]'

export interface RailPageProps {
  /** The fields, normally `MetaBlock`s. Stacked on a gap this component owns. */
  rail: ReactNode
  /**
   * The band above the document, normally a `StickyBar`. OUTSIDE the measure, so its
   * ground and its shadow reach both edges of the column rather than stopping mid-page.
   */
  bar?: ReactNode
  /** The document, held to a readable measure. */
  children: ReactNode
  /** The bleed that takes the rail to the pane's edges: `-mx-6 -mb-6` in a 24px inset. */
  className?: string
}

export function RailPage({ rail, bar, children, className = '' }: RailPageProps) {
  return (
    <div className={`flex min-h-[100cqh] ${className}`.trim()}>
      <aside className="w-64 flex-shrink-0 border-r border-line-subtle">
        <div className="sticky top-0 max-h-[100cqh] overflow-y-auto px-6 pt-2 pb-6 flex flex-col gap-4">
          {rail}
        </div>
      </aside>
      <div className="flex-1 min-w-0 px-6 pb-6 flex flex-col">
        {bar}
        <div className={`${MEASURE} pt-3 flex flex-col gap-5 min-w-0`}>{children}</div>
      </div>
    </div>
  )
}
