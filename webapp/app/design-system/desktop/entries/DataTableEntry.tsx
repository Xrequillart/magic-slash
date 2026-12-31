'use client'

import { DataTable, type DataTableColumn, type DataTableRow } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const noop = () => undefined

const COLUMNS: DataTableColumn[] = [
  { id: 'name', label: 'Account', width: 'minmax(0,2fr)', sortable: true },
  { id: 'role', label: 'Role', width: '96px', sortable: true },
  { id: 'version', label: 'Version', width: '96px' },
  { id: 'bound', label: 'Folder', width: '72px' },
  { id: 'actions', label: '', width: '110px', align: 'right' },
]

const ROWS: DataTableRow[] = [
  { id: 'a', cells: { name: { text: 'lea@acme.io', hint: 'Léa', strong: true }, role: { badges: [{ label: 'Admin', tone: 'accent' }] }, version: { text: '0.155.2', mono: true }, bound: { mark: { ok: true, label: 'Bound' } }, actions: { action: { label: 'Demote', onClick: noop } } } },
  { id: 'b', cells: { name: { text: 'sam@acme.io', strong: true }, role: { badges: [{ label: 'Member' }] }, bound: { mark: { ok: false, label: 'Not bound' } }, actions: { action: { label: 'Promote', onClick: noop } } } },
]

const PROPS: PropRow[] = [
  { name: 'columns', type: 'DataTableColumn[]', required: true, description: 'Id, translated header, grid track, side, and whether it can be sorted.' },
  { name: 'rows', type: 'DataTableRow[]', required: true, description: 'One cell per column: text, a hint under it, pills, a tick, or one button.' },
  { name: 'empty', type: 'string', required: true, description: 'Said in place of the rows.' },
  { name: 'sort', type: '{ column, direction }', description: 'The order in force, drawn on its header.' },
  { name: 'onSort', type: '(column) => void', description: 'Asks for an order. The caller sorts.' },
  { name: 'onSelect', type: '(id) => void', description: 'Opens one row. The whole row is the target.' },
  { name: 'loading', type: 'boolean', description: 'The header, then placeholder lines.' },
]

export function DataTableEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="DataTable" uses={usesOf('datatable')} onOpen={onOpen}>
        A table of plain facts, for the lists that have no component of their own: columns the caller names, cells the caller words. It shows the order in force and asks for another; the caller, who holds the values, does the sorting.
      </EntryHeader>

      <EntrySection title="Sorted, with a button on a row">
        <Stage theme={theme}>
          <Specimen label="accounts of an organization">
            <div className="w-full">
              <DataTable columns={COLUMNS} rows={ROWS} sort={{ column: 'name', direction: 'asc' }} onSort={noop} onSelect={noop} empty="Nobody here." />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Nothing yet">
        <Stage theme={theme}>
          <Specimen label="no row">
            <div className="w-full">
              <DataTable columns={COLUMNS} rows={[]} empty="Nobody here." />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Being read">
        <Stage theme={theme}>
          <Specimen label="loading">
            <div className="w-full">
              <DataTable columns={COLUMNS} rows={[]} empty="Nobody here." loading />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { DataTable } from '@ds/desktop'

<DataTable columns={columns} rows={rows} sort={sort} onSort={toggle} onSelect={open} empty={t('backoffice.users.empty')} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
