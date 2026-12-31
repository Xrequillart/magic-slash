import { useState } from 'react'
import { DataTable, type DataTableCell, type DataTableColumn } from '@ds/desktop'
import { sortRows, toggleSort, type SortDirection, type SortState, type SortValue } from '../../../admin/table'

/** One column: how it is drawn, and what it is ordered by. */
export interface FactColumn<T> extends Omit<DataTableColumn, 'sortable'> {
  cell: (row: T) => DataTableCell
  /** Absent for a column of buttons, which orders nothing. */
  sortValue?: (row: T) => SortValue
  /** What its first click asks for. Names read A to Z; counts and dates, largest first. */
  first?: SortDirection
}

interface SortedTableProps<T> {
  columns: FactColumn<T>[]
  /** Undefined while they are being read. */
  rows: T[] | undefined
  rowId: (row: T) => string
  initialSort: SortState<string>
  empty: string
  onSelect?: (id: string) => void
}

/** The design system's table, ordered here: the page holds the values, the table only words. */
export function SortedTable<T>({ columns, rows, rowId, initialSort, empty, onSelect }: SortedTableProps<T>) {
  const [sort, setSort] = useState<SortState<string>>(initialSort)
  const byId = new Map(columns.map((column) => [column.id, column]))
  const ordered = sortRows(rows ?? [], sort, (row, key) => byId.get(key)?.sortValue?.(row))

  return (
    <DataTable
      columns={columns.map(({ id, label, width, align, sortValue }) => ({
        id, label, width, ...(align ? { align } : {}), sortable: Boolean(sortValue),
      }))}
      rows={ordered.map((row) => ({
        id: rowId(row),
        cells: Object.fromEntries(columns.map((column) => [column.id, column.cell(row)])),
      }))}
      sort={{ column: sort.key, direction: sort.direction }}
      onSort={(id) => setSort((current) => toggleSort(current, id, byId.get(id)?.first))}
      loading={rows === undefined}
      empty={empty}
      {...(onSelect ? { onSelect } : {})}
    />
  )
}
