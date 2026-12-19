import type { KeyboardEvent } from 'react'
import { FolderGit2, MessageSquare, Ticket, UserLock } from './icons'
import { Label } from './Label'
import { Status, type StatusTone } from './Status'
import { SkeletonRows } from './skeletonRows'
import { Text } from './Text'

/**
 * The Plans list, as a table: one line per plan, one column per fact, and a header that
 * names the columns once instead of every row naming its own.
 *
 * WHY A TABLE AND NOT A STACK OF ROWS. The stack (`PlanItem`) drew every fact as a chip on
 * a third line, so the repository of the fifth plan sat wherever the fourth plan's author
 * name happened to end. Here each fact keeps one x down the whole list: a reader looking
 * for "everything on webapp" or "what is still being planned" runs an eye down a column
 * instead of reading every row.
 *
 * NO "NEW PLAN" BUTTON, and none is meant to arrive: a plan is started by talking to
 * Claude Code in a session (`/magic:plan`), never from a form. The list is what those
 * sessions left behind.
 *
 * IT KNOWS NOTHING, the rule `PlanItem` was written to: every string arrives translated,
 * every count arrives worded for its tooltip, every colour arrives as a value. The app's
 * `PlanRow` wiring is what turns a plan session into one of these.
 */

export interface PlanTableRow {
  /** What `onSelect` is called with. The plan session's id. */
  id: string
  /** The plan's own number, drawn as `#7`. Absent draws nothing rather than `#0`. */
  number?: number
  /** The plan's name. What truncates when the column runs out of room. */
  title: string
  /**
   * One line of the idea the plan came from, as the title's TOOLTIP. A column of prose
   * would turn the table back into a stack of cards; on hover it still tells two plans on
   * the same repository apart.
   */
  idea?: string
  /** The status, translated, and the colour it is drawn in. Inert, as on `PlanItem`. */
  status: { label: string; tone: StatusTone }
  /** When it was started, already worded: "3d ago". */
  when?: string
  /** The repository's name and its colour, resolved by the caller (absent: neutral plate). */
  repository: { label: string; color?: string }
  /** Who wrote it. The avatar's alt is empty: the name is the very next word. */
  author: { name: string; avatarUrl?: string | null }
  /**
   * How many tickets it produced: the NUMBER the column shows, and the same count worded
   * ("7 tickets") for the tooltip and a screen reader. Zero draws a dash, not a `0`.
   */
  tickets: { count: number; label: string }
  /**
   * How much has been said about it, the same pair. ABSENT on a plan nobody has written
   * on, which draws nothing at all: most plans have never been discussed, and a column of
   * zeros in the comment orange would be a column of nothing that still caught the eye.
   */
  comments?: { count: number; label: string }
  /** That the plan is its author's alone, already worded: "Personal". A lock after the title. */
  personal?: string
}

export interface PlanTableProps {
  /** The header's words, translated. One per column, in the order they are drawn. */
  columns: { plan: string; repository: string; author: string; activity: string; status: string; when: string }
  rows: PlanTableRow[]
  /** Opens one plan. The whole row is the target. */
  onSelect: (id: string) => void
  /**
   * A sentence about the list itself, as its last line: "Showing the 50 most recent
   * plans." Inside the table, because it is about these rows and not about the page.
   */
  note?: string
  /** The read is still out: the header, then placeholder lines in place of `rows`. */
  loading?: boolean
  className?: string
}

/**
 * The one grid every line of the table is laid on, header included, so the columns line
 * up by construction rather than by matching widths in two places.
 *
 * Only the plan takes what is left. Every other column is a fixed fact of a bounded width:
 * a repository name, a person, two small counts, a status, a date.
 */
const GRID = 'grid grid-cols-[minmax(0,1fr)_184px_164px_96px_148px_112px] items-center gap-4 px-4'

export function PlanTable({ columns, rows, onSelect, note, loading = false, className = '' }: PlanTableProps) {
  return (
    <div role="table" className={`flex flex-col overflow-hidden rounded-xl bg-surface-subtle ${className}`.trim()}>
      <div role="row" className={`${GRID} py-2.5 border-b border-line-subtle`}>
        {[columns.plan, columns.repository, columns.author, columns.activity, columns.status, columns.when].map((label) => (
          <span
            key={label}
            role="columnheader"
            className="truncate text-xs font-semibold uppercase tracking-wider text-text-secondary"
          >
            {label}
          </span>
        ))}
      </div>

      {loading
        ? <SkeletonRows grid={GRID} cells={['w-3/4', 'w-28', 'w-24', 'w-12', 'w-20', 'w-16']} />
        : rows.map((row) => <PlanTableLine key={row.id} row={row} onSelect={onSelect} />)}

      {note && (
        <p className="border-t border-line-subtle px-4 py-3 text-xs text-text-secondary/60">{note}</p>
      )}
    </div>
  )
}

function PlanTableLine({ row, onSelect }: { row: PlanTableRow; onSelect: (id: string) => void }) {
  /** The two keys a `<button>` would have answered: `Item`'s handling, for the same reason. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect(row.id)
  }

  return (
    <div
      role="row"
      tabIndex={0}
      onClick={() => onSelect(row.id)}
      onKeyDown={onKeyDown}
      className={
        `${GRID} py-3.5 border-t border-line-subtle first:border-t-0 cursor-pointer transition-colors ` +
        'hover:bg-surface-strong focus:outline-none focus-visible:bg-surface-strong ' +
        'focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent'
      }
    >
      <span role="cell" className="flex min-w-0 items-center gap-2" title={row.idea}>
        {typeof row.number === 'number' && (
          <Label tone="magic-slash" size="md" className="tabular-nums">{`#${row.number}`}</Label>
        )}
        <span className="truncate text-base font-medium text-ink">{row.title}</span>
        {row.personal && (
          <span title={row.personal} aria-label={row.personal} className="flex-shrink-0 text-icon">
            <UserLock className="h-4 w-4" />
          </span>
        )}
      </span>

      <span role="cell" className="flex min-w-0">
        <Label icon={FolderGit2} color={row.repository.color} title={row.repository.label} size="md" truncate>
          {row.repository.label}
        </Label>
      </span>

      <span role="cell" className="flex min-w-0">
        <Label avatar={{ src: row.author.avatarUrl ?? null, alt: '' }} size="md" truncate>
          {row.author.name}
        </Label>
      </span>

      {/* The counts as NUMBERS beside their glyph, the worded count on hover: in a column
          the header already says what is being counted, and "7 tickets" down every line
          would repeat it. */}
      <span role="cell" className="flex items-center gap-3 text-sm font-medium tabular-nums text-text-secondary">
        <span title={row.tickets.label} aria-label={row.tickets.label} className="flex items-center gap-1">
          <Ticket className="h-4 w-4 text-icon" />
          {row.tickets.count > 0 ? row.tickets.count : '–'}
        </span>
        {row.comments && (
          <span
            title={row.comments.label}
            aria-label={row.comments.label}
            className="flex items-center gap-1 text-orange"
          >
            <MessageSquare className="h-4 w-4" />
            {row.comments.count}
          </span>
        )}
      </span>

      <span role="cell" className="flex min-w-0">
        <Status label={row.status.label} tone={row.status.tone} size="md" />
      </span>

      <span role="cell" className="min-w-0">
        {row.when && (
          <Text size="sm" tone="secondary" className="block truncate opacity-60">
            {row.when}
          </Text>
        )}
      </span>
    </div>
  )
}
