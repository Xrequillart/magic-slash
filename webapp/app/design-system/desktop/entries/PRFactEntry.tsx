'use client'

import { PRFact } from '@ds/desktop'
import { AlertTriangle, CheckCircle2, GitMerge, Loader2, XCircle } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'icon', type: 'IconComponent', required: true, description: 'The mark before the sentence.' },
  { name: 'tone', type: 'PRTone', required: true, description: 'The mark’s colour. The sentence stays grey whatever the tone.' },
  { name: 'spin', type: 'boolean', fallback: 'false', description: 'The mark turns: a run still going, a deployment under way.' },
  { name: 'label', type: 'string', required: true, description: 'The sentence, already translated. Truncates.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins and placement. Not the gap, the sizes or the colours.' },
]

export function PRFactEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PRFact" uses={usesOf('prfact')} onOpen={onOpen}>
        One fact about a pull request, on one line: a mark in its tone, then the sentence in
        the card’s secondary grey. Board 8’s row is made of these.
      </EntryHeader>

      <EntrySection
        title="The mark carries the verdict"
        note="Green, red or blue on the glyph, and the sentence always in the same grey: four coloured sentences on one line would read as four alarms."
      >
        <Stage theme={theme} className="flex flex-col gap-3">
          <Specimen label="board 8’s row">
            <div className="max-w-[360px] flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <PRFact icon={CheckCircle2} tone="green" label="CI green, 5 checks" />
              <PRFact icon={GitMerge} tone="green" label="No conflicts" />
            </div>
          </Specimen>
          <Specimen label="the other verdicts">
            <div className="max-w-[360px] flex flex-col gap-1.5">
              <PRFact icon={Loader2} tone="blue" spin label="CI running, 3 of 5 done" />
              <PRFact icon={XCircle} tone="red" label="CI red, 1 failed of 5" />
              <PRFact icon={AlertTriangle} tone="red" label="Conflicts to resolve" />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props" note="The words are the caller’s, already translated.">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { PRFact } from '@ds/desktop'

<PRFact icon={CheckCircle2} tone="green" label={t('agentInfo.pr.ciPassing', { count: 5 })} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
