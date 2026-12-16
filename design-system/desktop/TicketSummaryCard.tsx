import { Card } from './Card'
import { CardHeading } from './CardHeading'
import { Icon } from './Icon'
import { CircleCheck, GitMerge, Sparkles } from './icons'
import { RowList } from './RowList'
import { Text } from './Text'

/**
 * A finished ticket, told in a few figures and a few lines — the content of the last two
 * steps.
 *
 * TWO READINGS, ONE CARD. `brief` is the Merged board's "Ticket at a glance": the figures
 * first (how long, how many review rounds, how big, how much you tested), then
 * the lines that say how it got merged. `recap` is the Done board's "What was done": the lines
 * first, because once everything is closed the reader wants to see that each loose end was
 * tied, then the figures for the record.
 *
 * The other cards' heading and list (`CardHeading`, `RowList`), and the figures as plates on the
 * same ground. They share one line, whatever their number, so a missing one leaves no hole;
 * four make two lines of two.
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
  /** Which reading — see the header. Decides the mark and the order. */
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

/** Literals, so Tailwind sees every class. */
const COLUMNS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

export function TicketSummaryCard({ variant, title, stats, lines, className = '' }: TicketSummaryCardProps) {
  const grid =
    stats.length > 0 ? (
      <div className={`grid gap-2 ${COLUMNS[stats.length] ?? 'grid-cols-2'}`}>
        {stats.map((stat) => (
          <div key={stat.caption} className="rounded-xl bg-ink/5 px-3 py-3 flex flex-col gap-0.5 min-w-0">
            <span className={`text-base leading-snug font-bold text-ink truncate ${stat.mono ? 'font-mono' : ''}`.trim()}>{stat.value}</span>
            <span className="text-[13px] leading-snug text-text-secondary break-words">{stat.caption}</span>
          </div>
        ))}
      </div>
    ) : null

  const list =
    lines.length > 0 ? (
      <RowList>
        {lines.map((line) => {
          const mark = MARK[line.kind ?? 'check']
          return (
            <li key={line.text} className="min-h-[44px] flex items-center gap-3 px-3 py-2">
              <span className="w-6 flex-shrink-0 flex justify-center">
                <Icon glyph={mark.glyph} size="md" tone="inherit" className={mark.tone} />
              </span>
              <Text size="sm" className="min-w-0 leading-snug break-words">{line.text}</Text>
            </li>
          )
        })}
      </RowList>
    ) : null

  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <CardHeading icon={variant === 'recap' ? CircleCheck : Sparkles} title={title} />
      {variant === 'recap' ? list : grid}
      {variant === 'recap' ? grid : list}
    </Card>
  )
}
