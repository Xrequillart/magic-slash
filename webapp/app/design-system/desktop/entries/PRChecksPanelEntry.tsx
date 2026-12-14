'use client'

import { PRChecksPanel, type CheckListEntry } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The header word, “Checks”. Already translated.' },
  {
    name: 'progressLabel',
    type: 'string',
    required: true,
    description: 'The right of the header: “3 of 5 done”, “no checks”. Already translated.',
  },
  {
    name: 'checks',
    type: 'CheckListEntry[]',
    required: true,
    description: 'The rows, drawn by CheckList at md. Empty draws the header alone, which is still an answer.',
  },
  { name: 'more', type: 'string', description: 'What a capped list left out, “+14 not listed”. Already translated.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins and placement. Not the ground, the padding or the type.' },
]

const RUNNING: CheckListEntry[] = [
  { name: 'Lint', state: 'failed', stateLabel: 'Failed', duration: '0:48' },
  { name: 'Typecheck', state: 'passed', stateLabel: 'Passed', duration: '1:12' },
  { name: 'Test (ubuntu-latest)', state: 'running', stateLabel: 'Running', duration: '2:31' },
  { name: 'Test (macos-latest)', state: 'running', stateLabel: 'Running', queued: true, duration: 'queued 4:10' },
  { name: 'Vercel Preview', state: 'passed', stateLabel: 'Passed', duration: '1:05' },
]

export function PRChecksPanelEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PRChecksPanel" uses={usesOf('prcheckspanel')} onOpen={onOpen}>
        Every check of a pull request’s run in a panel of its own: a header that says how far
        the run is, over one row per check with its duration at the right.
      </EntryHeader>

      <EntrySection
        title="Board 7, as drawn"
        note="A plate one step up from the card, the same ground as PRStatTiles, so the tiles and the panel read as parts of one card. A queued check gets the yellow spinner and the whole phrase in the duration slot."
      >
        <Stage theme={theme} className="flex flex-col gap-3">
          <Specimen label="a run in progress, one check queued">
            <div className="max-w-[320px] rounded-lg bg-ink/5 p-3">
              <PRChecksPanel title="Checks" progressLabel="3 of 5 done" checks={RUNNING} />
            </div>
          </Specimen>
          <Specimen label="capped by the watcher">
            <div className="max-w-[320px] rounded-lg bg-ink/5 p-3">
              <PRChecksPanel title="Checks" progressLabel="19 of 34 done" checks={RUNNING.slice(0, 2)} more="+32 not listed" />
            </div>
          </Specimen>
          <Specimen label="no CI at all: the header alone">
            <div className="max-w-[320px] rounded-lg bg-ink/5 p-3">
              <PRChecksPanel title="Checks" progressLabel="no checks" checks={[]} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="The words are the app’s"
        note="Every string is passed in translated: the header, the progress, each row’s state word and duration. The panel draws the plate, the header and the list."
      >
        <PropsTable rows={PROPS} />
        <Snippet>{`import { PRChecksPanel } from '@ds/desktop'

<PRChecksPanel
  title={t('agentInfo.pr.checksTitle')}
  progressLabel={t('agentInfo.pr.checksDone', { done, total })}
  checks={rows}
  more={hidden > 0 ? t('agentInfo.pr.checksMore', { count: hidden }) : undefined}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
