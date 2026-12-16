import { DiffStat } from './DiffStat'
import { Icon } from './Icon'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * The heading of a card in the coder's column: a mark, a 16px title, and at the far end
 * where things stand, as words or as a diff.
 *
 * It is the pull request card's own heading without its buttons, shared by the files, the
 * commits, the test list and the review comments, so the column reads as one family. The
 * mark sits in a 24px slot: the rows under it start their own marks on the same axis.
 */

/** Nothing to do is grey; orange waits on the reader; green is settled. */
export type CardHeadingTone = 'neutral' | 'orange' | 'green'

const MARK: Record<CardHeadingTone, string> = { neutral: 'text-icon', orange: 'text-orange', green: 'text-green' }
const VALUE: Record<CardHeadingTone, string> = { neutral: 'text-text-secondary', orange: 'text-orange', green: 'text-green' }

export interface CardHeadingProps {
  icon: IconComponent
  /** Already translated, and counted when the count is the title: "3 files changed". */
  title: string
  /** Stepped back, right after the title: "pushed to origin". */
  note?: string
  /** At the far end: "2 to handle", "1 of 4". Takes the tone. */
  value?: string
  tone?: CardHeadingTone
  /** At the far end, instead of words: the lines added and removed. */
  diff?: { additions: number; deletions: number }
}

export function CardHeading({ icon, title, note, value, tone = 'neutral', diff }: CardHeadingProps) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <span className="w-6 flex-shrink-0 flex justify-center">
        <Icon glyph={icon} size="md" tone="inherit" className={MARK[tone]} />
      </span>
      <h3 className="m-0 min-w-0 flex-1 flex items-baseline gap-2">
        <Text size="md" weight="bold" className="truncate leading-snug" title={title}>{title}</Text>
        {note && <Text size="sm" tone="secondary" className="truncate">{note}</Text>}
      </h3>
      {value && <Text size="sm" tone="inherit" className={`flex-shrink-0 tabular-nums ${VALUE[tone]}`}>{value}</Text>}
      {diff && <DiffStat additions={diff.additions} deletions={diff.deletions} mono size="sm" />}
    </div>
  )
}
