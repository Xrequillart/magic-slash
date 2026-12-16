import { useState, type ReactNode } from 'react'
import { ChevronDown } from './icons'
import { Icon } from './Icon'
import { Reveal } from './Reveal'
import { Text } from './Text'

/**
 * The column's list: one plate, a hairline between rows, and the rows past `shown` folded
 * under a last line that says how many there are. `ChangesCard`, `CommitsCard`,
 * `PlanCard`, `StepStatusList` and `TicketSummaryCard` draw their rows in it.
 *
 * A CONTAINER, so it takes `children`: one `<li>` per row, already keyed.
 */
export interface RowListFold {
  /** How many rows stay out. */
  shown: number
  /** "4 more files". Translated. */
  label: string
  /** The same line once open: "Show fewer". */
  lessLabel: string
}

export interface RowListProps {
  children: ReactNode[]
  /** Absent, or with nothing past `shown`, every row is drawn and there is no last line. */
  fold?: RowListFold
  /** Rows after the folded ones, always drawn: what is still to come. Each an `<li>`, keyed. */
  tail?: ReactNode[]
}

const RULED = 'list-none m-0 p-0 divide-y divide-line-subtle'

export function RowList({ children, fold, tail }: RowListProps) {
  const [open, setOpen] = useState(false)
  const hidden = fold ? children.slice(fold.shown) : []
  const rows = hidden.length > 0 ? children.slice(0, fold?.shown) : children

  return (
    <ul className={`rounded-xl bg-ink/5 overflow-hidden ${RULED}`}>
      {rows}
      {fold && hidden.length > 0 && (
        <li>
          <Reveal open={open}>
            <ul className={`${RULED} border-b border-line-subtle`}>{hidden}</ul>
          </Reveal>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="w-full min-h-[44px] flex items-center gap-3 px-3 border-none bg-transparent cursor-pointer text-left text-text-secondary hover:bg-ink/5 hover:text-ink transition-colors"
          >
            <Text size="sm" tone="inherit">{open ? fold.lessLabel : fold.label}</Text>
            <Icon
              glyph={ChevronDown}
              size="md"
              tone="inherit"
              className={`ml-auto flex-shrink-0 text-icon transition-transform duration-300 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </li>
      )}
      {tail}
    </ul>
  )
}
