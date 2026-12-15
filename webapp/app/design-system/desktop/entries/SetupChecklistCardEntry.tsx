'use client'

import { SetupChecklistCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { SETUP } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The heading: “Setup”. The count beside it is the card’s own, from the rows.' },
  {
    name: 'items',
    type: 'StepStatusItem[]',
    required: true,
    description:
      'The rows, StepStatusList’s own. The caller builds them from what it has observed and drops a row it cannot vouch for rather than ticking it. Empty, the card is not drawn.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins. In the column, the band it is laid as.' },
]

export function SetupChecklistCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="SetupChecklistCard" uses={usesOf('setupchecklistcard')} onOpen={onOpen}>
        What the agent has set up before it plans (board 1 · Prep): the ticket read and taken, the
        repository, the worktree and its branch, then the analysis under way, under a heading that
        counts them.
      </EntryHeader>

      <EntrySection
        title="Ticked on what was seen"
        note="No skill reports each row, so the app derives them from what it has read: the agent’s ticket, the tracker’s answer, the repository, the branch. A row it cannot vouch for is left out, never ticked."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-sm">
          <Specimen label="4 / 5, the plan under way">
            <SetupChecklistCard {...SETUP} />
          </Specimen>
          <Specimen label="no tracker answer: the “taken” row is left out">
            <SetupChecklistCard {...SETUP} items={SETUP.items.filter((_, index) => index !== 1)} />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { SetupChecklistCard } from '@ds/desktop'

<SetupChecklistCard
  title={t('agentInfo.stage.setup.title')}
  items={[
    { label: t('agentInfo.stage.setup.ticketRead', { ticket }), state: 'done' },
    { label: t('agentInfo.stage.setup.analysis'), state: 'running' },
  ]}
/>`}</Snippet>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          In the app it arrives through <code>SidebarAgentCoderInfo</code>’s <code>setup</code> prop,
          built by <code>useStageColumn</code>.
        </p>
      </EntrySection>
    </article>
  )
}
