import { Circle, CircleCheck, Loader2 } from './icons'
import { Icon } from './Icon'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * A short list of steps, each done, under way or still ahead: the rows of the stage-driven
 * column's step cards (#395). Prep's setup checklist, the plan as a to-do while the agent
 * codes, and the "Push to origin" still to come under the commits being written.
 *
 * ONE ROW, THREE MARKS, read the same everywhere: a green tick for what is behind, a turning
 * arc for the one under way, an empty ring for what is ahead. The mark carries the state, so
 * a reader scanning the list never has to read a word to see how far it got.
 *
 * NOT `CheckList`. That one lists CI checks in GitHub's four states, with durations and a
 * failed mark; these steps cannot fail on their own, and a red cross here would be a claim
 * nobody made. Not `ToVerifyCard` either: nobody ticks these rows, the agent's progress does.
 *
 * TWO READINGS, by `highlight`. Off, every row stands at the same ink (Prep's checklist: a
 * list of facts, ticked as they become true). On, the list reads as a to-do: what is done
 * dims, the step under way is lifted onto a plate of its own, and what is ahead is quieter
 * still (the Code board's plan).
 */

export type StepStatus = 'done' | 'running' | 'pending'

export interface StepStatusItem {
  /** The step, as the reader should read it. Already translated. */
  label: string
  state: StepStatus
  /** A figure at the end of the row, in the mono face: an elapsed time ("0:38"). */
  detail?: string
}

export interface StepStatusListProps {
  items: StepStatusItem[]
  /** Read as a to-do: dim what is done, lift the running step onto a plate. */
  highlight?: boolean
  className?: string
}

/** The mark and its colour, per state. Literals, so Tailwind sees every class. */
const STEP_STATUS_MARK: Record<StepStatus, { icon: IconComponent; ink: string; spin?: boolean }> = {
  done: { icon: CircleCheck, ink: 'text-green' },
  running: { icon: Loader2, ink: 'text-accent', spin: true },
  pending: { icon: Circle, ink: 'text-text-secondary/40' },
}

/** The row's ink in a to-do: what is behind dims, what is ahead dims further. */
const TODO_INK: Record<StepStatus, string> = {
  done: 'text-text-secondary/70',
  running: 'text-ink',
  pending: 'text-text-secondary/50',
}

export function StepStatusList({ items, highlight = false, className = '' }: StepStatusListProps) {
  if (items.length === 0) return null
  return (
    <ul className={`list-none m-0 p-0 flex flex-col gap-2 ${className}`.trim()}>
      {items.map((item, index) => {
        const mark = STEP_STATUS_MARK[item.state]
        const lifted = highlight && item.state === 'running'
        const ink = highlight ? TODO_INK[item.state] : 'text-text-secondary/85'
        return (
          <li
            key={`${index}:${item.label}`}
            className={`flex items-center gap-2 min-w-0 ${ink} ${lifted ? '-mx-2 px-2 py-1.5 rounded-lg bg-ink/5' : ''}`.trim()}
          >
            <Icon
              glyph={mark.icon}
              size="sm"
              tone="inherit"
              className={`flex-shrink-0 ${mark.ink} ${mark.spin ? 'animate-spin' : ''}`.trim()}
            />
            <Text size="xs" tone="inherit" className="min-w-0 truncate" title={item.label}>
              {item.label}
            </Text>
            {item.detail && (
              // Mono, and a plain span: `Text` names the sans face outright.
              <span className="ml-auto flex-shrink-0 font-mono text-[11px] text-text-secondary/60">{item.detail}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
