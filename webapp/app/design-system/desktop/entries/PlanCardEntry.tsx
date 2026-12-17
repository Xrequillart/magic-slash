'use client'

import { PlanCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { PLAN_PROPOSAL, PLAN_TODO } from './stageBoards'

const PLAN_MARKDOWN = `📋 IMPLEMENTATION PLAN - #412

## Summary
Show the pull request's reviewers beside its title, with what each one decided.

## Implementation steps

### Step 1: Read the reviewers
- [ ] Ask GitHub for the review requests and the latest review of each person
- [ ] Keep them in \`main/github-graphql.ts\`

### Step 2: Draw them
- [ ] One avatar per reviewer in \`PRWatchCard\`, its verdict as a badge

## Risks
- ⚠️ A team request has no avatar: show the team's initials`

const PROPS: PropRow[] = [
  { name: 'variant', type: "'proposal' | 'todo'", required: true, description: 'Waiting for the go-ahead (Plan), or ticked off while the agent codes (Code).' },
  { name: 'title', type: 'string', required: true, description: 'The heading: “Proposed plan”, “The plan”.' },
  { name: 'count', type: 'string', description: 'Proposal only: the steps counted in words beside the heading, “5 steps”. The to-do’s “3 / 5” is the card’s own: the step under way over the total.' },
  { name: 'steps', type: '{ title: string; files?: string; state?: StepStatus }[]', required: true, description: 'The steps, the files or area each touches already joined, and where each stands (read in the to-do only). Empty, the card is not drawn.' },
  { name: 'markdown', type: 'string', description: 'Proposal only: the plan as Claude wrote it in the chat, drawn word for word in place of the numbered steps. The to-do keeps its steps.' },
  { name: 'strategy', type: 'string', description: 'Proposal only: how the work will be run, “Strategy: 2 sub-agents in parallel”.' },
  { name: 'reach', type: 'string', description: 'Proposal only: how wide it reaches, “About 9 files touched”.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins. In the column, the band it is laid as.' },
]

export function PlanCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PlanCard" uses={usesOf('plancard')} onOpen={onOpen}>
        The agent’s plan, at two moments: proposed and waiting for your go-ahead, then the same
        steps ticked off as it codes. One card, so the five steps you approved are the five you
        watch go by.
      </EntryHeader>

      <EntrySection
        title="Proposed, then a to-do"
        note="The proposal numbers the steps, names what each touches, and says how the work will be run. The to-do drops the files and those two lines: what is done is struck through, the step under way is lifted, and the heading counts the step being worked on, the figure “Step 3 of 5” repeats above it."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-sm">
          <Specimen label="proposal, board 2">
            <PlanCard {...PLAN_PROPOSAL} />
          </Specimen>
          <Specimen label="proposal, as Claude wrote it">
            <PlanCard {...PLAN_PROPOSAL} markdown={PLAN_MARKDOWN} />
          </Specimen>
          <Specimen label="to-do, board 3">
            <PlanCard {...PLAN_TODO} />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { PlanCard } from '@ds/desktop'

<PlanCard
  variant="todo"
  title={t('agentInfo.stage.planCard.todoTitle')}
  steps={plan.steps.map((step) => ({ title: step.title, state: step.status }))}
/>`}</Snippet>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          In the app it arrives through <code>SidebarAgentCoderInfo</code>’s <code>plan</code> prop,
          built by <code>useStageColumn</code> from the agent’s <code>.magic/plan.json</code>.
        </p>
      </EntrySection>
    </article>
  )
}
