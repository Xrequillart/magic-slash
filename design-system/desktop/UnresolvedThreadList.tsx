import { Circle } from './icons'
import { ReviewThreadLine } from './ReviewThreadLine'
import { Text } from './Text'

/**
 * The pull request card's unresolved threads, as the watcher left them: one row per
 * thread, led by its file and line, and a quiet "+N more" when the list was capped.
 *
 * FROM THE SNAPSHOT ALONE, so there is no author and no age to draw — a place, the folder
 * after it, and the "open" state every row in this list shares by construction. That
 * state is drawn here rather than handed in: an unresolved thread is open, and its mark
 * (a blue ring) is the same one `ReviewThreadLine` wears in the full list below the fold.
 *
 * THE WORDS AND THE CLICK ARE THE CALLER'S: "Open", "+3 more unresolved" and the tooltip
 * need a catalogue, and what a click opens is the app's. Each row reports its own click.
 */
export interface UnresolvedThreadRow {
  /** The file and line, `watcher.ts:184`. Drawn in the mono face, at the author's weight. */
  place: string
  /** The folder it sits in, after the place. Absent for a file at the root. */
  location?: string
  /** The whole path and line, for the tooltip. */
  locationTitle?: string
  onOpen: () => void
}

export interface UnresolvedThreadListProps {
  rows: readonly UnresolvedThreadRow[]
  /** The state's word — "Open" — already translated. */
  stateLabel: string
  /** Tooltip and accessible name of every row. */
  openLabel: string
  /** What the cap left out — "+3 more unresolved" — already counted and translated. */
  more?: string
  /** Margins and placement. Not the padding or the gap. */
  className?: string
}

export function UnresolvedThreadList({ rows, stateLabel, openLabel, more, className = '' }: UnresolvedThreadListProps) {
  if (rows.length === 0) return null
  return (
    <ul className={`px-3 pb-2.5 space-y-1 ${className}`.trim()}>
      {rows.map((row, index) => (
        <ReviewThreadLine
          // Index too: two threads can sit on the same line of the same file.
          key={`${row.locationTitle ?? row.place}#${index}`}
          place={row.place}
          location={row.location}
          locationTitle={row.locationTitle}
          state={{ icon: Circle, label: stateLabel, tone: 'blue' }}
          openLabel={openLabel}
          onOpen={row.onOpen}
        />
      ))}
      {more && (
        <li className="px-2">
          <Text size="2xs" tone="inherit" className="text-text-secondary/60">
            {more}
          </Text>
        </li>
      )}
    </ul>
  )
}
