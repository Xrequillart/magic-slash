import { Banner } from './Banner'
import type { CardCollapse } from './CardHeading'
import { CollapsibleLine } from './CollapsibleLine'
import { CheckCircle, CheckCircle2, EyeOff, Loader2, MessagesSquare, SendHorizontal, Users } from './icons'
import { PRCardBody, PRCardNote } from './PRCardBody'
import { PRCommentCounts } from './PRCommentCounts'
import { PRStatusRows, type PRStatusRowsProps } from './PRStatusRows'
import { PullRequestCard, type PullRequestCardProps, type PullRequestState } from './PullRequestCard'
import { ReviewThreadLine, type ReviewThreadLineProps } from './ReviewThreadLine'
import { Tally, type TallyCount } from './Tally'
import { UnresolvedThreadList, type UnresolvedThreadListProps } from './UnresolvedThreadList'

/**
 * The pull request an agent is working on, as the sidebar watches it — boards 7 and 8.
 *
 * A VIEW, AND ONLY A VIEW. It used to be the app's own component, polling GitHub, reading
 * the store and typing slash commands into a terminal from inside its JSX. That half stays
 * in the app (`usePRWatchCard`) and answers one question — what does this PR have to say
 * right now — as the plain data below: every string already translated, every number
 * already worded, every click a callback. Which bands apply is decided there; how each
 * band is drawn, and in which order, is decided here.
 *
 * THE ORDER, top to bottom: the watcher-off prompt REPLACES everything else (nothing below
 * would ever move again); otherwise the watch error, the stale note, the status rows (CI,
 * merge, preview, feedback, reviewers), the comments fold with the unresolved threads under
 * it, and the merged line with its one command.
 */

/**
 * Where the pull request stands: the size of the change, which the header carries, then one
 * line per question and one per reviewer (`PRStatusRows`).
 */
export interface PRWatchCardBody {
  diff?: { additions: number; deletions: number }
  /** CI, the merge, the feedback to handle, the preview: whichever the app knows about. */
  rows: PRStatusRowsProps['rows']
  /** Who was asked and what each said. */
  reviewers?: PRStatusRowsProps['reviewers']
}

/** One thread of the comments fold. `id` is the React key. */
export type PRWatchCardThread = Omit<ReviewThreadLineProps, 'className'> & { id: string }

export interface PRWatchCardComments {
  /** "Comments", the line's own word. */
  label: string
  /** "4 comments", already pluralised. */
  total?: string
  /** "2 unresolved", or "2+ unresolved" when the count is a floor. */
  unresolved?: string
  /** The fold. Always starts closed: the count is the answer most of the time. */
  open: boolean
  onToggle: () => void
  /** Where they were left — inline, conversation, review summaries — non-zero buckets only. */
  tally?: TallyCount[]
  /** Who spoke, until the threads themselves have been read. */
  authors?: string
  /** Set while the threads are being read. */
  loadingLabel?: string
  /** The read failed: what happened and how to fix it. */
  error?: { label: string; fix: string }
  /** The threads, once read. */
  threads?: PRWatchCardThread[]
  /** Said when the read came back with nothing to show. */
  emptyLabel?: string
  /**
   * Paste every unresolved thread into the agent's prompt. Only when there is something
   * to send; `disabledTitle` says why it cannot be pressed right now.
   */
  sendAll?: { label: string; disabled?: boolean; disabledTitle?: string; onSend: () => void }
  /** The open threads from the snapshot alone, until the fold has read the real ones. */
  unresolvedList?: Omit<UnresolvedThreadListProps, 'className'>
}

export interface PRWatchCardProps {
  /** GitHub's own state, when one is known. */
  state?: PullRequestState
  /** The PR's title, or "Pull request #N" before the watcher read one. */
  title: string
  /** "#418 · 9 files", in parts. */
  meta?: readonly string[]
  /** Draft, merged or closed. An open PR needs no pill: its mark says it, and the reviewers speak for themselves. */
  badge?: PullRequestCardProps['badge']
  /** Opening it on GitHub: the header's last button. */
  open: PullRequestCardProps['open']
  /** How old the snapshot is and the refresh button. Absent while the watcher is off. */
  footer?: PullRequestCardProps['footer']
  /**
   * The watcher is switched off: this prompt replaces every band below, and carries its
   * own fix.
   */
  watcherOff?: {
    label: string
    hint: string
    enable: { label: string; busy?: boolean; onEnable: () => void }
  }
  /** Why the watcher is blind, and how to fix it. */
  error?: { label: string; fix: string }
  /** "Last read 5 min ago": what is on screen is a memory. */
  staleLabel?: string
  /** The status rows and the diff. Absent when there is nothing to say yet. */
  body?: PRWatchCardBody
  /** The comments line and its fold. Absent when nobody has commented. */
  comments?: PRWatchCardComments
  /** Merged: the one line with a command, closing the ticket out. */
  done?: { label: string; actionLabel: string; onDone: () => void }
  /** The whole card folds under its header: everything but the title and its toolbar. */
  collapse?: CardCollapse
  /** Margins and width. */
  className?: string
}

/**
 * The bulk hand-off control of the comments fold, at the comments' 12px scale.
 *
 * Bespoke rather than a `Button`: it sits INSIDE an already-bordered row, where a second
 * border reads as a box in a box. A base plus a suffix so no Tailwind group overrides
 * itself.
 */
const SEND_BASE =
  'flex items-center rounded-lg bg-transparent border-none cursor-pointer transition-colors ' +
  'text-text-secondary/70 hover:text-ink hover:bg-surface-strong ' +
  'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-text-secondary/70'

const THREADS_SEND = `${SEND_BASE} gap-1 py-1 px-1.5 text-xs font-medium`

function Comments({ comments }: { comments: PRWatchCardComments }) {
  const { threads, sendAll, unresolvedList } = comments
  return (
    /* One band: the fold, and under it the unresolved threads as the watcher left them.
       A wrapper so the card rules one hairline over both rather than one between them. */
    <div>
      <CollapsibleLine
        size="md"
        icon={MessagesSquare}
        tone="blue"
        label={comments.label}
        // Not a box to tick: it reports, it does not gate.
        muted
        detail={
          comments.total || comments.unresolved ? (
            <PRCommentCounts total={comments.total} unresolved={comments.unresolved} />
          ) : undefined
        }
        toggle={{ open: comments.open, onToggle: comments.onToggle }}
      >
        <div className="space-y-1">
          {comments.tally && comments.tally.length > 0 && <Tally size="md" counts={comments.tally} />}
          {comments.authors && (
            <div className="flex items-start gap-1.5 text-xs text-text-secondary/70">
              <Users className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-icon" />
              <span className="min-w-0">{comments.authors}</span>
            </div>
          )}
          {comments.loadingLabel && (
            <div className="flex items-center gap-1.5 text-xs text-icon">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {comments.loadingLabel}
            </div>
          )}
          {comments.error && (
            <div className="text-xs text-red">
              {comments.error.label}
              <span className="block text-text-secondary/70">{comments.error.fix}</span>
            </div>
          )}
          {threads && threads.length > 0 && (
            <ul className="space-y-1 pt-1">
              {threads.map(({ id, ...thread }) => (
                <ReviewThreadLine key={id} {...thread} />
              ))}
            </ul>
          )}
          {/* In the children, beside the list, and not in `detail`: `detail` renders
              inside the fold's header button, and a button in a button would also fold
              the list away under the paste. */}
          {sendAll && (
            <div className="flex pt-1">
              <button
                type="button"
                onClick={sendAll.onSend}
                disabled={sendAll.disabled}
                // No tooltip while it works — the label is on screen. The disabled reason
                // is not, which is what a tooltip is for.
                title={sendAll.disabled ? sendAll.disabledTitle : undefined}
                className={THREADS_SEND}
              >
                <SendHorizontal className="w-3.5 h-3.5" />
                {sendAll.label}
              </button>
            </div>
          )}
          {comments.emptyLabel && (
            <div className="text-xs text-text-secondary/50">{comments.emptyLabel}</div>
          )}
        </div>
      </CollapsibleLine>
      {unresolvedList && <UnresolvedThreadList {...unresolvedList} />}
    </div>
  )
}

export function PRWatchCard({
  state,
  title,
  meta,
  badge,
  open,
  footer,
  watcherOff,
  error,
  staleLabel,
  body,
  comments,
  done,
  collapse,
  className,
}: PRWatchCardProps) {
  return (
    <PullRequestCard
      /* The boards' own section — the card surface, 16px of padding, air between the
         parts rather than rules. */
      surface="raised"
      state={state}
      title={title}
      meta={meta}
      diff={watcherOff ? undefined : body?.diff}
      badge={badge}
      open={open}
      footer={watcherOff ? undefined : footer}
      collapse={collapse}
      className={className}
    >
      {watcherOff ? (
        /* `accent` and not a severity: nothing has gone wrong, the reader switched the
           watcher off and can switch it back on. `EyeOff` because the mode is "not
           looking". */
        <Banner
          variant="accent"
          layout="inset"
          icon={EyeOff}
          hint={watcherOff.hint}
          actions={[
            {
              label: watcherOff.enable.label,
              onClick: watcherOff.enable.onEnable,
              busy: watcherOff.enable.busy,
              primary: true,
            },
          ]}
        >
          {watcherOff.label}
        </Banner>
      ) : (
        /* A fragment and not a band: each row is a child of the card, and the card's own
           hairline draws every separator there is. Every line gates itself. */
        <>
          {/* Above the verdict on purpose: a stale verdict is worth less than the reason
              it is stale. The fix goes in the hint, the one thing an `inset` band wraps. */}
          {error && (
            <Banner variant="danger" layout="inset" hint={error.fix}>
              {error.label}
            </Banner>
          )}

          {staleLabel && <PRCardNote label={staleLabel} />}

          {body && (body.rows.length > 0 || (body.reviewers?.reviewers.length ?? 0) > 0) && (
            <PRCardBody>
              <PRStatusRows rows={body.rows} reviewers={body.reviewers} />
            </PRCardBody>
          )}

          {comments && <Comments comments={comments} />}

          {done && (
            <CollapsibleLine
              size="md"
              // Ticked box, merge colour: the shape says the work is done, the purple keeps
              // GitHub's association the header badge already uses.
              icon={CheckCircle2}
              tone="purple"
              label={done.label}
              muted
              detail={(
                <button
                  type="button"
                  onClick={done.onDone}
                  className="flex h-7 items-center gap-1.5 px-2.5 bg-green/10 hover:bg-green/20 rounded-lg text-green text-xs font-medium transition-colors"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  {done.actionLabel}
                </button>
              )}
            />
          )}
        </>
      )}
    </PullRequestCard>
  )
}
