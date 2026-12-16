import type { KeyboardEvent } from 'react'
import { Avatar } from './Avatar'
import { Banner } from './Banner'
import { Button } from './Button'
import type { CardAlert } from './cardAlert'
import { ChatMarkdown } from './ChatMarkdown'
import { reviewBodyToMarkdown } from './reviewBodyMarkdown'
import { Icon } from './Icon'
import { Check, CheckCircle2, MessageSquare, Play } from './icons'
import { Input } from './Input'
import { PR_BADGE, type PRTone } from './prTones'
import { Text } from './Text'

/**
 * One review thread, READ rather than scanned: who said it, where, the lines it is about,
 * what was said, the answers, and what can be done about it from here.
 *
 * THE OTHER HALF OF `ReviewThreadLine`, and the two are not one component with a mode. The
 * line is a row in a fold of the pull request card, at every step, and its whole point is
 * that the bodies are absent. This card exists for the ONE step where the bodies are the
 * work: on Review the comments are what the session is about, so they come out of the fold
 * and stand under the current step as cards of their own (#396, board 8). A row that grew
 * an excerpt, a body and three buttons would be a card in a row's clothes.
 *
 * THE MOCKUP'S ORDER, TOP TO BOTTOM, and it is the order a reviewer's note is read in:
 * the person and the place (so the eye knows whose note and which file before reading a
 * word of it), the lines it hangs on, the note, the replies under it indented as replies
 * are everywhere, then the actions. An alert, when a write was refused, closes the card:
 * it is about the button just pressed, and it sits under it.
 *
 * THE EXCERPT IS DRAWN HERE, THE DIFF IS NOT READ HERE. Which lines to show, which one was
 * commented, and whether each is an addition is the app's reading of GitHub's `diffHunk`;
 * this file is handed the lines already cut and marked, and draws them: a gutter of line
 * numbers, the diff's own tints, and an orange edge on the commented line. ORANGE because
 * it is the Review step's tone (see `CurrentStepCard`), and the commented line is the
 * review's mark on the code.
 *
 * THE BODY IS MARKDOWN, through `ChatMarkdown`, because a review comment is markdown and a
 * suggestion block drawn as plain text is a wall of backticks. Its prose is the
 * column's 14px, the size of every row around it. The fenced blocks' copy button takes its words from
 * `ChatCodeCopyContext`, which `ReviewCommentsSection` provides.
 *
 * IT KNOWS NOTHING OF GITHUB. Every string arrives translated, every action is a callback,
 * and "busy" is the caller's word for a write in flight. The card never changes its own
 * state: a reply that GitHub refused leaves the thread exactly as it was, with an alert.
 *
 * AN `li`, like `ReviewThreadLine`: it is always one of a list, and the list is the
 * section's.
 */

/** One line of the excerpt, already cut out of the diff and already marked. */
export interface ReviewCommentExcerptLine {
  /** The line number in the file, for the gutter. Absent on a removed line that has none. */
  number?: number
  /** The line as it is, indentation included: it is drawn `white-space: pre`. */
  text: string
  /** The diff's verdict on the line. `add` and `del` are tinted; `context` is not. */
  kind: 'add' | 'del' | 'context'
  /** The line the comment hangs on: marked with the review's orange on its left edge. */
  commented?: boolean
}

/** An answer in the thread, drawn indented under the note it answers. */
export interface ReviewCommentReply {
  /** React's key. */
  id: string
  author: string
  /** The author's picture. Absent, the avatar draws the login's initial. */
  avatarUrl?: string
  /** When it was written, already formatted and translated: "1 h ago". */
  age?: string
  /** Markdown, like the note itself. */
  body: string
}

/** One action under the note: its words, its click, and whether a write is in flight. */
interface ReviewCommentAction {
  label: string
  onClick: () => void
  /** The write this action started is in flight: a spinner in the button, presses refused. */
  busy?: boolean
}

export interface ReviewCommentCardProps {
  /** Who opened the thread: a login. Also what the initials fallback is taken from. */
  author: string
  /** Their picture. Absent, the avatar draws the login's initial on an accent plate. */
  avatarUrl?: string
  /** When the note was written, already formatted and translated: "2 h ago". */
  age?: string
  /**
   * A word on a tinted capsule after the age: "Blocking". Given only when the data says so
   * (the app derives it from the review's verdict); a card without one is an ordinary note.
   */
  badge?: { label: string; tone: PRTone }
  /** Where the thread hangs: `TestChecklist.tsx:42`, composed by the caller. Pushed right, mono. */
  location?: string
  /**
   * Where `location` leads, on GitHub. Drawn as a real link, so it can be copied and opened in
   * a browser tab; `onOpenLocation`, when given too, takes the click instead.
   */
  locationHref?: string
  /** What opening the location does, when the app has a better answer than a browser. */
  onOpenLocation?: () => void
  /** The lines the thread is about. Absent on a thread GitHub sent no hunk for. */
  excerpt?: ReviewCommentExcerptLine[]
  /** The note, as markdown. */
  body: string
  /** The answers, oldest first. */
  replies?: ReviewCommentReply[]
  /**
   * Settled. The card steps back (the excerpt and the words dim) and a green check follows the
   * author: the same reading as a ticked line, so the eye lands on what is still open.
   */
  resolved?: boolean
  /**
   * What can be done from here. Absent, no row of actions; each one absent, no button.
   * `fix` is the one primary (it hands the thread to the agent); `reply` and `resolve` are
   * the neutral ones beside it.
   */
  actions?: {
    fix?: ReviewCommentAction & { disabled?: boolean }
    reply?: ReviewCommentAction
    resolve?: ReviewCommentAction
  }
  /**
   * The inline reply box, while it is open. CONTROLLED: the draft is the caller's, so it
   * survives the card re-rendering on a refetch. ⌘/Ctrl+Enter sends, Escape cancels.
   */
  composer?: {
    value: string
    placeholder: string
    sendLabel: string
    cancelLabel: string
    /** The reply is being posted: the box and both buttons hold still. */
    busy?: boolean
    onChange: (value: string) => void
    onSend: () => void
    onCancel: () => void
  }
  /** A write GitHub refused, at the bottom of the card. See `cardAlert.ts`. */
  alert?: CardAlert
  /** Margins and placement. Not the ground, the radius or the padding. */
  className?: string
}

/** The diff's tints, as theme tokens: a removed line is red, an added one green. */
const LINE_TINT: Record<ReviewCommentExcerptLine['kind'], string> = {
  add: 'bg-green/10',
  del: 'bg-red/10',
  context: '',
}

/** The commented line's edge: a 2px inset in the Review step's orange, which takes no room. */
const COMMENTED = 'shadow-[inset_2px_0_0_rgb(var(--c-orange))]'

/**
 * The note's prose at 14px, the size of the column's rows. ON THE CHILD, `[&>div]`, because
 * `ChatMarkdown` sets `text-sm` on its own root and a class on the parent would lose to it;
 * a child selector outranks a bare utility.
 */
const PROSE = '[&>div]:text-sm [&>div]:leading-relaxed [&>div]:text-ink min-w-0 break-words'

/** The lines the thread is about: a gutter of numbers, the diff's tints, the commented edge. */
function Excerpt({ lines }: { lines: ReviewCommentExcerptLine[] }) {
  return (
    <div className="rounded-lg bg-surface-sunken py-2 font-mono text-xs leading-5 text-ink/90 overflow-hidden">
      {lines.map((line, index) => (
        <div
          key={index}
          className={`flex ${LINE_TINT[line.kind]} ${line.commented ? COMMENTED : ''}`.trim()}
        >
          <span aria-hidden="true" className="w-10 flex-shrink-0 pr-2 text-right text-icon-muted select-none tabular-nums">
            {line.number ?? ''}
          </span>
          <span className="min-w-0 flex-1 pl-1 pr-2 whitespace-pre overflow-hidden text-ellipsis">{line.text}</span>
        </div>
      ))}
    </div>
  )
}

/** Where the thread hangs, as a link when it leads somewhere and a word when it does not. */
function Location({
  location,
  href,
  onOpen,
}: {
  location: string
  href?: string
  onOpen?: () => void
}) {
  // NOT A `Text`: `Text` pins Cera Pro, and a file and a line number are read in the mono face.
  const face = 'self-start max-w-full truncate text-left font-mono text-[13px]'
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        title={location}
        onClick={
          onOpen
            ? (event) => {
                event.preventDefault()
                onOpen()
              }
            : undefined
        }
        className={`${face} text-blue hover:underline`}
      >
        {location}
      </a>
    )
  }
  if (onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title={location}
        className={`${face} border-none bg-transparent p-0 cursor-pointer text-blue hover:underline`}
      >
        {location}
      </button>
    )
  }
  return (
    <span title={location} className={`${face} text-text-secondary`}>
      {location}
    </span>
  )
}

export function ReviewCommentCard({
  author,
  avatarUrl,
  age,
  badge,
  location,
  locationHref,
  onOpenLocation,
  excerpt,
  body,
  replies,
  resolved = false,
  actions,
  composer,
  alert,
  className = '',
}: ReviewCommentCardProps) {
  // Dimmed as a block rather than word by word: what is settled steps back as one thing.
  const dim = resolved ? 'opacity-60' : ''
  const hasActions = Boolean(actions && (actions.fix || actions.reply || actions.resolve))

  const onComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!composer || composer.busy) return
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      if (composer.value.trim()) composer.onSend()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      composer.onCancel()
    }
  }

  return (
    <li className={`flex flex-col gap-3 rounded-xl bg-ink/5 p-4 ${className}`.trim()}>
      <div className="flex items-center gap-2.5 min-w-0">
        <Avatar src={avatarUrl ?? null} alt="" size="md" fallback="initials" name={author} />
        <div className="min-w-0 flex-1 flex flex-col">
          <div className="flex items-center gap-1.5 min-w-0">
            <Text size="sm" weight="bold" tone="inherit" className={`truncate ${resolved ? 'text-ink/60' : 'text-ink'}`}>
              {author}
            </Text>
            {resolved && <Icon glyph={CheckCircle2} size="sm" tone="inherit" className="flex-shrink-0 text-green" />}
            {age && <span className="flex-shrink-0 text-[13px] text-text-secondary">{age}</span>}
          </div>
          {location && <Location location={location} href={locationHref} onOpen={onOpenLocation} />}
        </div>
        {badge && (
          <span
            className={`flex-shrink-0 inline-flex items-center h-6 px-2 rounded-lg text-xs font-semibold ${PR_BADGE[badge.tone]}`}
          >
            {badge.label}
          </span>
        )}
      </div>

      {excerpt && excerpt.length > 0 && (
        <div className={dim}>
          <Excerpt lines={excerpt} />
        </div>
      )}

      <div className={`${PROSE} ${dim}`.trim()}>
        {/* The HTML bots put in their notes (badges, comments) turned into markdown first. */}
        <ChatMarkdown text={reviewBodyToMarkdown(body)} />
      </div>

      {replies && replies.length > 0 && (
        // On a ground of their own, as GitHub draws a thread's replies: the note reads as the
        // question, the band under it as the conversation it started. A hairline between two
        // replies, so each keeps its author.
        <ul className={`flex flex-col rounded-lg bg-ink/5 px-3 divide-y divide-line-subtle ${dim}`.trim()}>
          {replies.map((reply) => (
            <li key={reply.id} className="flex gap-2.5 min-w-0 py-2.5">
              <Avatar src={reply.avatarUrl ?? null} alt="" size="md" fallback="initials" name={reply.author} />
              <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                <span className="flex items-center gap-1 min-w-0 text-[13px] text-text-secondary">
                  <Text size="sm" weight="bold" tone="inherit" className="truncate text-ink">
                    {reply.author}
                  </Text>
                  {reply.age && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="flex-shrink-0">{reply.age}</span>
                    </>
                  )}
                </span>
                <div className={PROSE}>
                  <ChatMarkdown text={reviewBodyToMarkdown(reply.body)} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {composer && (
        <div className="flex flex-col gap-2">
          <Input
            multiline
            rows={3}
            autoFocus
            value={composer.value}
            placeholder={composer.placeholder}
            disabled={composer.busy}
            onChange={composer.onChange}
            onKeyDown={onComposerKey}
          />
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button size="md" pill tone="neutral" onClick={composer.onCancel} disabled={composer.busy}>
              {composer.cancelLabel}
            </Button>
            <Button
              size="md"
              pill
              tone="accent"
              onClick={composer.onSend}
              busy={composer.busy}
              disabled={!composer.value.trim()}
            >
              {composer.sendLabel}
            </Button>
          </div>
        </div>
      )}

      {hasActions && actions && (
        <div className="flex flex-wrap items-center gap-2">
          {actions.fix && (
            <Button
              size="md"
              pill
              tone="accent"
              icon={Play}
              onClick={actions.fix.onClick}
              busy={actions.fix.busy}
              disabled={actions.fix.disabled}
            >
              {actions.fix.label}
            </Button>
          )}
          {actions.reply && (
            <Button size="md" pill tone="neutral" icon={MessageSquare} onClick={actions.reply.onClick} busy={actions.reply.busy}>
              {actions.reply.label}
            </Button>
          )}
          {actions.resolve && (
            <Button size="md" pill tone="neutral" icon={Check} onClick={actions.resolve.onClick} busy={actions.resolve.busy}>
              {actions.resolve.label}
            </Button>
          )}
        </div>
      )}

      {alert && (
        <Banner
          variant={alert.variant ?? 'danger'}
          icon={alert.icon}
          hint={alert.hint}
          actions={alert.actions}
          layout="stacked"
          bordered
        >
          {alert.message}
        </Banner>
      )}
    </li>
  )
}
