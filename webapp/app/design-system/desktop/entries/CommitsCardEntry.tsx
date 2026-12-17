'use client'

import { useState } from 'react'
import { CommitsCard, type CommitsCardProps } from '@ds/desktop'
import { Github } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'title · note', type: 'string · string', required: true, description: 'The heading, already counted, and what is true of them all: “pushed to origin”.' },
  { name: 'commits', type: 'CommitCardCommit[]', required: true, description: 'Newest first, all of them. The message is never cut.' },
  { name: 'fold', type: '{ shown, label, lessLabel }', description: 'How many rows stay out, and the words of the line that opens the rest.' },
  { name: 'pending', type: 'StepStatusItem[]', description: 'What is still to come after the commits, as rows like the others: the push.' },
  { name: 'copiedHash · onCopyHash', type: 'string | null · (hash) => void', required: true, description: 'The copy button’s state and its click.' },
  { name: 'open', type: '{ label, icon, onOpen }', description: 'Opens a commit on its host. Drawn only on the commits that are openable.' },
  { name: 'collapse', type: '{ open, label, onToggle }', description: 'Folds the list under the heading, which keeps the count. The app folds it once the pull request is open.' },
  { name: 'empty', type: '{ label, hint? }', description: 'What the card says before the first commit. The push is never drawn without a commit above it.' },
  { name: 'className', type: 'string', description: 'Margins and placement, and the column’s band.' },
]

const COMMITS: CommitsCardProps['commits'] = [
  { hash: 'a3f91c2', shortHash: 'a3f91c2', subject: 'feat(desktop): store the test checklist in the repository metadata', relativeDate: '4 min ago', copyLabel: 'Copy hash', openable: true },
  { hash: '7be0d44', shortHash: '7be0d44', subject: 'feat(desktop): draw the checklist card', relativeDate: '9 min ago', copyLabel: 'Copy hash', openable: true },
  { hash: '19c5e08', shortHash: '19c5e08', subject: 'fix(start): list what could not be verified', relativeDate: '14 min ago', copyLabel: 'Copy hash', openable: true },
]

const OPEN = { label: 'Open on GitHub', icon: Github, onOpen: () => {} }

export function CommitsCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  const [out, setOut] = useState(false)
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="CommitsCard" uses={usesOf('commitscard')} onOpen={onOpen}>
        The branch’s commits as a card of the coder’s column: one line per commit with its
        whole message, then its hash and its age.
      </EntryHeader>

      <EntrySection
        title="A timeline, the push at its end"
        note="One green dot per commit, threaded newest first, the hash on the right copying itself. While the agent commits, the push is the last dot, hollow, reached by a grey line. Once everything is pushed the heading says so, and each commit can be opened on GitHub."
      >
        <Stage theme={theme} className="grid gap-5 md:grid-cols-2">
          <Specimen label="committing">
            <CommitsCard
              title="2 commits"
              commits={COMMITS.slice(1).map((commit) => ({ ...commit, openable: false }))}
              pending={[{ label: 'Push to origin', state: 'pending', detail: 'Next' }]}
              onCopyHash={() => {}}
              open={OPEN}
            />
          </Specimen>
          <Specimen label="pushed">
            <CommitsCard
              title="3 commits"
              note="pushed to origin"
              commits={COMMITS}
              fold={{ shown: 2, label: '+1 more commit', lessLabel: 'Show fewer' }}
              onCopyHash={() => {}}
              open={OPEN}
            />
          </Specimen>
          <Specimen label="folded, the pull request is open">
            <CommitsCard
              title="3 commits"
              note="pushed to origin"
              commits={COMMITS}
              onCopyHash={() => {}}
              open={OPEN}
              collapse={{ open: out, label: out ? 'Fold' : 'Unfold', onToggle: () => setOut(!out) }}
            />
          </Specimen>
          <Specimen label="no commit yet">
            <CommitsCard
              title="Commits"
              commits={[]}
              pending={[{ label: 'Push to origin', state: 'pending', detail: 'Next' }]}
              onCopyHash={() => {}}
              empty={{ label: 'No commit yet', hint: 'They will show here as soon as the agent commits.' }}
            />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { CommitsCard } from '@ds/desktop'

<CommitsCard
  title={t('agentInfo.stage.summary.commits.other', { count: commits.length })}
  commits={commits}
  onCopyHash={copyHash}
  copiedHash={copiedHash}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
