'use client'

import { CurrentStepCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { BOARDS } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'label', type: 'string', required: true, description: 'The section’s accessible name: “Current step”.' },
  { name: 'stepper', type: 'StageStepperProps', required: true, description: 'The top half. Its tone is the card’s own, so the two cannot disagree.' },
  { name: 'tone', type: 'StageTone', required: true, description: 'The badge, the current segment and the whole panel.' },
  { name: 'icon', type: 'IconComponent', description: 'The mark in the panel’s tile.' },
  { name: 'eyebrow', type: 'string', required: true, description: 'The small uppercase line: “Right now”, “Next action”, “Done”.' },
  { name: 'title', type: 'string', required: true, description: 'The sentence to read. A heading.' },
  { name: 'body', type: 'string', description: 'One line of context under it.' },
  { name: 'progress', type: 'number', description: 'A thin bar under the text, 0 to 1.' },
  { name: 'primary', type: 'StageAction', description: 'The one affirmative action: full width, 36px, in the step’s tone, with the skill it runs printed in mono after its label.' },
  { name: 'secondary', type: 'StageAction[]', description: 'The others: 32px, neutral, stacked under it.' },
  { name: 'hint', type: 'string', description: 'The line under the primary: “Runs right in the agent, nothing to copy”.' },
  { name: 'pair', type: 'boolean', fallback: 'false', description: 'The primary and the first secondary side by side at 36px: two answers to one question (approve the plan, or edit it).' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins.' },
]

export function CurrentStepCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="CurrentStepCard" uses={usesOf('currentstepcard')} onOpen={onOpen}>
        The step a session is on, fused with what to do about it: the <code>StageStepper</code> on
        top, and under it a panel tinted in the step’s tone that says what is happening or what
        to do next. Its primary button runs a skill right in the agent and says which one.
      </EntryHeader>

      <EntrySection
        title="Every board"
        note="The ten states of one session on #412. The step and its action used to live in two places and the reader had to connect them; the colour does it now."
      >
        <Stage theme={theme} className="grid gap-6 lg:grid-cols-2">
          {BOARDS.map((board) => (
            <Specimen key={board.id} label={board.title}>
              <div className="w-[544px] max-w-full">
                <CurrentStepCard {...board.currentStep} />
              </div>
            </Specimen>
          ))}
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { CurrentStepCard } from '@ds/desktop'

<CurrentStepCard
  label={t('agentInfo.stage.current')}
  stepper={{ index: 4, total: 8, name: t('agentInfo.stage.commit'), subline, nextLabel, nextName }}
  tone="accent"
  icon={Sparkles}
  eyebrow={t('agentInfo.stage.codeDone')}
  title={t('agentInfo.stage.commitTitle')}
  primary={{ label: t('agentInfo.stage.commitAction'), skill: '/magic:commit', onClick: () => runSkill(agentId, '/magic:commit') }}
  hint={t('agentInfo.stage.hint')}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
