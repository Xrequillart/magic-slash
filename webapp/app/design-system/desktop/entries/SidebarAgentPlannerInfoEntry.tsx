'use client'

import { SidebarAgentPlannerInfo, type SidebarAgentPlannerInfoProps } from '@ds/desktop'
import { FileCheck, CheckCheck } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  {
    name: 'width',
    type: 'number',
    required: true,
    description: 'The app’s policy, as for the coder’s column: which share of the viewport, and where the bounds are.',
  },
  { name: 'collapsed', type: 'boolean', fallback: 'false', description: 'Folded away: it slides shut by its own width rather than unmounting.' },
  { name: 'animate', type: 'boolean', fallback: 'false', description: 'A fold is a move and should be seen; a window resize is not.' },
  {
    name: 'subject',
    type: 'AgentSubject props',
    required: true,
    description: 'The session’s kind and model, its title, and the plan’s badge where a coder has its ticket.',
  },
  { name: 'currentStep', type: 'CurrentStepCardProps', description: 'Which of the seven steps, and the review’s two buttons.' },
  { name: 'tickets', type: 'PlanTicketsCardProps', description: 'The tickets filed. Absent until the plan has filed them.' },
  { name: 'spec', type: 'SpecCardProps', description: 'The spec. Absent until the agent has said where it writes it.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins. Not the width, the ground, or the order of the regions.' },
]

const noop = () => undefined
const FIELD = (value: string) => ({
  value,
  placeholder: value,
  editing: false,
  draft: value,
  onDraftChange: noop,
  onStartEditing: noop,
  onSave: noop,
  onCancel: noop,
})

const SUBJECT = {
  sessionLabel: 'Plan session',
  sessionMeta: 'Opus 5 · magic-pay',
  ticket: { children: 'Plan #7', tone: 'magic-slash' as const, title: 'Open the plan', onClick: noop },
  title: FIELD('Invoice VAT, rounded once'),
}

const SPEC = {
  title: 'The spec',
  expand: { label: 'Open the spec', onClick: noop },
  children: (
    <div className="space-y-3 p-4 text-xs leading-relaxed text-text-secondary">
      <p className="text-sm font-medium text-ink">Why</p>
      <p>Per-line rounding drifts by a cent on long invoices.</p>
    </div>
  ),
}

const REVIEW: SidebarAgentPlannerInfoProps = {
  width: 400,
  subject: SUBJECT,
  currentStep: {
    label: 'Current step',
    stepper: { index: 5, total: 7, name: 'Review', subline: 'Step 5 of 7', nextLabel: 'Next', nextName: 'Creation', label: 'Step 5 of 7' },
    tone: 'warning',
    icon: FileCheck,
    eyebrow: 'Your turn',
    title: 'Review the spec and its tickets',
    body: 'Approve to file the tickets, or ask for a change.',
    doneSteps: 'Idea, Exploration, Framing, Breakdown',
    primary: { label: 'Approve and file the tickets', onClick: noop },
    secondary: [{ label: 'Ask for a change', onClick: noop }],
  },
  spec: SPEC,
}

const PLANNED: SidebarAgentPlannerInfoProps = {
  width: 400,
  subject: SUBJECT,
  currentStep: {
    label: 'Current step',
    stepper: { total: 7, doneTitle: 'Plan complete', label: 'Plan complete' },
    tone: 'success',
    icon: CheckCheck,
    eyebrow: 'Done',
    title: '3 tickets created',
    body: 'Start them from Tasks, in a new session.',
    primary: { label: 'Close the session', onClick: noop },
  },
  tickets: {
    title: 'Tickets created',
    tickets: [
      { id: 'PAY-120', tracker: 'jira', title: 'Invoice VAT, rounded once', kind: 'Epic', epic: true, onOpen: noop },
      { id: 'PAY-121', tracker: 'jira', title: 'Compute the VAT on the total', kind: 'Story', onOpen: noop },
      { id: 'PAY-122', tracker: 'jira', title: 'Show the lines unrounded', kind: 'Story', onOpen: noop },
    ],
  },
  spec: SPEC,
}

export function SidebarAgentPlannerInfoEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="SidebarAgentPlannerInfo" uses={usesOf('sidebaragentplannerinfo')} onOpen={onOpen}>
        The right column of a PLANNING agent, whole: the subject, the step of the seven
        /magic:plan goes through, then the tickets it filed and the spec it is writing.
      </EntryHeader>

      <EntrySection
        title="The coder’s frame, built from the same pieces"
        note="ColumnFrame for the ground, the fold and the one scroll, ColumnBands for the bands one under the other, the step card, and bands parted by a hairline. A reader switching from a coder to a planner sees the content change, not the panel."
      >
        <Stage theme={theme} className="flex gap-6 overflow-x-auto">
          <Specimen label="review: the two buttons answer the agent">
            <div className="h-[560px]">
              <SidebarAgentPlannerInfo {...REVIEW} />
            </div>
          </Specimen>
          <Specimen label="planned: the tickets, and the way out">
            <div className="h-[560px]">
              <SidebarAgentPlannerInfo {...PLANNED} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { SidebarAgentPlannerInfo } from '@ds/desktop'

<SidebarAgentPlannerInfo width={width} collapsed={!isOpen} {...usePlannerColumn({ … })} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
