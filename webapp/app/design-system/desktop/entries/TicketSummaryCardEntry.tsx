'use client'

import { TicketSummaryCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { BRIEF, RECAP } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'variant', type: "'brief' | 'recap'", required: true, description: '`brief` (Merged): the figures first, two to a line, then how it got merged. `recap` (Done): the lines first, then three figures for the record.' },
  { name: 'title', type: 'string', required: true, description: '“Ticket at a glance”, “What was done”.' },
  { name: 'stats', type: 'TicketSummaryStat[]', required: true, description: 'A value and its caption, already formatted. `mono` for a diff count.' },
  { name: 'lines', type: 'TicketSummaryLine[]', required: true, description: 'What happened. `check` is a green tick, `merge` the purple merge mark.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins.' },
]

export function TicketSummaryCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="TicketSummaryCard" uses={usesOf('ticketsummarycard')} onOpen={onOpen}>
        A finished ticket, told in a few figures and a few lines: the content of the last two
        steps of a coder session. It counts nothing and adds no unit.
      </EntryHeader>

      <EntrySection title="Two readings" note="Merged leads with the figures; Done leads with the loose ends tied, because once everything is closed that is what a reader checks.">
        <Stage theme={theme} className="grid gap-6 md:grid-cols-2">
          <Specimen label="brief: Merged">
            <div className="w-[544px] max-w-full">
              <TicketSummaryCard {...BRIEF} />
            </div>
          </Specimen>
          <Specimen label="recap: Done">
            <div className="w-[544px] max-w-full">
              <TicketSummaryCard {...RECAP} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { TicketSummaryCard } from '@ds/desktop'

<TicketSummaryCard
  variant="brief"
  title={t('agentInfo.summary.brief')}
  stats={[{ value: '3 h 40', caption: t('agentInfo.summary.startToMerge') }]}
  lines={[{ text: t('agentInfo.summary.mergedBy', { pr, user }), kind: 'merge' }]}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
