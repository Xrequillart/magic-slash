import { ButtonIcon } from './ButtonIcon'
import { Card } from './Card'
import { CardHeading } from './CardHeading'
import type { CommitCardCommit, CommitCardProps } from './CommitCard'
import { Check, Circle, CircleCheck, Copy, ExternalLink, GitCommitHorizontal, Loader2 } from './icons'
import { Icon } from './Icon'
import { RowList, type RowListFold } from './RowList'
import type { StepStatus, StepStatusItem } from './StepStatusList'
import { Text } from './Text'
import type { IconComponent } from './types'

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
  /** Margins and placement, and the column's band. */
  className?: string
}

const STEP: Record<StepStatus, { icon: IconComponent; ink: string }> = {
  done: { icon: CircleCheck, ink: 'text-green' },
  running: { icon: Loader2, ink: 'text-accent animate-spin' },
  pending: { icon: Circle, ink: 'text-icon-muted' },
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
  className = '',
}: CommitsCardProps) {
  const steps = (pending ?? []).map((step) => (
    <li key={step.label} className="min-h-[44px] flex items-center gap-3 px-3 py-2">
      <span className="w-6 flex-shrink-0 flex justify-center">
        <Icon glyph={STEP[step.state].icon} size="md" tone="inherit" className={STEP[step.state].ink} />
      </span>
      <Text size="sm">{step.label}</Text>
      {step.detail && <Text size="sm" tone="secondary" className="ml-auto flex-shrink-0">{step.detail}</Text>}
    </li>
  ))

  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <CardHeading icon={GitCommitHorizontal} title={title} note={note} />
      {(commits.length > 0 || steps.length > 0) && (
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
      )}
    </Card>
  )
}
