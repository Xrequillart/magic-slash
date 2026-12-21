import { useState } from 'react'
import { ButtonIcon } from './ButtonIcon'
import { Card } from './Card'
import { CardHeading, type CardCollapse } from './CardHeading'
import type { CommitCardCommit, CommitCardProps } from './CommitCard'
import { EmptyState } from './EmptyState'
import { Icon } from './Icon'
import { Check, ChevronDown, Copy, ExternalLink, GitCommitHorizontal } from './icons'
import { Loader } from './Loader'
import { Reveal } from './Reveal'
import type { RowListFold } from './RowList'
import type { StepStatus, StepStatusItem } from './StepStatusList'
import { Text } from './Text'

/**
 * The branch's commits as a card of the coder's column, drawn as a TIMELINE (board C2): one
 * green dot per commit, newest first, threaded by a line, each with its whole message, its
 * age under it, and its hash on the right in a pill that copies it. What is still to come
 * (the push) is the last dot, hollow, and the line that leads to it is grey: not done yet.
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
  /**
   * What the card says before the first commit: "No commit yet". Absent, a card with no
   * commit draws its heading alone. A step still to come (`pending`) is never drawn without
   * a commit above it: there is nothing to push yet.
   */
  empty?: { label: string; hint?: string }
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
  empty,
  className = '',
}: CommitsCardProps) {
  const [more, setMore] = useState(false)
  const steps = commits.length > 0 ? pending ?? [] : []
  const hidden = fold ? Math.max(0, commits.length - fold.shown) : 0
  const shown = hidden > 0 && !more ? commits.slice(0, fold?.shown) : commits
  // One thread through every dot drawn: a line leaves a dot when another dot follows it,
  // green to a commit, grey to a step still to come.
  const rows: Row[] = [
    ...shown.map((commit): Row => ({ kind: 'commit', commit })),
    ...steps.map((step): Row => ({ kind: 'step', step })),
  ]

  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 ${className}`.trim()}>
      <CardHeading icon={GitCommitHorizontal} title={title} note={note} collapse={collapse} />
      {rows.length === 0 && empty && (
        <Reveal open={collapse?.open ?? true}>
          <div className="pt-4">
            <EmptyState icon={GitCommitHorizontal} hint={empty.hint}>
              {empty.label}
            </EmptyState>
          </div>
        </Reveal>
      )}
      {rows.length > 0 && (
        <Reveal open={collapse?.open ?? true}>
          {/* The gap under the heading is INSIDE the fold, so it goes with the list. */}
          <div className="pt-4 flex flex-col gap-3">
            <ol className="list-none m-0 p-0 flex flex-col gap-3">
              {rows.map((row, index) => {
                const next = rows[index + 1]
                const thread = next ? (next.kind === 'commit' ? 'bg-green/40' : 'bg-ink/10') : undefined
                return row.kind === 'commit' ? (
                  <CommitRow
                    key={row.commit.hash}
                    commit={row.commit}
                    thread={thread}
                    copied={copiedHash === row.commit.hash}
                    onCopy={() => onCopyHash(row.commit.hash)}
                    open={open && row.commit.openable ? open : undefined}
                  />
                ) : (
                  <StepRow key={row.step.label} step={row.step} thread={thread} />
                )
              })}
            </ol>
            {fold && hidden > 0 && (
              <button
                type="button"
                onClick={() => setMore(!more)}
                aria-expanded={more}
                className="self-start pl-9 flex items-center gap-2 border-none bg-transparent p-0 cursor-pointer text-text-secondary hover:text-ink transition-colors"
              >
                <Text size="sm" tone="inherit">{more ? fold.lessLabel : fold.label}</Text>
                <Icon
                  glyph={ChevronDown}
                  size="md"
                  tone="inherit"
                  className={`flex-shrink-0 text-icon transition-transform duration-300 motion-reduce:transition-none ${more ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </div>
        </Reveal>
      )}
    </Card>
  )
}

type Row = { kind: 'commit'; commit: CommitCardCommit } | { kind: 'step'; step: StepStatusItem }

/**
 * The rail of one row: its dot, and the line down to the next dot when there is one. Done
 * is a green dot, running a spinner in its place, still to come a hollow one.
 */
function Rail({ thread, dot }: { thread?: string; dot: StepStatus }) {
  return (
    <span className="relative self-stretch w-6 flex justify-center flex-shrink-0">
      {thread && <span className={`absolute top-[14px] -bottom-3 w-0.5 ${thread}`} />}
      {dot === 'done' ? (
        <span className="relative mt-[5px] w-3 h-3 rounded-full bg-green" />
      ) : dot === 'running' ? (
        <span className="relative mt-[2px] flex text-icon"><Loader variant="spin" size="sm" tone="inherit" /></span>
      ) : (
        <span className="relative mt-[5px] w-3 h-3 rounded-full bg-bg border-2 border-icon-muted" />
      )}
    </span>
  )
}

/**
 * One commit of the timeline: its green dot, its message with its age under it, and the hash
 * pill that copies it. Exported for the repository card of a global session, which shows its
 * last commit in the same words. An `<li>`: put it in a list.
 */
export function CommitRow({
  commit,
  thread,
  copied,
  onCopy,
  open,
  dot = 'done',
}: {
  commit: CommitCardCommit
  /** The line down to the next dot. Absent on the last row, or a commit on its own. */
  thread?: string
  /** `pending`: a hollow dot, a commit not yet on origin (the repository card's list). */
  dot?: StepStatus
  copied: boolean
  onCopy: () => void
  open?: NonNullable<CommitCardProps['open']>
}) {
  return (
    <li className="flex gap-3">
      <Rail thread={thread} dot={dot} />
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <Text size="sm" className="leading-snug break-words">{commit.subject}</Text>
        <span className="text-[13px] text-text-secondary">{commit.relativeDate}</span>
      </div>
      <div className="flex items-start gap-1 flex-shrink-0">
        {/* The hash IS the copy button: the thing copied, on its face. */}
        <button
          type="button"
          onClick={onCopy}
          title={commit.copyLabel}
          aria-label={commit.copyLabel}
          className={`h-8 px-2.5 rounded-xl border-none cursor-pointer font-mono text-[13px] flex items-center gap-1.5 transition-colors ${
            copied ? 'bg-green/15 text-green' : 'bg-ink/5 text-text-secondary hover:bg-ink/10 hover:text-ink'
          }`}
        >
          {commit.shortHash}
          <Icon glyph={copied ? Check : Copy} size="sm" tone="inherit" className="flex-shrink-0" />
        </button>
        {open && <ButtonIcon icon={ExternalLink} title={open.label} onClick={() => open.onOpen(commit.hash)} size="lg" />}
      </div>
    </li>
  )
}

/** A step still to come, as the last dot: hollow while it waits, turning while it runs. */
function StepRow({ step, thread }: { step: StepStatusItem; thread?: string }) {
  return (
    <li className="flex gap-3 items-start">
      <Rail thread={thread} dot={step.state} />
      <Text size="sm" tone="inherit" className="flex-1 min-w-0 text-text-secondary">{step.label}</Text>
      {step.detail && <span className="text-[13px] text-text-secondary flex-shrink-0">{step.detail}</span>}
    </li>
  )
}
