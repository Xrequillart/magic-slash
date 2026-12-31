import type { KeyboardEvent, MouseEvent, RefObject } from 'react'
import { Avatar } from './Avatar'
import { Button } from './Button'
import { ButtonIcon } from './ButtonIcon'
import { EmptyState, type EmptyStateProps } from './EmptyState'
import { FilterBar, type FilterBarProps } from './FilterBar'
import { Icon } from './Icon'
import { Label } from './Label'
import { NoticeCard } from './NoticeCard'
import { SectionHeader, type SectionHeaderProps } from './SectionHeader'
import { SkeletonRows } from './skeletonRows'
import { Status, type StatusTone } from './Status'
import { TabStrip } from './TabStrip'
import type { TaskBoardCard, TaskBoardColumn, TaskBoardNotice } from './TaskBoard'
import { TrackerBadge } from './TrackerBadge'

/**
 * THE TASKS PAGE AS A TABLE (board "Tâches · C"): the heading, the bar of controls, a row of
 * tabs that picks which statuses are listed, and one line per ticket with one column per
 * fact. The same arrangement and the same sizes as `PlanTable` and `RepositoryList`, so the
 * window's three lists read the same way.
 *
 * IT TAKES THE BOARD'S DATA, `TaskBoardColumn[]`, unchanged. The columns are still how the
 * app deals tickets by status; here they are what a TAB gathers (Open is blocked, to do and
 * in progress together) instead of four stacks side by side. So the app builds its tickets
 * once, and nothing about Jira or GitHub is decided here.
 *
 * WHY A TABLE: on four columns a title had two lines in a 200px stack, the epic was a chip
 * among labels and the priority a glyph beside the id. In a row the title has the width, and
 * the epic, the priority and the status each keep one x down the list, which is what a
 * reader scanning "what is blocked on Settings" runs an eye down.
 */

export interface TaskTableTab {
  /** Stable, and what `onTab` reports. */
  id: string
  /** "Open", "Blocked". Translated. */
  label: string
  /** The board columns it lists, in order: `['blocked', 'backlog', 'progress']`. */
  columns: string[]
}

export interface TaskTableProps {
  /** As on `TaskBoard`. `spacing` is the table's own. */
  heading?: Omit<SectionHeaderProps, 'spacing'>
  /** As on `TaskBoard`: the bar pins at `top` inside `paneRef`. */
  filters?: Omit<FilterBarProps, 'top' | 'paneRef'>
  notices?: TaskBoardNotice[]
  /** One sentence in place of the tabs and the table, the controls kept. */
  empty?: EmptyStateProps
  /** The board's columns, as `buildTaskColumns` makes them. */
  columns: TaskBoardColumn[]
  tabs: TaskTableTab[]
  /** The tab on screen. */
  tab: string
  onTab: (id: string) => void
  /** The tab row's accessible name. */
  tabsLabel: string
  /** The header's words, translated. */
  headers: { ticket: string; title: string; epic: string; priority: string; status: string }
  /** The sentence for a tab with nothing in it. */
  emptyTab: string
  /**
   * The tickets are still being read: the tabs without their counts, the header, then
   * placeholder lines. `empty` and `notices` wait for the read.
   */
  loading?: boolean
  top?: number
  paneRef?: RefObject<HTMLElement | null>
  className?: string
}

/**
 * One grid for the header and every line. Only the title takes what is left; the last two
 * columns are the assignee's initial (28px) and the one action (120px, for its word).
 */
const GRID = 'grid grid-cols-[112px_minmax(0,1fr)_168px_56px_128px_28px_120px] items-center gap-4 px-4'

/** The tone a column lends a ticket that brings no status of its own (a GitHub issue). */
function columnTone(column: TaskBoardColumn): StatusTone {
  if (column.tone === 'alert') return 'red'
  if (column.id === 'progress') return 'accent'
  if (column.id === 'done') return 'green'
  return 'neutral'
}

export function TaskTable({
  heading,
  filters,
  notices = [],
  empty,
  columns,
  tabs,
  tab,
  onTab,
  tabsLabel,
  headers,
  emptyTab,
  loading = false,
  top = 0,
  paneRef,
  className = '',
}: TaskTableProps) {
  const byId = new Map(columns.map((column) => [column.id, column]))
  const cardsOf = (ids: string[]) =>
    ids.flatMap((id) => {
      const column = byId.get(id)
      return column ? column.cards.map((card) => ({ card, column })) : []
    })
  const current = tabs.find((entry) => entry.id === tab) ?? tabs[0]
  const rows = current ? cardsOf(current.columns) : []

  return (
    <div className={`flex flex-col gap-3 ${className}`.trim()}>
      {heading && <SectionHeader {...heading} spacing="none" />}
      {filters && <FilterBar {...filters} top={top} {...(paneRef ? { paneRef } : {})} />}

      {!loading && notices.length > 0 && (
        <div className="flex flex-col gap-2">
          {notices.map(({ id, ...notice }) => <NoticeCard key={id} {...notice} />)}
        </div>
      )}

      {empty && !loading ? (
        <EmptyState {...empty} />
      ) : (
        <>
          <TabStrip
            ariaLabel={tabsLabel}
            activeKey={current?.id}
            onSelect={onTab}
            items={tabs.map((entry) => ({ key: entry.id, label: entry.label, ...(loading ? {} : { count: cardsOf(entry.columns).length }) }))}
            className="self-start"
          />

          <div role="table" className="flex flex-col overflow-hidden rounded-xl bg-surface-subtle">
            <div role="row" className={`${GRID} py-2.5 border-b border-line-subtle`}>
              {[headers.ticket, headers.title, headers.epic, headers.priority, headers.status].map((label) => (
                <span
                  key={label}
                  role="columnheader"
                  className="truncate text-xs font-semibold uppercase tracking-wider text-text-secondary"
                >
                  {label}
                </span>
              ))}
              <span aria-hidden />
              <span aria-hidden />
            </div>

            {loading
              ? <SkeletonRows grid={GRID} cells={['w-20', 'w-3/4', 'w-28', 'w-6', 'w-20', 'w-7', 'w-24']} />
              : rows.map(({ card, column }) => <TaskLine key={card.id} card={card} column={column} />)}

            {!loading && rows.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-text-secondary/60">{emptyTab}</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function TaskLine({ card, column }: { card: TaskBoardCard; column: TaskBoardColumn }) {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    card.onOpen()
  }
  // A control inside the row must not also open the ticket.
  const stop = (event: MouseEvent) => event.stopPropagation()
  const status = card.status ?? { label: column.title, tone: columnTone(column) }

  return (
    <div
      role="row"
      tabIndex={0}
      onClick={card.onOpen}
      onKeyDown={onKeyDown}
      className={
        `${GRID} py-3.5 border-t border-line-subtle first:border-t-0 cursor-pointer transition-colors ` +
        `${card.agent ? 'bg-green/5 hover:bg-green/10' : 'hover:bg-surface-strong'} ` +
        'focus:outline-none focus-visible:bg-surface-strong focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent'
      }
    >
      <span role="cell" className="flex min-w-0">
        <TrackerBadge tracker={card.tracker} ticketId={card.ticketId} size="md" />
      </span>

      <span role="cell" className="truncate text-base font-medium text-ink" title={card.title}>
        {card.title}
      </span>

      <span role="cell" className="flex min-w-0">
        {card.epic && (
          <Label size="md" color={card.epic.color} title={card.epic.title ?? card.epic.label} truncate>
            {card.epic.label}
          </Label>
        )}
      </span>

      <span role="cell" className="flex min-w-0">
        {card.mark && (
          <Status label={card.mark.label} tone={card.mark.tone ?? 'neutral'} icon={card.mark.icon} markOnly size="md" />
        )}
      </span>

      <span role="cell" className="flex min-w-0">
        <Status label={status.label} tone={status.tone ?? 'neutral'} strength={card.status?.strength} size="md" />
      </span>

      <span role="cell" className="flex" title={card.assignee?.title ?? card.assignee?.name}>
        {card.assignee && (
          <Avatar src={null} alt={card.assignee.name} name={card.assignee.name} fallback="initials" size="sm" nativeTitle={false} />
        )}
      </span>

      <span role="cell" className="flex" onClick={stop}>
        {card.agent ? (
          <span
            title={card.agent.label}
            aria-label={card.agent.label}
            role="img"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-green/20 text-green"
          >
            <Icon glyph={card.agent.icon} size="md" tone="inherit" />
          </span>
        ) : card.action?.label ? (
          // The icon and the word, at the height of the repository card's buttons.
          <Button
            icon={card.action.icon}
            title={card.action.title}
            onClick={card.action.onClick}
            tone={card.action.tone === 'danger' ? 'danger' : 'neutral'}
            disabled={card.action.disabled}
            size="lg"
          >
            {card.action.label}
          </Button>
        ) : card.action ? (
          <ButtonIcon
            icon={card.action.icon}
            title={card.action.title}
            onClick={card.action.onClick}
            tone={card.action.tone ?? 'ghost'}
            disabled={card.action.disabled}
            // The size of the repository card's buttons in the session column.
            size="lg"
          />
        ) : null}
      </span>
    </div>
  )
}
