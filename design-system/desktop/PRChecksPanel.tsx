import { CheckList, type CheckListEntry } from './CheckList'
import { Icon } from './Icon'
import { CircleCheck } from './icons'
import { Text } from './Text'

/**
 * Every check of a pull request's run, in a panel of its own: a header that says how far
 * the run is — `Checks … 3 of 5 done` — over the list, one row per check with its
 * duration at the right.
 *
 * BOARD 7, AS DRAWN. A plate one step up from the card it sits in (`bg-ink/5` on a card
 * that is already `bg-ink/5`), the same ground as `PRStatTiles` above it, so the tiles
 * and the panel read as parts of one card rather than as boxes stacked on it.
 *
 * THE LIST IS `CheckList` AT `md`, which is the board's row: a 14px mark and a 12px name,
 * the duration 11px mono. Everything a row says is the caller's — the state word, the
 * duration, the "queued 4:10" phrase — because each of those needs a catalogue.
 *
 * NO LIST, STILL A PANEL. A run with no check, or a legacy row with only counts, draws
 * the header alone: "no checks" in the progress slot is an answer, and a missing panel
 * would leave the reader wondering whether CI was read at all.
 */
export interface PRChecksPanelProps {
  /** The header word — "Checks". Already translated. */
  title: string
  /** The right of the header — "3 of 5 done", "no checks". Already translated. */
  progressLabel: string
  /** The rows, worst first as the caller ordered them. Empty draws the header alone. */
  checks: CheckListEntry[]
  /** What a capped list left out — "+14 not listed". Already translated. */
  more?: string
  /** Margins and placement. Not the ground, the padding or the type. */
  className?: string
}

export function PRChecksPanel({ title, progressLabel, checks, more, className = '' }: PRChecksPanelProps) {
  return (
    <div className={`rounded-lg bg-ink/5 p-3 flex flex-col gap-2.5 ${className}`.trim()}>
      <div className="flex items-center justify-between gap-2 text-text-secondary/70">
        <span className="flex items-center gap-1.5 min-w-0">
          <Icon glyph={CircleCheck} size="sm" tone="inherit" className="flex-shrink-0" />
          <Text tone="inherit" className="truncate">{title}</Text>
        </span>
        <Text tone="inherit" className="flex-shrink-0 tabular-nums">{progressLabel}</Text>
      </div>
      {checks.length > 0 && <CheckList size="md" checks={checks} more={more} />}
    </div>
  )
}
