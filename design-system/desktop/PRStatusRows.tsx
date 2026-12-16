import { useState } from 'react'
import { CheckList, type CheckListEntry } from './CheckList'
import { ChevronDown, ExternalLink } from './icons'
import { Icon } from './Icon'
import { PR_MARK, type PRTone } from './prTones'
import { ReviewerAvatar, type ReviewerVerdict, type ReviewerVerdictEntry } from './ReviewerAvatar'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * Where a pull request stands, ONE LINE PER QUESTION: does CI pass, does it merge, is there
 * feedback to handle, then one line per reviewer and what they said.
 *
 * Every line has the same three places, the full width of the column: a mark, a name, and
 * the answer at the end. It replaces the tiles, the line of facts and the 160px reviewer
 * column, which read as three layouts side by side in a narrow sidebar.
 *
 * COLOUR MEANS SOMETHING TO DO. An answer that is fine stays grey, its mark alone is green;
 * red and orange are kept for what is broken and what is waiting on the reader.
 */

/** The marks' tones, plus the orange the Review step wears for feedback to handle. */
export type PRStatusTone = PRTone | 'orange'

const MARKS: Record<PRStatusTone, string> = { ...PR_MARK, orange: 'text-orange' }

/** The verdict at the end of a reviewer's line. Nothing said yet is not a colour. */
const VERDICTS: Record<ReviewerVerdict, string> = {
  approved: 'text-green',
  changes_requested: 'text-orange',
  commented: 'text-blue',
  pending: 'text-text-secondary',
}

export interface PRStatusRow {
  /** The row's identity: "ci", "merge". */
  id: string
  icon: IconComponent
  tone: PRStatusTone
  /** The mark turns: a run still going, a deployment under way. */
  spin?: boolean
  /** The question, already translated: "CI", "Merge". */
  label: string
  /** The answer, already translated: "3 checks passed", "No conflicts". */
  value?: string
  /** The answer calls for something: it takes the mark's own colour. */
  alert?: boolean
  /** The row opens something outside the app. */
  onOpen?: () => void
  /** A native tooltip. */
  title?: string
  /** The checks behind the answer, folded under the row. */
  checks?: {
    entries: CheckListEntry[]
    /** What a capped list left out, already translated. */
    more?: string
    /**
     * Unfolded until the reader says otherwise: a run in progress or in failure is worth its
     * detail, a green one is not. It follows the run, so a run that turns green folds itself.
     */
    open: boolean
  }
}

export interface PRStatusRowsProps {
  rows: readonly PRStatusRow[]
  /** One line each, in the caller's order, with the word for each verdict, translated. */
  reviewers?: { reviewers: readonly ReviewerVerdictEntry[]; labels: Record<ReviewerVerdict, string> }
  /** Margins and placement. */
  className?: string
}

/** Spread rather than written: React 18 does not type `inert`. */
const SHUT = { inert: '' } as object

const LINE = 'w-full min-h-[44px] flex items-center gap-3 px-3 py-2 text-left'

function StatusRow({ row }: { row: PRStatusRow }) {
  // The reader's own choice, and nothing until they make one.
  const [chosen, setChosen] = useState<boolean>()
  const checks = row.checks && row.checks.entries.length > 0 ? row.checks : undefined
  const open = checks ? (chosen ?? checks.open) : false

  const content = (
    <>
      <span className="w-6 flex-shrink-0 flex justify-center">
        <Icon
          glyph={row.icon}
          size="md"
          tone="inherit"
          className={`${MARKS[row.tone]} ${row.spin ? 'animate-spin' : ''}`.trim()}
        />
      </span>
      <Text size="sm" weight="medium" tone="inherit" className="text-ink flex-shrink-0">{row.label}</Text>
      {row.value && (
        <Text
          size="sm"
          tone="inherit"
          title={row.value}
          className={`ml-auto min-w-0 truncate tabular-nums ${row.alert ? MARKS[row.tone] : 'text-text-secondary'}`}
        >
          {row.value}
        </Text>
      )}
      {checks && (
        <Icon
          glyph={ChevronDown}
          size="md"
          tone="inherit"
          className={`flex-shrink-0 text-icon transition-transform duration-300 motion-reduce:transition-none ${row.value ? '' : 'ml-auto'} ${open ? 'rotate-180' : ''}`}
        />
      )}
      {!checks && row.onOpen && (
        <Icon glyph={ExternalLink} size="md" tone="inherit" className={`flex-shrink-0 text-icon ${row.value ? '' : 'ml-auto'}`} />
      )}
    </>
  )

  const onClick = checks ? () => setChosen(!open) : row.onOpen
  return (
    <li title={row.title}>
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-expanded={checks ? open : undefined}
          className={`${LINE} border-none bg-transparent cursor-pointer hover:bg-ink/5 transition-colors`}
        >
          {content}
        </button>
      ) : (
        <div className={LINE}>{content}</div>
      )}
      {/* The same reveal as `CommitCard`: the track goes from 0fr to 1fr, so the fold opens to
          its own height without measuring it. The list stays mounted, hence `inert` while it
          is shut. 17px puts the checks' 14px marks on the axis of the row's own. */}
      {checks && (
        <div
          aria-hidden={!open}
          {...(open ? {} : SHUT)}
          className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
            open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div
            className={`min-h-0 overflow-hidden transition-opacity duration-200 ease-out motion-reduce:transition-none ${
              open ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <CheckList size="lg" checks={checks.entries} more={checks.more} className="pl-[17px] pr-3 pt-2 pb-3" />
          </div>
        </div>
      )}
    </li>
  )
}

export function PRStatusRows({ rows, reviewers, className = '' }: PRStatusRowsProps) {
  const people = reviewers?.reviewers ?? []
  if (rows.length === 0 && people.length === 0) return null

  return (
    <ul className={`rounded-xl bg-ink/5 overflow-hidden divide-y divide-line-subtle ${className}`.trim()}>
      {rows.map((row) => (
        <StatusRow key={row.id} row={row} />
      ))}
      {people.map((reviewer) => (
        <li key={reviewer.login} className={LINE}>
          <ReviewerAvatar reviewer={reviewer} />
          <Text size="sm" weight="medium" tone="inherit" className="min-w-0 truncate text-ink" title={reviewer.login}>
            {reviewer.login}
          </Text>
          <Text size="sm" tone="inherit" className={`ml-auto flex-shrink-0 ${VERDICTS[reviewer.verdict]}`}>
            {reviewers?.labels[reviewer.verdict] ?? ''}
          </Text>
        </li>
      ))}
    </ul>
  )
}
