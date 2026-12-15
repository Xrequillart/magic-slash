'use client'

import { useState } from 'react'
import { StatusPill, type StatusOption } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'label', type: 'string', required: true, description: 'The current status’s word, translated, or the raw value when this build does not know it: a newer skill talking to an older desktop must not read as “no status”.' },
  { name: 'tone', type: 'StatusTone', description: 'Its hue. neutral is reserved for “no status” and “unknown”, so no known state may wear it.' },
  { name: 'strength', type: "'soft' | 'strong'", description: 'Holds apart two states that share a hue: planning and ready for PR are both orange.' },
  { name: 'value', type: 'string', description: 'The raw status, for the tick in the menu.' },
  { name: 'options', type: 'readonly StatusOption[]', description: 'The states this kind of agent may move to, already filtered and translated. Absent, the pill is inert.' },
  { name: 'onSelect', type: '(value: string) => void', description: 'A state was picked.' },
  { name: 'className', type: 'string', description: 'Margins and layout.' },
]

/** A coder's states, as the app's catalogue hands them over. */
const CODER: StatusOption[] = [
  { value: '', label: 'No status', tone: 'neutral' },
  { value: 'in progress', label: 'In progress', tone: 'yellow' },
  { value: 'committed', label: 'Committed', tone: 'cyan' },
  { value: 'ready for PR', label: 'Ready for PR', tone: 'orange' },
  { value: 'PR created', label: 'PR created', tone: 'green' },
  { value: 'CI green', label: 'CI green', tone: 'accent' },
  { value: 'in review', label: 'In review', tone: 'blue' },
  { value: 'changes requested', label: 'Changes requested', tone: 'red' },
  { value: 'Review addressed', label: 'Review addressed', tone: 'teal' },
  { value: 'PR merged', label: 'PR merged', tone: 'purple' },
  { value: 'done', label: 'Done', tone: 'green', strength: 'soft' },
]

function Demo() {
  const [value, setValue] = useState('in progress')
  const current = CODER.find((o) => o.value === value) ?? CODER[0]
  return (
    <StatusPill
      label={current.label}
      tone={current.tone}
      strength={current.strength}
      value={value}
      options={CODER}
      onSelect={setValue}
    />
  )
}

export function StatusPillEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="StatusPill" uses={usesOf('statuspill')} onOpen={onOpen}>
        An agent’s workflow status, as a pill that opens the picker. A thin view over{' '}
        <code>Status</code>: which states exist and what they are called is the app’s
        catalogue (<code>useStatusPicker</code>), handed over already translated.
      </EntryHeader>

      <EntrySection title="Pick a state" note="The menu offers only the coder’s states. Press the pill and move it along the workflow.">
        <Stage theme={theme}>
          <Demo />
        </Stage>
      </EntrySection>

      <EntrySection title="Every hue" note="Ten roles, thirteen states: three pairs share a hue and are held apart by the fill alone.">
        <Stage theme={theme} className="flex flex-wrap gap-3">
          {CODER.map((o) => (
            <Specimen key={o.value || 'none'} label={o.value || '(empty)'}>
              <StatusPill label={o.label} tone={o.tone} strength={o.strength} />
            </Specimen>
          ))}
          <Specimen label="unknown">
            <StatusPill label="shipped to prod" tone="neutral" />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { StatusPill } from '@ds/desktop'

<StatusPill {...useStatusPicker({ status, agentType, onStatusChange })} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
