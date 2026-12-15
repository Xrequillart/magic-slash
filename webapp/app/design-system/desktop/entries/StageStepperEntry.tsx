'use client'

import { StageStepper, STAGE_TONES, type StageTone } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'index', type: 'number', description: 'The current step, 1-based. Absent, the stepper draws its Done form.' },
  { name: 'total', type: 'number', fallback: '8', description: 'How many segments the bar has.' },
  { name: 'name', type: 'string', description: 'The current step’s name: “Code”, “Review”.' },
  { name: 'subline', type: 'string', description: '“Step 3 of 8 · for 42 min”, already built and translated.' },
  { name: 'nextLabel · nextName', type: 'string', description: 'The chip on the right: “Next” and the next step’s name. Drawn only with both, and never on the last step. The “+K” after it is derived: total − index − 1, hidden at zero.' },
  { name: 'tone', type: "'accent' | 'success' | 'danger' | 'warning' | 'review' | 'merged'", fallback: "'accent'", description: 'The current step’s colour: its badge and its segment. Steps behind are always green, steps ahead always a faint track.' },
  { name: 'doneTitle', type: 'string', description: 'The Done form: this one line, no badge, no chip, every segment green.' },
  { name: 'label', type: 'string', description: 'Names the stepper for a screen reader. The bar is decoration.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins and placement.' },
]

const NAMES = ['Prep', 'Plan', 'Code', 'Commit', 'PR', 'Review', 'Merged', 'Done']

function At({ index, tone = 'accent', since }: { index: number; tone?: StageTone; since: string }) {
  return (
    <StageStepper
      index={index}
      name={NAMES[index - 1]}
      subline={`Step ${index} of 8 · ${since}`}
      nextLabel="Next"
      nextName={NAMES[index]}
      tone={tone}
      label={`Step ${index} of 8`}
    />
  )
}

export function StageStepperEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="StageStepper" uses={usesOf('stagestepper')} onOpen={onOpen}>
        Where a coder session stands: the current step as a numbered badge and a title, the next
        one named in a quiet chip, the rest folded into <code>+K</code>, and a bar of eight
        segments under it. Not <code>Stepper</code>, which is the zoom control: this one is a
        readout nobody presses.
      </EntryHeader>

      <EntrySection
        title="Along the way"
        note="Focused on purpose: eight labelled steps across the column would be eight words nobody reads. Green behind, the current step in its tone, a faint track ahead."
      >
        <Stage theme={theme} className="flex flex-col gap-6 max-w-[544px]">
          <At index={1} since="for 40 s" />
          <At index={3} since="for 42 min" />
          <At index={5} tone="danger" since="for 12 min" />
          <At index={7} tone="merged" since="merged 3 min ago" />
        </Stage>
      </EntrySection>

      <EntrySection title="The tones" note="The badge and the current segment share it, and so does the next-action panel under it in CurrentStepCard. Named for what they mean, the theme decides the hue.">
        <Stage theme={theme} className="grid gap-5 md:grid-cols-2">
          {STAGE_TONES.map((tone) => (
            <Specimen key={tone} label={tone}>
              <At index={4} tone={tone} since="for 2 min" />
            </Specimen>
          ))}
        </Stage>
      </EntrySection>

      <EntrySection title="Done" note="Not a ninth step: a different shape. One line, every segment green.">
        <Stage theme={theme} className="max-w-[544px]">
          <StageStepper doneTitle="All steps are done" label="All steps are done" />
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { StageStepper } from '@ds/desktop'

<StageStepper
  index={3}
  name={t('agentInfo.stage.code')}
  subline={t('agentInfo.stage.subline', { n: 3, total: 8 })}
  nextLabel={t('agentInfo.stage.next')}
  nextName={t('agentInfo.stage.commit')}
  tone="accent"
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
