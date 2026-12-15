import { useId, useState, type ReactElement } from 'react'
import { Button } from './Button'
import { Card } from './Card'
import { CommitCard, type CommitCardProps } from './CommitCard'
import { ContextAgentCard, type ContextAgentCardProps } from './ContextAgentCard'
import { Icon } from './Icon'
import { ChevronDown, Gauge, GitCommitHorizontal, ListChecks, Play, Ticket } from './icons'
import { RunningScripts, type RunningScriptsProps } from './RunningScripts'
import { Text } from './Text'
import { ToVerifyCard, type ToVerifyCardProps } from './ToVerifyCard'
import type { IconComponent } from './types'

/**
 * Everything that matters less right now, folded at the bottom of the column.
 *
 * ONE CARD OF ROWS, each a button: a mark, a name, a short reading ("38% · Opus",
 * "1 running", "none") and a chevron. Pressing a row opens what it names underneath it. The
 * step's own content is above; this is what a reader opens on purpose, so the column's height
 * goes to the step and not to a usage gauge nobody is watching.
 *
 * IT DRAWS WHAT IT OPENS, from data: usage is `ContextAgentCard` in its folded form, scripts
 * are `RunningScripts`, commits are `CommitCard`, the test list is `ToVerifyCard` folded. A
 * caller hands the arguments and the strings of each row, never a node — so the order of the
 * rows and what each opens onto are this card's.
 *
 * THE ORDER IS FIXED: what to test, scripts, the ticket, commits, then usage last. Usage is
 * the one row every stage has, and pinned last it is always in the same place.
 *
 * Each row's open state is its own, and starts shut unless `defaultOpen` says otherwise.
 */

/** One row's strings, and what it opens onto. */
export interface FoldedFooterRow<T> {
  /** The row's name: "Context usage", "Scripts", "Commits". */
  label: string
  /** The short reading after it, already formatted: "38% · Opus", "1 running". */
  value?: string
  /** What the row opens onto: the arguments of the component it draws. */
  content: T
  /** Open on first render. */
  defaultOpen?: boolean
}

/** What the ticket row opens onto: the ticket's title, and the way to open it. */
export interface FoldedFooterTicket {
  /** The ticket's title, as the header shows it. */
  title?: string
  /** Opens the ticket where the app shows tickets. */
  open?: { label: string; onClick: () => void }
}

export interface FoldedFooterProps {
  /**
   * What the agent could not verify, once it is no longer the step's business (Review).
   * Its label is the card's own title and its reading is the tally, so it takes the card's
   * arguments alone. Drawn only with items.
   */
  toVerify?: ToVerifyCardProps
  /**
   * The test list's reading, already translated: "1 of 4". Absent, the bare figures
   * ("1 / 4") are drawn, for a caller that has no translator.
   */
  toVerifyValue?: string
  /** The scripts running on the agent's repositories. */
  scripts?: FoldedFooterRow<RunningScriptsProps>
  /**
   * The ticket: "Ticket #412", the tracker's own status as the reading ("In Progress"),
   * opening onto its title and a way to open it.
   */
  ticket?: FoldedFooterRow<FoldedFooterTicket>
  /** What this branch has committed. */
  commits?: FoldedFooterRow<CommitCardProps>
  /** What the agent is spending: `ContextAgentCard`, drawn folded. */
  usage?: FoldedFooterRow<ContextAgentCardProps>
  className?: string
}

/** True when there is at least one row to draw: the column skips the card otherwise. */
export function hasFoldedFooterRows({ toVerify, scripts, ticket, commits, usage }: FoldedFooterProps): boolean {
  return Boolean((toVerify && toVerify.items.length > 0) || scripts || ticket || commits || usage)
}

function Row({
  icon,
  label,
  value,
  first,
  defaultOpen = false,
  children,
}: {
  icon: IconComponent
  label: string
  value?: string
  first: boolean
  defaultOpen?: boolean
  children: ReactElement
}) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()

  return (
    <div className={first ? '' : 'border-t border-line-subtle'}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-1 py-2.5 bg-transparent border-none cursor-pointer text-xs text-text-secondary hover:text-ink transition-colors"
      >
        <Icon glyph={icon} size="sm" tone="inherit" className="flex-shrink-0" />
        <span className="flex-1 min-w-0 text-left truncate">{label}</span>
        {value && <span className="flex-shrink-0 opacity-60">{value}</span>}
        <Icon
          glyph={ChevronDown}
          size="sm"
          tone="inherit"
          className={`flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div id={id} className="px-1 pb-3">
          {children}
        </div>
      )}
    </div>
  )
}

/** The ticket row's body: the title, then the button that opens the ticket. */
function TicketBody({ title, open }: FoldedFooterTicket) {
  return (
    <div className="flex flex-col items-start gap-2">
      {title && (
        <Text size="xs" tone="secondary" className="leading-relaxed">
          {title}
        </Text>
      )}
      {open && (
        <Button size="sm" tone="neutral" onClick={open.onClick}>
          {open.label}
        </Button>
      )}
    </div>
  )
}

export function FoldedFooter({
  toVerify,
  toVerifyValue,
  scripts,
  ticket,
  commits,
  usage,
  className = '',
}: FoldedFooterProps) {
  const rows: { key: string; icon: IconComponent; label: string; value?: string; defaultOpen?: boolean; body: ReactElement }[] = []

  if (toVerify && toVerify.items.length > 0) {
    const checked = toVerify.items.filter((item) => item.checked).length
    rows.push({
      key: 'toVerify',
      icon: ListChecks,
      label: toVerify.title,
      value: toVerifyValue ?? `${checked} / ${toVerify.items.length}`,
      body: <ToVerifyCard {...toVerify} folded />,
    })
  }
  if (scripts) {
    rows.push({ key: 'scripts', icon: Play, ...scripts, body: <RunningScripts {...scripts.content} /> })
  }
  if (ticket) {
    rows.push({ key: 'ticket', icon: Ticket, ...ticket, body: <TicketBody {...ticket.content} /> })
  }
  if (commits) {
    rows.push({ key: 'commits', icon: GitCommitHorizontal, ...commits, body: <CommitCard {...commits.content} /> })
  }
  if (usage) {
    rows.push({ key: 'usage', icon: Gauge, ...usage, body: <ContextAgentCard {...usage.content} folded /> })
  }

  if (rows.length === 0) return null

  return (
    // `none` and the padding as layout: the boards' 4px by 12px, which is no rung of `Card`'s.
    <Card ground="raised" padding="none" className={`px-3 py-1 flex flex-col ${className}`.trim()}>
      {rows.map((row, index) => (
        <Row
          key={row.key}
          icon={row.icon}
          label={row.label}
          value={row.value}
          defaultOpen={row.defaultOpen}
          first={index === 0}
        >
          {row.body}
        </Row>
      ))}
    </Card>
  )
}
