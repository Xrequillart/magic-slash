'use client'

import { PlanTable, type PlanTableRow } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

/** Two of the sixteen hues the app assigns a repository at runtime. */
const ROSE = '#F43F5E'
const CYAN = '#06B6D4'

const noop = () => undefined

const COLUMNS = { plan: 'Plan', repository: 'Repository', author: 'Author', activity: 'Activity', status: 'Status', when: 'Created' }

const ROWS: PlanTableRow[] = [
  {
    id: 'a', number: 14, title: 'Notifications grouped by session', idea: 'three banners at once, and no way to tell which session to open',
    status: { label: 'In progress', tone: 'purple' }, when: '2h ago', repository: { label: 'magic-slash', color: ROSE },
    author: { name: 'Camille', avatarUrl: null }, tickets: { count: 6, label: '6 tickets' }, comments: { count: 2, label: '2 comments' },
  },
  {
    id: 'b', number: 13, title: 'Pricing page in English', status: { label: 'Tickets filed', tone: 'green' }, when: '1d ago',
    repository: { label: 'acme-site', color: CYAN }, author: { name: 'Alex', avatarUrl: null }, tickets: { count: 4, label: '4 tickets' },
  },
  {
    id: 'c', number: 12, title: 'Review a pull request from the phone', status: { label: 'Being written', tone: 'yellow' }, when: '1d ago',
    repository: { label: 'magic-slash', color: ROSE }, author: { name: 'Camille', avatarUrl: null }, tickets: { count: 0, label: 'no ticket' },
    comments: { count: 1, label: '1 comment' }, personal: 'Personal',
  },
  {
    id: 'd', number: 11, title: 'Rate limits on the public API', status: { label: 'Done', tone: 'blue' }, when: '5d ago',
    repository: { label: 'acme-gateway' }, author: { name: 'A teammate', avatarUrl: null }, tickets: { count: 5, label: '5 tickets' },
  },
]

const PROPS: PropRow[] = [
  {
    name: 'columns',
    type: '{ plan; repository; author; activity; status; when: string }',
    required: true,
    description: 'The header’s words, translated. One per column, drawn once instead of every row naming its own facts.',
  },
  {
    name: 'rows',
    type: 'PlanTableRow[]',
    required: true,
    description:
      'One per plan, every string already translated and every count already worded for its tooltip. A row’s repository colour is a value the caller resolved, absent for a repository this machine never cloned (the neutral plate). Comments absent draw nothing: most plans have never been discussed.',
  },
  { name: 'onSelect', type: '(id: string) => void', required: true, description: 'Opens one plan. The whole row is the target, Enter and Space included.' },
  { name: 'note', type: 'string', description: 'A sentence about the list itself, as its last line: “Showing the 50 most recent plans.”' },
  { name: 'className', type: 'string', fallback: "''", description: 'Placement.' },
]

export function PlanTableEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PlanTable" uses={usesOf('plantable')} onOpen={onOpen}>
        The Plans list as a table: one line per plan, one column per fact, and a header that names
        the columns once. No “new plan” button: a plan is started by talking to Claude Code in a
        session, never from a form.
      </EntryHeader>

      <EntrySection
        title="One column per fact"
        note="PlanItem drew every fact as a chip on a third line, so the repository of one row sat wherever the previous row’s author happened to end. Here each fact keeps one x down the whole list, and a reader looking for “everything on one repository” runs an eye down a column. The counts are numbers beside their glyph; the worded count is the tooltip."
      >
        <Stage theme={theme}>
          <PlanTable columns={COLUMNS} rows={ROWS} onSelect={noop} note="Showing the 50 most recent plans." />
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { PlanTable } from '@ds/desktop'

<PlanTable
  columns={{ plan: t('plans.column.plan'), repository: t('plans.column.repository'), … }}
  rows={rows}
  onSelect={(id) => open(id)}
  note={truncated ? t('plans.truncated') : undefined}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
