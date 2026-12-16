import { CardHeading } from './CardHeading'
import { AlertTriangle, CheckCircle2, Circle, ClipboardCheck, MessageCircleQuestionMark, XCircle } from './icons'
import { Icon } from './Icon'
import { RowList } from './RowList'
import type { IconComponent } from './types'

/**
 * WHAT A PULL REQUEST WAS ASKED TO DO, one line per requirement, in the reviewer's column (#348).
 *
 * READ TWICE. While the review reads, the lines are only what was asked, each with an empty
 * circle. Once the code has been checked, each one carries its mark and why: where it is done,
 * what is missing, or why the code cannot tell.
 *
 * NOTHING TO PRESS, unlike `ToVerifyCard`: these are the review's findings, not the reader's
 * chores. And nothing when empty: no list is not "nothing was asked".
 */

/** How the code answers a requirement. Absent on an item, it has not been checked yet. */
export type RequirementVerdict = 'implemented' | 'partly' | 'missing' | 'unknown'

const PENDING: { icon: IconComponent; mark: string } = { icon: Circle, mark: 'text-icon' }

/** The colour goes to the detail only when there is something left to do. */
const VERDICTS: Record<RequirementVerdict, { icon: IconComponent; mark: string; detail: string }> = {
  implemented: { icon: CheckCircle2, mark: 'text-green', detail: 'text-text-secondary' },
  partly: { icon: AlertTriangle, mark: 'text-orange', detail: 'text-orange' },
  missing: { icon: XCircle, mark: 'text-red', detail: 'text-red' },
  unknown: { icon: MessageCircleQuestionMark, mark: 'text-icon', detail: 'text-text-secondary' },
}

export interface RequirementsCardItem {
  /** What was asked, in one sentence. */
  text: string
  verdict?: RequirementVerdict
  /** Under the sentence: `logger.ts:8`, or what is missing. Not drawn without a verdict. */
  detail?: string
}

export interface RequirementsCardProps {
  /** The card's heading, translated: "What the ticket asks". */
  title: string
  /** At the far end of the heading: "3", then "1 of 3" once checked. */
  value: string
  items: RequirementsCardItem[]
  /** What each mark says, translated, for a reader who cannot see it. */
  markLabels: Record<RequirementVerdict | 'pending', string>
  /** Margins. Not the padding or the hairline that closes the band. */
  className?: string
}

export function RequirementsCard({ title, value, items, markLabels, className = '' }: RequirementsCardProps) {
  if (items.length === 0) return null

  return (
    <section className={`px-4 py-5 flex flex-col gap-4 border-b border-line-subtle ${className}`.trim()}>
      <CardHeading icon={ClipboardCheck} title={title} value={value} />
      <RowList>
        {items.map((item, index) => {
          const verdict = item.verdict && VERDICTS[item.verdict]
          const { icon, mark } = verdict ?? PENDING
          return (
            <li key={index} className="min-h-[44px] px-3 py-2 flex items-center gap-3">
              <span className="relative w-6 flex justify-center flex-shrink-0">
                <Icon glyph={icon} size="md" tone="inherit" className={mark} />
                <span className="sr-only">{markLabels[item.verdict ?? 'pending']}</span>
              </span>
              <span className="min-w-0 flex-1 flex flex-col">
                <span className="text-sm font-medium text-ink leading-snug break-words">{item.text}</span>
                {verdict && item.detail && (
                  <span className={`text-[13px] leading-snug mt-0.5 break-words ${verdict.detail}`}>{item.detail}</span>
                )}
              </span>
            </li>
          )
        })}
      </RowList>
    </section>
  )
}
