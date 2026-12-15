import { Card } from './Card'
import { ListChecks } from './icons'
import { SectionHeader } from './SectionHeader'
import { StepStatusList, type StepStatusItem } from './StepStatusList'

/**
 * WHAT THE AGENT HAS SET UP BEFORE IT PLANS (#395, board 1 · Prep): the ticket read, taken,
 * the repository chosen, the worktree and its branch, then the analysis under way, each row
 * ticked as it becomes true, under a heading that counts them ("Setup 5 / 7").
 *
 * THE ROWS ARE THE CALLER'S, AND SO IS THEIR HONESTY. This card draws a list of facts; it
 * has no way to know whether one was observed. The desktop builds them from what it has
 * actually read (the agent's metadata, the tracker's answer), and drops a row it cannot
 * vouch for rather than ticking it: a tick here is a claim the app makes.
 *
 * THE COUNT IS DRAWN HERE, from the rows, so the heading and the ticks cannot disagree.
 *
 * Built on `StepStatusList`, in its flat reading: a checklist of facts, all at one ink.
 */

export interface SetupChecklistCardProps {
  /** The heading: "Setup". The count beside it is the card's. */
  title: string
  items: StepStatusItem[]
  className?: string
}

export function SetupChecklistCard({ title, items, className = '' }: SetupChecklistCardProps) {
  if (items.length === 0) return null
  const done = items.filter((item) => item.state === 'done').length

  return (
    <Card ground="raised" className={`flex flex-col gap-3 ${className}`.trim()}>
      <SectionHeader icon={ListChecks} title={title} count={`${done} / ${items.length}`} spacing="none" />
      <StepStatusList items={items} />
    </Card>
  )
}
