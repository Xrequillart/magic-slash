import { Card } from './Card'
import { CardHeading } from './CardHeading'
import { ListChecks } from './icons'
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
 * The other cards' heading and list (`CardHeading`, `StepStatusList`), one line per fact.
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
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <CardHeading icon={ListChecks} title={title} value={`${done} / ${items.length}`} />
      <StepStatusList items={items} />
    </Card>
  )
}
