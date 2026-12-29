import { useInsertionEffect, useRef } from 'react'
import { Card } from './Card'
import { CardHeading, type CardCollapse } from './CardHeading'
import { Button } from './Button'
import { CopyButton } from './CopyButton'
import { Icon } from './Icon'
import { ArrowUp, Check, ChevronDown, ListChecks, X } from './icons'
import { Input } from './Input'
import { Reveal } from './Reveal'
import { Text } from './Text'

/**
 * WHAT THE AGENT COULD NOT CHECK ITSELF, handed to the person who can: a short list of
 * points to test by hand. A point opens on how to test it and asks one question, does it work.
 *
 * ── TWO ANSWERS ─────────────────────────────────────────────────────────────────────
 *
 * « It works » ticks the point. « It does not work » swaps the two buttons for a field,
 * so there is one thing to do at a time: say what goes wrong and send it to the agent, or
 * cancel, which brings the buttons back and keeps the text.
 *
 * THE ROUND MARK IS A SIGN, NOT A CONTROL: empty, ticked, or crossed while a problem is
 * open. The row is the button, so the whole of it opens the point.
 *
 * ── A CHECK THAT TAKES A COMMAND SHOWS IT ───────────────────────────────────────────
 *
 * When the agent gave the command to run (a shell line, a SQL query, a curl), it sits in
 * the open point in a code block with a copy button, so the check is one paste away.
 *
 * ── NOTHING IS STATE HERE ───────────────────────────────────────────────────────────
 *
 * The answers, the open point and the text being written all come in, and the caller keeps
 * them: per agent, so switching sessions neither loses a draft nor shows it on another one.
 * Without `answer` the points open but take no answer: a showcase or a past agent.
 *
 * NOTHING WHEN EMPTY. A card saying "nothing to test" would be a claim the agent never
 * made; no list means the card is not there at all.
 */

export interface ToVerifyCardItem {
  /** The point to test, as the agent wrote it. */
  text: string
  /** What the check takes — « Visual rendering », « Real account, 2 machines »… */
  kind: string
  /** How to check it, in a sentence or two. */
  how?: string
  /** What to run for this check, when it takes one. Drawn as a copyable code block. */
  command?: string
  checked: boolean
  /** What the person reported: with the agent (`fixing`), then theirs to test again (`retest`). */
  problem?: { text: string; state: 'fixing' | 'retest' }
}

/** The card's words, already translated. */
export interface ToVerifyLabels {
  works: string
  broken: string
  /** On a ticked point, in place of `works`: takes the tick back. */
  reopen: string
  placeholder: string
  cancel: string
  send: string
  /** Under a point whose problem is with the agent, then once it has answered. */
  fixing: string
  retest: string
}

/** The answer to the open point: what it says, and what each press does. */
export interface ToVerifyAnswer {
  /** The field is out, in place of the two buttons. */
  reporting: boolean
  draft: string
  onReporting: (reporting: boolean) => void
  onDraft: (draft: string) => void
  onToggle: (index: number, checked: boolean) => void
  onSend: (index: number) => void
  /** On its way to the agent. */
  sending?: boolean
  /** Why nothing can be sent right now, as the button's tooltip. */
  locked?: string
}

export interface ToVerifyCardProps {
  /** The card's heading — « To test by you ». */
  title: string
  /** One line under the heading saying where these points came from and where they go. */
  helper: string
  /** At the far end of the heading: "1 of 4", or the open problems. Absent, "1 / 4". */
  progress?: string
  items: ToVerifyCardItem[]
  labels: ToVerifyLabels
  /** The point that is open, one at a time, and the press that opens or shuts one. */
  openIndex?: number
  onOpen?: (index: number) => void
  /** Absent, the points are read-only. */
  answer?: ToVerifyAnswer
  /** The copy button's tooltip, at rest and for the two seconds after. Already translated. */
  copyLabels?: { copy: string; copied: string }
  /**
   * Folds the list under the heading, which keeps the title and the count. Controlled: the
   * caller remembers it, per agent. Absent, no chevron and the list is always out.
   */
  collapse?: CardCollapse
  className?: string
}

export function ToVerifyCard({
  title,
  helper,
  progress,
  items,
  labels,
  openIndex,
  onOpen,
  answer,
  copyLabels = { copy: 'Copy', copied: 'Copied' },
  collapse,
  className = '',
}: ToVerifyCardProps) {
  useCheckStyles()
  if (items.length === 0) return null

  const checkedCount = items.filter((item) => item.checked).length
  const tone = items.some((item) => item.problem) ? 'orange' : checkedCount === items.length ? 'green' : 'neutral'

  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 ${className}`.trim()}>
      <CardHeading
        icon={ListChecks}
        title={title}
        value={progress ?? `${checkedCount} / ${items.length}`}
        tone={tone}
        collapse={collapse}
      />
      {/* The gap under the heading is INSIDE the fold, so it goes with the list. */}
      <Reveal open={collapse?.open ?? true}>
        <div className="pt-4 flex flex-col gap-4">
          <ul className="list-none m-0 p-0 rounded-xl bg-ink/5 overflow-hidden divide-y divide-line-subtle">
            {items.map((item, index) => (
              <Point
                key={index}
                item={item}
                open={openIndex === index}
                onOpen={onOpen && (() => onOpen(index))}
                index={index}
                labels={labels}
                answer={answer}
                copyLabels={copyLabels}
              />
            ))}
          </ul>
          <p className="m-0 text-[13px] leading-relaxed text-text-secondary pl-9">{helper}</p>
        </div>
      </Reveal>
    </Card>
  )
}

function Point({ item, index, open, onOpen, labels, answer, copyLabels }: {
  item: ToVerifyCardItem
  index: number
  open: boolean
  onOpen?: () => void
  labels: ToVerifyLabels
  answer?: ToVerifyAnswer
  copyLabels: { copy: string; copied: string }
}) {
  const { problem } = item
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        aria-expanded={open}
        className="group flex w-full items-start gap-3 border-none bg-transparent px-3 py-3 text-left enabled:cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50"
      >
        <RoundMark checked={item.checked} problem={problem?.state} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <Text
            size="sm"
            tone="inherit"
            className={`min-w-0 break-words leading-snug transition-colors duration-200 ${item.checked ? 'text-text-secondary line-through' : 'text-ink'}`}
          >
            {item.text}
          </Text>
          {problem && <span className="text-[13px] text-orange">{labels[problem.state]}</span>}
        </span>
        {onOpen && (
          <Icon
            glyph={ChevronDown}
            size="sm"
            tone="inherit"
            className={`mt-0.5 flex-shrink-0 text-icon transition-transform duration-300 group-hover:text-ink motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>
      <Reveal open={open}>
        <div className="flex flex-col gap-2 pb-3 pl-12 pr-3">
          {item.kind && <span className="text-[13px] text-text-secondary">{item.kind}</span>}
          {item.how && <p className="m-0 whitespace-pre-line break-words text-[13px] leading-relaxed text-text-secondary">{item.how}</p>}
          {item.command && <CommandBlock command={item.command} labels={copyLabels} />}
          {problem && <p className="m-0 whitespace-pre-line break-words text-[13px] leading-relaxed text-ink">{problem.text}</p>}
          {/* Only on the open point: the field takes the focus as it appears. */}
          {answer && open && <Answer index={index} checked={item.checked} labels={labels} answer={answer} />}
        </div>
      </Reveal>
    </li>
  )
}

/** The two buttons, or the field that takes their place. */
function Answer({ index, checked, labels, answer }: { index: number; checked: boolean; labels: ToVerifyLabels; answer: ToVerifyAnswer }) {
  if (!answer.reporting) {
    return (
      <div className="flex gap-2 pt-1">
        {checked ? (
          <Button size="md" still className="min-w-0 flex-1" onClick={() => answer.onToggle(index, false)}>{labels.reopen}</Button>
        ) : (
          <Button tone="tint" color="rgb(var(--c-green))" size="md" still icon={Check} className="min-w-0 flex-1" onClick={() => answer.onToggle(index, true)}>
            {labels.works}
          </Button>
        )}
        <Button tone="tint" color="rgb(var(--c-red))" size="md" still icon={X} className="min-w-0 flex-1" onClick={() => answer.onReporting(true)}>
          {labels.broken}
        </Button>
      </div>
    )
  }
  const blocked = Boolean(answer.locked) || !answer.draft.trim()
  const send = () => { if (!blocked && !answer.sending) answer.onSend(index) }
  return (
    <div className="flex flex-col gap-2 pt-1">
      <Input
        multiline
        rows={3}
        size="lg"
        resize="none"
        autoFocus
        placeholder={labels.placeholder}
        value={answer.draft}
        onChange={answer.onDraft}
        className="w-full"
        onKeyDown={(event) => {
          // The chat's own keys: Enter sends, Shift+Enter is a new line.
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            send()
          } else if (event.key === 'Escape') {
            event.stopPropagation()
            answer.onReporting(false)
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <Button size="md" still disabled={answer.sending} onClick={() => answer.onReporting(false)}>{labels.cancel}</Button>
        <Button tone="accent" size="md" still icon={ArrowUp} disabled={blocked} busy={answer.sending} title={answer.locked} onClick={send}>
          {labels.send}
        </Button>
      </div>
    </div>
  )
}

const STYLE_ID = 'ds-to-verify-check-styles'

/**
 * The tick's two movements, put in the document once (`ClaudeCodeMascot`'s arrangement):
 * the disc pops a little past its size and settles, and the tick draws itself from its
 * short arm to its long one, starting as the pop lands. Unchecking simply fades back.
 */
const CHECK_CSS = `
@keyframes ds-tvc-pop {
  0% { transform: scale(.8) }
  55% { transform: scale(1.18) }
  100% { transform: none }
}
@keyframes ds-tvc-draw {
  from { stroke-dashoffset: 12 }
  to { stroke-dashoffset: 0 }
}
.ds-tvc-tick { stroke-dasharray: 12; stroke-dashoffset: 12 }
.ds-tvc-disc[data-checked] .ds-tvc-tick { stroke-dashoffset: 0 }
.ds-tvc-disc[data-checked][data-animate] { animation: ds-tvc-pop .32s cubic-bezier(.3, 0, .2, 1) }
.ds-tvc-disc[data-checked][data-animate] .ds-tvc-tick { animation: ds-tvc-draw .24s ease-out .1s both }
@media (prefers-reduced-motion: reduce) {
  .ds-tvc-disc, .ds-tvc-disc .ds-tvc-tick { animation: none !important }
}
`

function useCheckStyles() {
  useInsertionEffect(() => {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CHECK_CSS
    document.head.appendChild(style)
  }, [])
}

/**
 * Where the point stands: an outlined circle at rest, a green disc with a white tick once it
 * works, a red cross while its problem is with the agent, an orange circle to test again.
 */
function RoundMark({ checked, problem }: { checked: boolean; problem?: 'fixing' | 'retest' }) {
  // Animated only once the point has been ticked HERE: a list that opens with ticks
  // already in it (a restart, a second Mac) shows them settled, not popping all at once.
  const initial = useRef(checked)
  const animate = checked && !initial.current
  if (!checked) initial.current = false
  const ring = checked
    ? 'bg-green border-green'
    : problem === 'fixing'
      ? 'border-transparent bg-red/20 text-red'
      : problem === 'retest'
        ? 'border-orange bg-transparent'
        : 'border-ink/30 bg-transparent group-enabled:group-hover:border-ink/50'
  return (
    <span
      aria-hidden="true"
      data-checked={checked ? '' : undefined}
      data-animate={animate ? '' : undefined}
      className={`ds-tvc-disc w-5 h-5 shrink-0 flex items-center justify-center rounded-full border-2 transition-colors duration-200 ml-0.5 mr-0.5 ${ring}`}
    >
      {problem === 'fixing' && !checked ? (
        <Icon glyph={X} size="xs" tone="inherit" />
      ) : (
        <svg viewBox="0 0 12 12" className="w-3 h-3" fill="none">
          <path
            className="ds-tvc-tick"
            d="M2.5 6.2 L5 8.6 L9.5 3.6"
            stroke="white"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  )
}

/**
 * The command a check takes, as the agent wrote it, in monospace on the sunken ground,
 * with the copy button in its corner. Long lines wrap rather than scroll: a query cut
 * at the column's edge would hide the part that matters.
 */
function CommandBlock({ command, labels }: { command: string; labels: { copy: string; copied: string } }) {
  return (
    <div className="relative rounded-lg bg-surface-sunken border border-line-subtle">
      <pre className="m-0 py-2 pl-3 pr-10 font-mono text-[13px] leading-5 text-ink whitespace-pre-wrap break-all select-text">
        {command}
      </pre>
      <CopyButton value={command} label={labels.copy} copiedLabel={labels.copied} size="md" className="absolute top-1 right-1" />
    </div>
  )
}
