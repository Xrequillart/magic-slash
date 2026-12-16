'use client'

import { RequirementsCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { ASKED, CHECKED, CLAIMED } from './reviewerBoards'

const PROPS: PropRow[] = [
  {
    name: 'title',
    type: 'string',
    required: true,
    description: 'The heading, translated: “What the ticket asks”, or “What the PR says” when no ticket was found.',
  },
  { name: 'value', type: 'string', required: true, description: 'At the far end of the heading: “3” while nothing is checked, then “1 of 3”.' },
  {
    name: 'items',
    type: '{ text, verdict?, detail? }[]',
    required: true,
    description:
      'One per requirement. Without a verdict, an empty circle. “implemented” says where, “partly” and “missing” say what is missing, in their own colour, and “unknown” says why the code cannot tell. Empty, the card renders nothing.',
  },
  {
    name: 'markLabels',
    type: "Record<verdict | 'pending', string>",
    required: true,
    description: 'What each mark says, translated, for a screen reader: the mark is otherwise only a shape and a colour.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins. Not the padding or the hairline that closes the band.' },
]

export function RequirementsCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RequirementsCard" uses={usesOf('requirementscard')} onOpen={onOpen}>
        What a pull request was asked to do, one line per requirement, then how its code answers
        each of them.
      </EntryHeader>

      <EntrySection
        title="Asked, then checked"
        note="The list is there as soon as the ticket is read, before a line of code is. The marks come with the check, and the heading then counts what is covered. Nothing here is pressed: these are the review’s findings, not chores for its reader."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-[440px]">
          <Specimen label="before any verdict">
            <RequirementsCard {...ASKED} />
          </Specimen>
          <Specimen label="checked, 1 of 3">
            <RequirementsCard {...CHECKED} />
          </Specimen>
          <Specimen label="no ticket: the PR’s own claims">
            <RequirementsCard {...CLAIMED} />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { RequirementsCard } from '@ds/desktop'

<RequirementsCard
  title={t('agentInfo.reviewer.requirements.ticket')}
  value={t('agentInfo.reviewer.requirements.covered', { count: 1, total: 3 })}
  items={[{ text: 'One log event per attempt', verdict: 'implemented', detail: 'logger.ts:8' }]}
  markLabels={markLabels}
/>`}</Snippet>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          In the app it arrives through <code>SidebarAgentReviewerInfo</code>’s{' '}
          <code>requirements</code> prop, built by <code>useReviewerColumn</code>.
        </p>
      </EntrySection>
    </article>
  )
}
