import type { ComponentProps } from 'react'
import { BAND, ColumnBands, ColumnFrame } from './columnFrame'
import { CurrentStepCard, type CurrentStepCardProps } from './CurrentStepCard'
import { PlanTicketsCard, type PlanTicketsCardProps } from './PlanTicketsCard'
import { SpecCard, type SpecCardProps } from './SpecCard'
import { AgentSubject } from './TitleAgentCard'

/**
 * THE RIGHT COLUMN OF A PLANNING AGENT, WHOLE (boards P1 to P7).
 *
 * The coder's column, with what a planner has instead of a repository: the subject (the
 * session's kind, its title and its idea, and the epic once it is filed), the step of the
 * seven /magic:plan goes through, then the tickets it filed and the spec it is writing.
 *
 * THE SAME FRAME AS THE CODER'S, built from the same pieces: `ColumnFrame` for the ground,
 * the fold and the one scroll, `ColumnBands` for the bands one under the other, the step
 * card, and bands parted by a hairline. A reader switching from a coder to a planner sees
 * the content change, not the panel.
 *
 * TWO COLUMNS AND NOT ONE WITH A MODE: a planner has no branch, no diff and no pull request,
 * and every region here is one a planner actually uses.
 */
export interface SidebarAgentPlannerInfoProps {
  /** The column's width in pixels: the app's policy, see `SidebarAgentCoderInfo`. */
  width: number
  /** Folded away: it slides shut by its own width rather than unmounting. */
  collapsed?: boolean
  /** Whether a width change animates: a fold does, a window resize does not. */
  animate?: boolean
  /** The session: its kind and model, its title and idea, the epic once filed. */
  subject: ComponentProps<typeof AgentSubject>
  /** Where the plan stands, and what the reader can do about it. */
  currentStep?: CurrentStepCardProps
  /** The tickets filed. Absent until the plan has filed them. */
  tickets?: PlanTicketsCardProps
  /** The spec. Absent until the agent has said where it writes it. */
  spec?: SpecCardProps
  className?: string
}

export function SidebarAgentPlannerInfo({
  width,
  collapsed = false,
  animate = false,
  subject,
  currentStep,
  tickets,
  spec,
  className = '',
}: SidebarAgentPlannerInfoProps) {
  return (
    <ColumnFrame width={width} collapsed={collapsed} animate={animate} className={className}>
      <ColumnBands>
        <AgentSubject {...subject} />
        {currentStep && <CurrentStepCard {...currentStep} />}
        {tickets && tickets.tickets.length > 0 && <PlanTicketsCard {...tickets} className={BAND} />}
        {spec && <SpecCard {...spec} className={BAND} />}
      </ColumnBands>
    </ColumnFrame>
  )
}
