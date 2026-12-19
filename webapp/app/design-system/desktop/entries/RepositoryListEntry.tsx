'use client'

import { RepositoryList, type RepositoryListRow } from '@ds/desktop'
import { PROJECT_COLORS } from '@ds/desktop/palette'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const noop = () => undefined

const COLUMNS = { repository: 'Repository', scope: 'Scope', branch: 'Branch', tracker: 'Tracker', sessions: 'Sessions' }

const ROWS: RepositoryListRow[] = [
  { id: 'magic-slash', name: 'magic-slash', color: PROJECT_COLORS[0], path: '~/Documents/magic-slash', scope: 'Personal', branch: 'develop', trackers: [{ tracker: 'github', label: 'GitHub' }], sessions: { count: 3, label: '3 sessions' } },
  { id: 'webapp', name: 'webapp', color: PROJECT_COLORS[3], path: '~/Code/webapp', scope: 'Acme', branch: 'main', trackers: [{ tracker: 'jira', label: 'WEB' }], sessions: { count: 1, label: '1 session' } },
  { id: 'tokens', name: 'design-tokens', color: PROJECT_COLORS[5], missingPath: 'No local folder', scope: 'Acme', trackers: [{ tracker: 'github', label: 'GitHub' }], sessions: { count: 0, label: 'No session' } },
]

const PROPS: PropRow[] = [
  { name: 'columns', type: '{ repository, scope, branch, tracker, sessions }', required: true, description: 'The header’s words, translated.' },
  { name: 'rows', type: 'RepositoryListRow[]', required: true, description: 'One per repository: its colour, its folder or the sentence saying it has none, who it belongs to, the branch checked out, where its tickets live (a logo and a word each), and how many sessions work in it.' },
  { name: 'onSelect', type: '(id) => void', required: true, description: 'Opens one repository. The whole row is the target.' },
  { name: 'empty', type: '{ title, hint, onAdd, busy? }', description: 'No repository at all: one dashed box that adds the first one, in place of the table.' },
  { name: 'noMatch', type: 'string', description: 'Repositories exist but the search and the scope leave none: one line saying so.' },
]

export function RepositoryListEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RepositoryList" uses={usesOf('repositorylist')} onOpen={onOpen}>
        The Repositories page’s list, as a table: one line per repository, one column per
        fact. The heading, the search and the scope picker are the page’s own SectionHeader
        and FilterBar, as on the Plans page.
      </EntryHeader>

      <EntrySection
        title="Three repositories, one without a local folder"
        note="The owner is a column rather than a section: “which of these is on Jira” or “which one has nobody in it” is read down a line."
      >
        <Stage theme={theme}>
          <Specimen label="a personal repository, two of an organization">
            <div className="w-full">
              <RepositoryList columns={COLUMNS} rows={ROWS} onSelect={noop} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Nothing yet, and nothing left">
        <Stage theme={theme}>
          <Specimen label="no repository at all">
            <div className="w-full">
              <RepositoryList columns={COLUMNS} rows={[]} onSelect={noop} empty={{ title: 'No repository configured', hint: 'Click to add your first project', onAdd: noop }} />
            </div>
          </Specimen>
          <Specimen label="a search that matches none">
            <div className="w-full">
              <RepositoryList columns={COLUMNS} rows={[]} onSelect={noop} noMatch="No repository matches." />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { RepositoryList } from '@ds/desktop'

<RepositoryList
  columns={columns}
  rows={visible.map(repoRow)}
  onSelect={(name) => openRepository(name)}
  noMatch={t('settings.repos.noMatch')}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
