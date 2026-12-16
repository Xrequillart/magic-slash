import { Circle, CircleCheck, Loader2 } from './icons'
import { Icon } from './Icon'
import { RowList } from './RowList'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * A short list of steps, each done, under way or still ahead: the rows of the stage-driven
 * column's step cards (#395), in `RowList`. Prep's setup checklist, the plan as a to-do while
 * the agent codes, and (one row, `StepStatusRow`) the "Push to origin" still to come under
 * the commits being written.
 *
 * ONE ROW, THREE MARKS, read the same everywhere: a green tick for what is behind, a turning
 * arc for the one under way, an empty ring for what is ahead. The mark carries the state, so
 * a reader scanning the list never has to read a word to see how far it got.
 *
 * NOT `CheckList`. That one lists CI checks in GitHub's four states, with durations and a
 * failed mark; these steps cannot fail on their own, and a red cross here would be a claim
 * nobody made. Not `ToVerifyCard` either: nobody ticks these rows, the agent's progress does.
 *
 * TWO READINGS, by `highlight`. Off, every row stands at the same ink (a list of facts,
 * ticked as they become true). On, the list reads as a to-do: what is done is struck through,
 * the step under way stands on a lighter ground, and what is ahead is quieter.
 */

export type StepStatus = 'done' | 'running' | 'pending'

export interface StepStatusItem {
  /** The step, as the reader should read it. Already translated. */
  label: string
  state: StepStatus
  /** A word or a figure at the end of the row: "Next", an elapsed time ("0:38"). */
  detail?: string
}

export interface StepStatusListProps {
  items: StepStatusItem[]
  /** Read as a to-do: strike what is done, lift the running step. */
  highlight?: boolean
}

/** The mark and its colour, per state. Literals, so Tailwind sees every class. */
const STEP_STATUS_MARK: Record<StepStatus, { icon: IconComponent; ink: string; spin?: boolean }> = {
  done: { icon: CircleCheck, ink: 'text-green' },
  running: { icon: Loader2, ink: 'text-accent', spin: true },
  pending: { icon: Circle, ink: 'text-text-secondary/40' },
}

/** The row's ink in a to-do: what is behind is struck through, as in `ToVerifyCard`. */
const TODO_INK: Record<StepStatus, string> = {
  done: 'text-text-secondary line-through',
  running: 'text-ink',
  pending: 'text-text-secondary',
}

/**
 * One step as a line of `RowList`: the cards' own row, 44px and 14px text, beside the files
 * and the commits. The push still to come under the commits is one, on its own.
 */
export function StepStatusRow({ item, highlight = false }: { item: StepStatusItem; highlight?: boolean }) {
  const mark = STEP_STATUS_MARK[item.state]
  const ink = highlight ? TODO_INK[item.state] : 'text-ink'
  return (
    <li className={`min-h-[44px] flex items-center gap-3 px-3 py-2 ${highlight && item.state === 'running' ? 'bg-ink/5' : ''}`.trim()}>
      <span className="w-6 flex-shrink-0 flex justify-center">
        <Icon
          glyph={mark.icon}
          size="md"
          tone="inherit"
          className={`${mark.ink} ${mark.spin ? 'animate-spin' : ''}`.trim()}
        />
      </span>
      <Text size="sm" tone="inherit" className={`min-w-0 leading-snug break-words ${ink}`}>{item.label}</Text>
      {item.detail && <Text size="sm" tone="secondary" className="ml-auto flex-shrink-0">{item.detail}</Text>}
    </li>
  )
}

export function StepStatusList({ items, highlight = false }: StepStatusListProps) {
  if (items.length === 0) return null
  return (
    <RowList>
      {items.map((item, index) => (
        <StepStatusRow key={`${index}:${item.label}`} item={item} highlight={highlight} />
      ))}
    </RowList>
  )
}
