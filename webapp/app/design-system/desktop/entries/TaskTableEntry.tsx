'use client'

import { useState } from 'react'
import { TaskTable, type TaskBoardColumn } from '@ds/desktop'
import { ChevronsUp, Equal, Play } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const noop = () => undefined
const start = { icon: Play, title: 'Start an agent', label: 'Start', onClick: noop }

const COLUMNS: TaskBoardColumn[] = [
  { id: 'blocked', title: 'Blocked', tone: 'alert', count: 1, cards: [
    { id: 'a', tracker: 'jira', ticketId: 'MS-131', title: 'The chat loses the draft when switching sessions', epic: { id: 'e1', label: 'Desktop chat', color: '#a855f7' }, mark: { icon: ChevronsUp, tone: 'red', label: 'Highest' }, status: { label: 'Blocked', tone: 'red' }, assignee: { name: 'Claire' }, action: start, onOpen: noop },
  ] },
  { id: 'backlog', title: 'To do', count: 2, cards: [
    { id: 'b', tracker: 'jira', ticketId: 'MS-128', title: 'Show the cost of a session in the right column', epic: { id: 'e2', label: 'Session column', color: '#a855f7' }, mark: { icon: Equal, tone: 'orange', label: 'Medium' }, status: { label: 'Backlog' }, assignee: { name: 'Xavier' }, action: start, onOpen: noop },
    { id: 'c', tracker: 'github', ticketId: '#412', title: 'The ⌘K shortcut does not work in the terminal', assignee: { name: 'Xavier' }, action: start, onOpen: noop },
  ] },
  { id: 'progress', title: 'In progress', count: 0, cards: [] },
  { id: 'done', title: 'Done', count: 0, cards: [] },
]

const TABS = [
  { id: 'open', label: 'Open', columns: ['blocked', 'backlog', 'progress'] },
  { id: 'blocked', label: 'Blocked', columns: ['blocked'] },
  { id: 'progress', label: 'In progress', columns: ['progress'] },
  { id: 'done', label: 'Done', columns: ['done'] },
]

const HEADERS = { ticket: 'Ticket', title: 'Title', epic: 'Epic', priority: 'Prio.', status: 'Status' }

const PROPS: PropRow[] = [
  { name: 'columns', type: 'TaskBoardColumn[]', required: true, description: 'The board’s own data, unchanged: the app deals tickets by status once, and a tab gathers columns.' },
  { name: 'tabs', type: 'TaskTableTab[]', required: true, description: 'Which columns each tab lists. Its count is the cards behind it.' },
  { name: 'tab / onTab', type: 'string / (id) => void', required: true, description: 'The tab on screen, held by the page.' },
  { name: 'headers', type: '{ ticket, title, epic, priority, status }', required: true, description: 'The header’s words, translated.' },
  { name: 'emptyTab', type: 'string', required: true, description: 'The sentence for a tab with nothing in it.' },
  { name: 'heading, filters, notices, empty, top, paneRef', type: 'as on TaskBoard', description: 'The page around the table, the same bargain as the board’s.' },
]

export function TaskTableEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  const [tab, setTab] = useState('open')
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="TaskTable" uses={usesOf('tasktable')} onOpen={onOpen}>
        The Tasks page as a table: a tab per status, one line per ticket and one column per
        fact, at the sizes of PlanTable and RepositoryList.
      </EntryHeader>

      <EntrySection title="Open tickets" note="A ticket with no status of its own (a GitHub issue) takes its column’s word and tone.">
        <Stage theme={theme}>
          <Specimen label="three open tickets, one on each tracker">
            <div className="w-full">
              <TaskTable columns={COLUMNS} tabs={TABS} tab={tab} onTab={setTab} tabsLabel="Statuses" headers={HEADERS} emptyTab="Nothing here" />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { TaskTable } from '@ds/desktop'

<TaskTable columns={columns} tabs={tabs} tab={tab} onTab={setTab} tabsLabel={t('tasks.tab.label')} headers={headers} emptyTab={t('tasks.board.empty')} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
