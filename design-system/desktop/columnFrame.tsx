import { useEffect, useRef, useState, type ReactNode } from 'react'
import { COLUMN_GROUND } from './plate'
import { TEXT_FACE } from './Text'

/**
 * WHAT THE STAGE-DRIVEN COLUMNS SHARE: the box that folds, the stack of bands, and the room
 * the pinned toolbar needs. `SidebarAgentCoderInfo` and `SidebarAgentReviewerInfo` each decide
 * what goes in; neither says how a column folds or scrolls.
 *
 * Internal to this folder: not a component of the index.
 */

/**
 * A card laid as a BAND in the stage-driven column, like the identity header and the step
 * above it: full width, square, on the column's own ground (the chat's), closed by a hairline.
 * `!` because the cards' own radius and ground are their classes too, and two classes for one
 * property are settled by Tailwind's emit order, not by which came last.
 */
export const BAND = '!rounded-none !bg-transparent border-b border-line-subtle'

/**
 * THE SCROLL THE TOOLBAR NEEDS to be pinned to the very top. A column that overflows by less
 * than the subject's height runs out of scroll with the toolbar a few pixels short of the top,
 * and a strip of the subject left above it. This is the height to add under the cards so that
 * it gets there; 0 for a column that fits, which must not start to scroll over nothing.
 */
function useToolbarReach() {
  const contentRef = useRef<HTMLDivElement>(null)
  const [reach, setReach] = useState(0)
  useEffect(() => {
    const content = contentRef.current
    const scroller = content?.closest<HTMLElement>('[data-column-scroller]')
    if (!content || !scroller) return
    const measure = () => {
      const subject = content.querySelector('[data-column-toolbar]')?.previousElementSibling
      const overflow = content.offsetHeight - scroller.clientHeight
      // Two more pixels than the sum: the subject's `mb-px`, and one because `overflow` is rounded.
      const missing = subject instanceof HTMLElement ? subject.offsetHeight + 2 - overflow : 0
      setReach(overflow > 0 && missing > 0 ? missing : 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])
  return { contentRef, reach }
}

/** The bands, one under the other: no padding around them, no gap between (see `BAND`). */
export function ColumnBands({ children }: { children: ReactNode }) {
  const { contentRef, reach } = useToolbarReach()
  return (
    <div style={{ paddingBottom: reach }}>
      <div ref={contentRef} className="flex flex-col">
        {children}
      </div>
    </div>
  )
}

/**
 * The column's two nested boxes and its scroll. See `SidebarAgentCoderInfo`'s note on why
 * there are two: the outer one folds, the inner one keeps the full width while it does.
 */
export function ColumnFrame({
  width,
  collapsed = false,
  animate = false,
  className = '',
  children,
}: {
  width: number
  collapsed?: boolean
  animate?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={`${COLUMN_GROUND} flex flex-col h-full relative overflow-hidden ${
        animate ? 'transition-[width] duration-300 ease-in-out' : ''
      } ${className}`.trim()}
      style={{ width: collapsed ? 0 : width }}
    >
      {/* THE INNER EDGE, as a 1px line laid OVER the column rather than a border on it: a
          border would eat into the box whose child is pinned at the full width below, and
          cut 1px off its right side. Absolute and inside `overflow-hidden`, it folds away
          with the width instead of jumping in or out at either end of the transition.
          `z-30`: over the header's toolbar, which is pinned at `z-20`. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-30 w-px bg-line-subtle" />
      {/* Pinned at the full width so nothing inside reflows while the box above it
          collapses. */}
      <div className={`flex flex-col h-full ${TEXT_FACE}`} style={{ width }}>
        <div data-column-scroller="" className="flex-1 min-h-0 overflow-y-auto overscroll-none">
          {children}
        </div>
      </div>
    </div>
  )
}
