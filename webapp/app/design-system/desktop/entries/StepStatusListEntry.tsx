'use client'

import { StepStatusList } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { PLAN_TODO, SETUP } from './stageBoards'

const PROPS: PropRow[] = [
  {
    name: 'items',
    type: '{ label: string; state: StepStatus; detail?: string }[]',
    required: true,
    description:
      'The steps, each done, running or pending. The label arrives translated; the detail is a figure at the end of the row in the mono face, an elapsed time. Empty, nothing is drawn.',
  },
  {
    name: 'highlight',
    type: 'boolean',
    fallback: 'false',
    description:
      'Read as a to-do: what is done dims, the running step is lifted onto a plate, what is ahead is quieter still. Off, every row stands at one ink, a checklist of facts.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins.' },
]

export function StepStatusListEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="StepStatusList" uses={usesOf('stepstatuslist')} onOpen={onOpen}>
        A short list of steps, each done, under way or still ahead, read by its mark: a green
        tick, a turning arc, an empty ring. The rows of Prep’s checklist, of the plan as a
        to-do, and of the push still to come under the commits being written.
      </EntryHeader>

      <EntrySection
        title="Two readings"
        note="Flat, the rows are facts ticked as they become true. Highlighted, the list is a to-do and the step under way stands out. Not CheckList: these steps cannot fail on their own, and a red cross would be a claim nobody made."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-sm">
          <Specimen label="flat, a checklist of facts">
            <StepStatusList items={[...SETUP.items.slice(0, 4), { label: 'npm install', state: 'running', detail: '0:38' }, { label: 'Code analysis and plan', state: 'pending' }]} />
          </Specimen>
          <Specimen label="highlighted, a to-do">
            <StepStatusList highlight items={PLAN_TODO.steps.map((step) => ({ label: step.title, state: step.state ?? 'pending' }))} />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { StepStatusList } from '@ds/desktop'

<StepStatusList items={[{ label: t('agentInfo.stage.commit.push'), state: 'pending' }]} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
