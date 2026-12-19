'use client'

import { PlanTicketsCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The band’s heading, "Tickets created". The count beside it is the list’s length.' },
  {
    name: 'tickets',
    type: '{ id, tracker, title, kind, epic?, onOpen? }[]',
    required: true,
    description: 'The epic first, then its stories, in the order the plan filed them. The epic’s kind is tinted. Nothing is drawn for an empty list.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins, or BAND from the column.' },
]

const noop = () => undefined

export function PlanTicketsCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PlanTicketsCard" uses={usesOf('planticketscard')} onOpen={onOpen}>
        The tickets a <code>/magic:plan</code> filed, as one band of the planner’s column: a row
        per ticket on the rounded tile the coder’s cards list their rows on. A row opens the
        ticket in its tracker.
      </EntryHeader>

      <EntrySection title="An epic and its stories">
        <Stage theme={theme}>
          <Specimen label="planned">
            <div className="w-[420px]">
              <PlanTicketsCard
                title="Tickets created"
                tickets={[
                  { id: 'PAY-120', tracker: 'jira', title: 'Invoice VAT, rounded once', kind: 'Epic', epic: true, onOpen: noop },
                  { id: 'PAY-121', tracker: 'jira', title: 'Compute the VAT on the total', kind: 'Story', onOpen: noop },
                  { id: '#412', tracker: 'github', title: 'Show the lines unrounded', kind: 'Story', onOpen: noop },
                ]}
              />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { PlanTicketsCard } from '@ds/desktop'

<PlanTicketsCard title={t('agentInfo.planner.tickets')} tickets={tickets} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
