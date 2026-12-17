'use client'

import { ChangesCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { CHANGES } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The heading, already counted: “3 files changed”.' },
  { name: 'additions · deletions', type: 'number · number', required: true, description: 'Git’s own totals for the whole tree, not a sum of the rows.' },
  { name: 'files', type: 'UnCommittedChangesFile[]', required: true, description: 'All of them, in order. The folder under each name is read from its path.' },
  { name: 'fold', type: '{ shown, label, lessLabel }', description: 'How many rows stay out, and the words of the line that opens the rest.' },
  { name: 'onOpenFile', type: '(path: string) => void', description: 'Opens a file. Absent, the rows are not controls.' },
  { name: 'collapse', type: '{ open, label, onToggle }', description: 'Folds the files under the heading, which keeps the count and the diff. The app leaves it out by default.' },
  { name: 'className', type: 'string', description: 'Margins and placement, and the column’s band.' },
]

const MORE_FILES = [
  { path: 'desktop/src/i18n/en.ts', name: 'en.ts', additions: 18, deletions: 24 },
  { path: 'desktop/src/i18n/fr.ts', name: 'fr.ts', additions: 18, deletions: 22 },
  { path: 'design-system/desktop/CollapsibleLine.tsx', name: 'CollapsibleLine.tsx', additions: 12, deletions: 7 },
  { path: 'README.md', name: 'README.md', additions: 4, deletions: 0 },
]

export function ChangesCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="ChangesCard" uses={usesOf('changescard')} onOpen={onOpen}>
        The uncommitted files as a card of the coder’s column: the count and the total on one
        heading, then one line per file with its folder under its name.
      </EntryHeader>

      <EntrySection
        title="A card, where UnCommittedChangesCard is a panel"
        note="The panel lives inside a repository card, next to a branch and its commits. This one stands on its own in the column, so it takes the column’s sizes. Past the fifth file, the rest is folded under the last line."
      >
        <Stage theme={theme} className="grid gap-5 md:grid-cols-2">
          <Specimen label="three files">
            <ChangesCard {...CHANGES} />
          </Specimen>
          <Specimen label="more than five">
            <ChangesCard
              title="7 files changed"
              additions={194}
              deletions={91}
              files={[...CHANGES.files, ...MORE_FILES]}
              fold={{ shown: 5, label: '2 more files', lessLabel: 'Show fewer' }}
            />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { ChangesCard } from '@ds/desktop'

<ChangesCard
  title={t('agentInfo.stage.changes.files.other', { count: files.length })}
  additions={stats.additions}
  deletions={stats.deletions}
  files={files}
  onOpenFile={openReview}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
