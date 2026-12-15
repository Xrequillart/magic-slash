'use client'

import { FoldedFooter } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { BOARDS, SCRIPTS, toVerify } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'toVerify', type: 'ToVerifyCardProps', description: 'The test list, once it is no longer the step’s business. Its label is the card’s title and its reading the tally, so it takes the card’s own arguments. Drawn only with items.' },
  { name: 'toVerifyValue', type: 'string', description: 'The test list’s reading, translated: “1 of 4”. Absent, the bare “1 / 4”.' },
  { name: 'scripts', type: 'FoldedFooterRow<RunningScriptsProps>', description: 'The scripts running on the agent’s repositories: the row’s label and reading, and RunningScripts’ arguments.' },
  { name: 'ticket', type: 'FoldedFooterRow<FoldedFooterTicket>', description: 'The ticket and the tracker’s status of it (“Ticket #412 · In Progress”), opening onto its title and a button that opens it.' },
  { name: 'commits', type: 'FoldedFooterRow<CommitCardProps>', description: 'What the branch has committed.' },
  { name: 'usage', type: 'FoldedFooterRow<ContextAgentCardProps>', description: 'What the agent is spending, drawn as ContextAgentCard’s folded form. Always last, so it is always in the same place.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins.' },
]

const code = BOARDS.find((board) => board.id === 'code')!
const review = BOARDS.find((board) => board.id === 'review')!
const merged = BOARDS.find((board) => board.id === 'merged')!

export function FoldedFooterEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="FoldedFooter" uses={usesOf('foldedfooter')} onOpen={onOpen}>
        Everything that matters less right now, folded at the bottom of the column: one card of
        rows, each a mark, a name, a short reading and a chevron. A row opens what it names, and
        the card draws it from data, never from a node.
      </EntryHeader>

      <EntrySection
        title="Shut, and open"
        note="The order is fixed: the test list, scripts, the ticket, commits, then usage last. Press a row: it opens under itself, and its chevron turns."
      >
        <Stage theme={theme} className="grid gap-6 md:grid-cols-2">
          <Specimen label="Code: usage, scripts, commits">
            <div className="w-[544px] max-w-full">
              <FoldedFooter {...code.footer} />
            </div>
          </Specimen>
          <Specimen label="Review: the test list folded in, usage open">
            <div className="w-[544px] max-w-full">
              <FoldedFooter
                {...review.footer}
                toVerify={toVerify(4)}
                toVerifyValue="4 of 4"
                usage={review.footer.usage && { ...review.footer.usage, defaultOpen: true }}
              />
            </div>
          </Specimen>
          <Specimen label="Merged: the ticket row, open">
            <div className="w-[544px] max-w-full">
              <FoldedFooter {...merged.footer} ticket={merged.footer.ticket && { ...merged.footer.ticket, defaultOpen: true }} />
            </div>
          </Specimen>
          <Specimen label="Scripts open">
            <div className="w-[544px] max-w-full">
              <FoldedFooter scripts={{ label: 'Scripts', value: '1 running', content: SCRIPTS, defaultOpen: true }} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { FoldedFooter } from '@ds/desktop'

<FoldedFooter
  usage={{ label: t('agentInfo.footer.usage'), value: \`\${pct}% · \${model}\`, content: usageCard }}
  scripts={{ label: t('agentInfo.footer.scripts'), value: t('agentInfo.footer.running', { n }), content: { scripts } }}
  commits={{ label: t('agentInfo.footer.commits'), value: String(commits.length), content: commitCard }}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
