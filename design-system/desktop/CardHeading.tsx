import { DiffStat } from './DiffStat'
import { ChevronDown } from './icons'
import { Icon } from './Icon'
import { Loader } from './Loader'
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
export type CardHeadingTone = 'neutral' | 'orange' | 'green' | 'purple'

const MARK: Record<CardHeadingTone, string> = { neutral: 'text-icon', orange: 'text-orange', green: 'text-green', purple: 'text-purple' }
const VALUE: Record<CardHeadingTone, string> = { neutral: 'text-text-secondary', orange: 'text-orange', green: 'text-green', purple: 'text-purple' }

export interface CardCollapse {
  open: boolean
  /** What a press does, translated: "Fold", "Unfold". */
  label: string
  onToggle: () => void
}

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
  /** The card folds under its heading: a chevron at the far end, and the whole line is the target. */
  collapse?: CardCollapse
  /**
   * What the card folds is being read: a loader stands where the chevron will come, and the
   * heading is not pressable meanwhile. The string names it for a screen reader. Translated.
   */
  loading?: string
}

export function CardHeading({ icon, title, note, value, tone = 'neutral', diff, collapse, loading }: CardHeadingProps) {
  return (
    <div className="group relative flex items-center gap-3 min-w-0">
      <span className="w-6 flex-shrink-0 flex justify-center">
        {/* `lg`, a size above the rows' marks: the heading's icon names the whole card. */}
        <Icon glyph={icon} size="lg" tone="inherit" className={MARK[tone]} />
      </span>
      <h3 className="m-0 min-w-0 flex-1 flex items-baseline gap-2">
        <Text size="md" weight="bold" className="truncate leading-snug" title={title}>{title}</Text>
        {note && <Text size="sm" tone="secondary" className="truncate">{note}</Text>}
      </h3>
      {value && <Text size="sm" tone="inherit" className={`flex-shrink-0 tabular-nums ${VALUE[tone]}`}>{value}</Text>}
      {diff && <DiffStat additions={diff.additions} deletions={diff.deletions} mono />}
      {loading !== undefined && (
        <Loader variant="spin" size="md" tone="muted" label={loading} className="flex-shrink-0" />
      )}
      {collapse && loading === undefined && (
        // `after:inset-0` stretches the button over the whole heading, so the title stays a
        // heading instead of being swallowed by a button.
        <button
          type="button"
          onClick={collapse.onToggle}
          aria-expanded={collapse.open}
          aria-label={collapse.label}
          title={collapse.label}
          className="flex-shrink-0 p-0 rounded-md border-none bg-transparent cursor-pointer text-icon group-hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 after:absolute after:inset-0 after:content-['']"
        >
          <Icon
            glyph={ChevronDown}
            size="md"
            tone="inherit"
            className={`block transition-transform duration-300 motion-reduce:transition-none ${collapse.open ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </div>
  )
}
