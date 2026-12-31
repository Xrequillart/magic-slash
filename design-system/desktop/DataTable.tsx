import type { KeyboardEvent } from 'react'
import { Button } from './Button'
import { ArrowDown, ArrowUp, Check, X } from './icons'
import { SkeletonRows } from './skeletonRows'
import { Status, type StatusTone } from './Status'
import type { IconComponent } from './types'

/**
 * A TABLE OF PLAIN FACTS: columns the caller names, cells the caller words. For the lists
 * that have no component of their own, where a row is a record and its columns are its
 * fields (the back-office's accounts, organizations and devices). `PlanTable`,
 * `TaskTable` and `RepositoryList` keep theirs: their rows mean something this one
 * cannot know.
 *
 * SORTING IS SHOWN HERE AND DONE BY THE CALLER, which holds the values: a cell carries a
 * worded date, and "3 days ago" sorts as nothing.
 *
 * CELLS ARE DATA, never nodes: a line of text, a quieter one under it, pills, a tick, or
 * one button.
 */
export interface DataTableColumn {
  id: string
  /** The header's word, translated. Empty for a column of buttons. */
  label: string
  /** The column's grid track: `minmax(0,2fr)`, `120px`. */
  width: string
  align?: 'left' | 'right'
  /** Its header is a button that asks for this order. */
  sortable?: boolean
}

export interface DataTableCell {
  /** The value. Absent, with nothing else in the cell, draws a dash. */
  text?: string
  /** A quieter line under it. */
  hint?: string
  /** An identifier, a branch, a version: read character by character. */
  mono?: boolean
  /** The row's name: larger, in ink. One cell per row. */
  strong?: boolean
  badges?: { label: string; tone?: StatusTone }[]
  /** A yes or a no, and the sentence it stands for. */
  mark?: { ok: boolean; label: string }
  action?: {
    label: string
    onClick: () => void
    icon?: IconComponent
    tone?: 'neutral' | 'danger'
    busy?: boolean
    disabled?: boolean
  }
}

export interface DataTableRow {
  id: string
  /** One per column, by its id. */
  cells: Record<string, DataTableCell>
}

export interface DataTableProps {
  columns: DataTableColumn[]
  rows: DataTableRow[]
  /** The order in force, drawn as an arrow on its header. */
  sort?: { column: string; direction: 'asc' | 'desc' }
  onSort?: (column: string) => void
  /** Opens one row. The whole row is the target; absent, rows are only read. */
  onSelect?: (id: string) => void
  /** Said in place of the rows when there are none. */
  empty: string
  loading?: boolean
  className?: string
}

const ROW = 'grid items-center gap-4 px-4'

export function DataTable({ columns, rows, sort, onSort, onSelect, empty, loading = false, className = '' }: DataTableProps) {
  const template = { gridTemplateColumns: columns.map((column) => column.width).join(' ') }

  return (
    <div role="table" className={`flex flex-col overflow-hidden rounded-xl bg-surface-subtle ${className}`.trim()}>
      <div role="row" className={`${ROW} border-b border-line-subtle py-2.5`} style={template}>
        {columns.map((column) => {
          const direction = sort?.column === column.id ? sort.direction : undefined
          const Arrow = direction === 'asc' ? ArrowUp : ArrowDown
          return (
            <span
              key={column.id}
              role="columnheader"
              aria-sort={direction && (direction === 'asc' ? 'ascending' : 'descending')}
              className={`flex min-w-0 text-xs font-semibold uppercase tracking-wider text-text-secondary ${column.align === 'right' ? 'justify-end' : ''}`}
            >
              {column.sortable && onSort ? (
                <button
                  type="button"
                  onClick={() => onSort(column.id)}
                  className={`group/sort flex min-w-0 items-center gap-1 rounded uppercase transition-colors hover:text-ink focus:outline-none focus-visible:ring-1 focus-visible:ring-accent ${direction ? 'text-ink' : ''}`}
                >
                  <span className="truncate">{column.label}</span>
                  {/* Kept in place when idle, so asking for an order moves no header. */}
                  <Arrow aria-hidden className={`h-3 w-3 flex-shrink-0 ${direction ? '' : 'opacity-0 group-hover/sort:opacity-40'}`} />
                </button>
              ) : (
                <span className="truncate">{column.label}</span>
              )}
            </span>
          )
        })}
      </div>

      {loading ? (
        <SkeletonRows grid={ROW} template={template.gridTemplateColumns} count={5} cells={columns.map((_, index) => (index === 0 ? 'w-3/4' : 'w-14'))} />
      ) : rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-text-secondary/60">{empty}</p>
      ) : (
        rows.map((row) => <Line key={row.id} row={row} columns={columns} template={template} onSelect={onSelect} />)
      )}
    </div>
  )
}

function Line({ row, columns, template, onSelect }: {
  row: DataTableRow
  columns: DataTableColumn[]
  template: { gridTemplateColumns: string }
  onSelect?: (id: string) => void
}) {
  /** The two keys a `<button>` would have answered. A button inside the row keeps its own. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    onSelect?.(row.id)
  }

  return (
    <div
      role="row"
      style={template}
      {...(onSelect ? { tabIndex: 0, onClick: () => onSelect(row.id), onKeyDown } : {})}
      className={`${ROW} border-t border-line-subtle py-3 first:border-t-0 ${
        onSelect
          ? 'cursor-pointer transition-colors hover:bg-surface-strong focus:outline-none focus-visible:bg-surface-strong focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent'
          : ''
      }`}
    >
      {columns.map((column) => (
        <span
          key={column.id}
          role="cell"
          className={`flex min-w-0 items-center gap-2 ${column.align === 'right' ? 'justify-end text-right' : ''}`}
        >
          <Cell cell={row.cells[column.id] ?? {}} />
        </span>
      ))}
    </div>
  )
}

function Cell({ cell }: { cell: DataTableCell }) {
  const { text, hint, mono, strong, badges = [], mark, action } = cell
  const blank = !text && !hint && badges.length === 0 && !mark && !action
  const face = `${mono ? 'font-mono text-xs' : strong ? 'text-base' : 'text-sm'} ${strong ? 'text-ink' : 'text-text-secondary'}`

  return (
    <>
      {(text || hint || blank) && (
        <span className="flex min-w-0 flex-col">
          <span className={`truncate font-medium ${face}`} title={text}>{text || '–'}</span>
          {hint && <span className="truncate text-xs text-text-secondary/60" title={hint}>{hint}</span>}
        </span>
      )}
      {badges.map((badge) => (
        <Status key={badge.label} label={badge.label} tone={badge.tone ?? 'neutral'} size="xs" />
      ))}
      {mark && (
        <span role="img" aria-label={mark.label} title={mark.label} className="flex">
          {mark.ok ? <Check className="h-4 w-4 text-green" /> : <X className="h-4 w-4 text-red" />}
        </span>
      )}
      {action && (
        // The row opens on a click anywhere: one on its button is the button's alone.
        <span className="flex" onClick={(event) => event.stopPropagation()}>
          <Button size="sm" pill tone={action.tone ?? 'neutral'} icon={action.icon} busy={action.busy} disabled={action.disabled} onClick={action.onClick}>
            {action.label}
          </Button>
        </span>
      )}
    </>
  )
}
