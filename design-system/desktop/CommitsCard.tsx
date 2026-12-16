import { ButtonIcon } from './ButtonIcon'
import { Card } from './Card'
import { CardHeading, type CardCollapse } from './CardHeading'
import type { CommitCardCommit, CommitCardProps } from './CommitCard'
import { Check, Copy, ExternalLink, GitCommitHorizontal } from './icons'
import { Reveal } from './Reveal'
import { RowList, type RowListFold } from './RowList'
import { StepStatusRow, type StepStatusItem } from './StepStatusList'
import { Text } from './Text'

/**
 * The branch's commits as a card of the coder's column: one line per commit, its whole
 * message, then its hash and its age. What is still to come (the push) is a line like the
 * others, at the end.
 *
 * `CommitCard` is the same list as a small panel with its rail, INSIDE a repository card.
 */
export interface CommitsCardProps {
  /** The heading, counted and translated: "3 commits". */
  title: string
  /** After it, stepped back: "pushed to origin". */
  note?: string
  /** Newest first, all of them: `fold` decides how many stay out. */
  commits: CommitCardCommit[]
  fold?: RowListFold
  /** The steps after the commits: "Push to origin". */
  pending?: StepStatusItem[]
  copiedHash?: string | null
  onCopyHash: (hash: string) => void
  /** Opens a commit on its host. Drawn only on the commits that are `openable`. */
  open?: CommitCardProps['open']
  /**
   * Folds the list under the heading, which keeps the count and the note. Controlled, as in
   * `ToVerifyCard`. Absent, no chevron and the list is always out.
   */
  collapse?: CardCollapse
  /** Margins and placement, and the column's band. */
  className?: string
}

export function CommitsCard({
  title,
  note,
  commits,
  fold,
  pending,
  copiedHash,
  onCopyHash,
  open,
  collapse,
  className = '',
}: CommitsCardProps) {
  const steps = (pending ?? []).map((step) => <StepStatusRow key={step.label} item={step} />)

  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 ${className}`.trim()}>
      <CardHeading icon={GitCommitHorizontal} title={title} note={note} collapse={collapse} />
      {(commits.length > 0 || steps.length > 0) && (
        <Reveal open={collapse?.open ?? true}>
          {/* The gap under the heading is INSIDE the fold, so it goes with the list. */}
          <div className="pt-4">
            <RowList fold={fold} tail={steps}>
              {commits.map((commit) => {
                const copied = copiedHash === commit.hash
                return (
                  <li key={commit.hash} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <Text size="sm" className="leading-snug break-words">{commit.subject}</Text>
                      <span className="text-[13px] text-text-secondary">
                        <span className="font-mono">{commit.shortHash}</span> · {commit.relativeDate}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <ButtonIcon
                        icon={copied ? Check : Copy}
                        tone={copied ? 'success' : 'neutral'}
                        title={commit.copyLabel}
                        onClick={() => onCopyHash(commit.hash)}
                        size="lg"
                      />
                      {open && commit.openable && (
                        <ButtonIcon icon={ExternalLink} title={open.label} onClick={() => open.onOpen(commit.hash)} size="lg" />
                      )}
                    </div>
                  </li>
                )
              })}
            </RowList>
          </div>
        </Reveal>
      )}
    </Card>
  )
}
