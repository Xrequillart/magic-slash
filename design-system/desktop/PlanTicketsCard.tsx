import { Card } from './Card'
import { CardHeading } from './CardHeading'
import { Ticket } from './icons'
import { RowList } from './RowList'
import { Status } from './Status'
import { TrackerBadge, type Tracker } from './TrackerBadge'

/** One ticket a plan filed. */
export interface PlanTicketsCardTicket {
  /** `PROJ-12` or `#194`, printed as given. Absent while the ticket is only proposed. */
  id?: string
  tracker?: Tracker
  title: string
  /** "Epic" or "Story", translated. */
  kind: string
  /** An epic is tinted, its stories are not: the one row the others hang off. */
  epic?: boolean
  /** Opens the ticket in its tracker. */
  onOpen?: () => void
  /** Not filed yet: the row is drawn faded, the way the plan's later steps are. */
  pending?: boolean
}

/**
 * THE TICKETS OF A PLAN, as one band of the planner's column (boards P5 to P7): the heading and
 * its count, then a row per ticket on the rounded tile the coder's cards list their rows on.
 * The epic first, then its stories. At the review they are only proposed (no id, all faded);
 * while they are filed, the ones done so far light up; once filed, each opens in its tracker.
 */
export interface PlanTicketsCardProps {
  /** "Tickets to create", "Tickets created". Translated. */
  title: string
  /** On the right of the heading. The list's length when absent; "2 / 4" while filing. */
  value?: string
  tickets: PlanTicketsCardTicket[]
  className?: string
}

export function PlanTicketsCard({ title, value, tickets, className = '' }: PlanTicketsCardProps) {
  if (tickets.length === 0) return null
  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <CardHeading icon={Ticket} title={title} value={value ?? String(tickets.length)} />
      <RowList>
        {tickets.map((ticket, index) => (
          <li key={ticket.id ?? `${index}:${ticket.title}`} className={ticket.pending ? 'opacity-40' : undefined}>
            <button
              type="button"
              onClick={ticket.onOpen}
              disabled={!ticket.onOpen}
              className="w-full flex items-center gap-3 px-3 py-3 border-none bg-transparent text-left cursor-pointer disabled:cursor-default enabled:hover:bg-ink/5 transition-colors"
            >
              {ticket.id && ticket.tracker && <TrackerBadge tracker={ticket.tracker} ticketId={ticket.id} />}
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{ticket.title}</span>
              <Status label={ticket.kind} tone={ticket.epic ? 'purple' : 'neutral'} strength="soft" />
            </button>
          </li>
        ))}
      </RowList>
    </Card>
  )
}
