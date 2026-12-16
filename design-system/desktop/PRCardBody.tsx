import type { ReactNode } from 'react'
import { usePullRequestCardSurface } from './PullRequestCard'
import { Text } from './Text'

/**
 * The pull request card's body band: the stat tiles, the facts line, the checks panel,
 * the preview and the reviewers, stacked with air between them.
 *
 * ONE BAND, NOT FIVE. `PullRequestCard` rules a hairline over every child it is given,
 * and the boards draw these panels in one block, separated by space rather than by
 * lines. This is that block, so the padding and the gap are the design system's and not
 * spelled again by each caller.
 *
 * `children` because it is a stack and nothing else: what goes in it is the card's
 * own DS pieces, in the order the board draws them.
 *
 * In a `raised` card (the boards' own section) the gap is the board's 12px and the
 * vertical padding goes: the card's own gap already puts air above and below. The
 * `px-3` stays in both, as the gutter the card's `-mx-3` expects.
 */
export interface PRCardBodyProps {
  children?: ReactNode
  /** Margins and placement. Not the padding or the gap. */
  className?: string
}

export function PRCardBody({ children, className = '' }: PRCardBodyProps) {
  const raised = usePullRequestCardSurface() === 'raised'
  return (
    <div className={`${raised ? 'px-3 flex flex-col gap-3' : 'px-3 py-2.5 flex flex-col gap-2.5'} ${className}`.trim()}>
      {children}
    </div>
  )
}

/**
 * One quiet line in its own band — "Last known data, checked 5 min ago". Muted and
 * truncated, the whole sentence in the tooltip: it qualifies what is below it, it does
 * not compete with it.
 */
export interface PRCardNoteProps {
  /** The sentence, already translated. */
  label: string
  /** Margins and placement. Not the padding or the tone. */
  className?: string
}

export function PRCardNote({ label, className = '' }: PRCardNoteProps) {
  const raised = usePullRequestCardSurface() === 'raised'
  return (
    <div className={`${raised ? 'px-3' : 'px-3 py-1.5'} ${className}`.trim()}>
      <Text size={raised ? 'xs' : '2xs'} tone="inherit" className="block truncate text-text-secondary/60" title={label}>
        {label}
      </Text>
    </div>
  )
}
