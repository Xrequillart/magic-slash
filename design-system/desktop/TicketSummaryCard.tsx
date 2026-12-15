import { Card } from './Card'
import { Icon } from './Icon'
import { CircleCheck, GitMerge, Sparkles } from './icons'
import { Text } from './Text'

/**
 * A finished ticket, told in a few figures and a few lines — the content of the last two
 * steps.
 *
 * TWO READINGS, ONE CARD. `brief` is the Merged board's "Ticket at a glance": the figures
 * first, two to a line (how long, how many review rounds, how big, how much you tested), then
 * the lines that say how it got merged. `recap` is the Done board's "What was done": the lines
 * first, because once everything is closed the reader wants to see that each loose end was
 * tied, then three figures for the record.
 *
 * EVERYTHING ARRIVES FORMATTED: "3 h 40", "4 of 4", "+231 −55". The card adds no unit and
 * counts nothing.
 */

/** One figure: big value, small caption. */
export interface TicketSummaryStat {
  /** "3 h 40", "1 round", "+231 -55". */
  value: string
  /** "from start to merge". */
  caption: string
  /** Set the value in the mono face — for a diff count, whose digits should line up. */
  mono?: boolean
}

/**
 * One line of what happened. `check` is a green tick (a thing done); `merge` is the purple
 * merge mark, for the line that says the pull request went in.
 */
export interface TicketSummaryLine {
  text: string
  kind?: 'check' | 'merge'
}

export type TicketSummaryVariant = 'brief' | 'recap'

export interface TicketSummaryCardProps {
  /** Which reading — see the header. Decides the mark, the order and the grid. */
  variant: TicketSummaryVariant
  /** The heading: "Ticket at a glance", "What was done". */
  title: string
  stats: TicketSummaryStat[]
  lines: TicketSummaryLine[]
  className?: string
}

const MARK = {
  check: { glyph: CircleCheck, tone: 'text-green' },
  merge: { glyph: GitMerge, tone: 'text-purple' },
} as const

export function TicketSummaryCard({ variant, title, stats, lines, className = '' }: TicketSummaryCardProps) {
  const grid =
    stats.length > 0 ? (
      <div className={`grid gap-1.5 ${variant === 'recap' ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {stats.map((stat) => (
          <div key={stat.caption} className="bg-ink/5 rounded-lg px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
            <span className={`text-sm font-semibold text-ink truncate ${stat.mono ? 'font-mono' : ''}`}>{stat.value}</span>
            <span className="text-[10px] text-text-secondary/70 truncate">{stat.caption}</span>
          </div>
        ))}
      </div>
    ) : null

  const list =
    lines.length > 0 ? (
      <ul className="list-none m-0 p-0 flex flex-col gap-2">
        {lines.map((line) => {
          const mark = MARK[line.kind ?? 'check']
          return (
            <li key={line.text} className="flex items-center gap-2 text-xs text-text-secondary/85">
              <Icon glyph={mark.glyph} size="sm" tone="inherit" className={`flex-shrink-0 ${mark.tone}`} />
              <span className="min-w-0">{line.text}</span>
            </li>
          )
        })}
      </ul>
    ) : null

  return (
    <Card ground="raised" className={`flex flex-col gap-3 ${className}`.trim()}>
      <div className="flex items-center gap-2 h-5 text-text-secondary">
        <Icon glyph={variant === 'recap' ? CircleCheck : Sparkles} size="md" tone="inherit" className="flex-shrink-0" />
        <Text size="sm" tone="inherit">
          {title}
        </Text>
      </div>
      {variant === 'recap' ? (
        <>
          {list}
          {grid}
        </>
      ) : (
        <>
          {grid}
          {list}
        </>
      )}
    </Card>
  )
}
