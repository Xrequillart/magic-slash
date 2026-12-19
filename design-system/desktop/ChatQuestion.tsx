import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { SquareTerminal } from './icons'
import { Button } from './Button'
import { ChatMarkdown } from './ChatMarkdown'
import { CLAUDE_CORAL, ClaudeCode } from './brand'
import type { MenuBarAnswer } from './MenuBarQuestion'

/**
 * WHAT THE AGENT IS BLOCKED ON, ANSWERED WHERE THE CONVERSATION IS.
 *
 * The question the menu bar panel shows (`MenuBarQuestion`), at the chat's scale: an
 * `AskUserQuestion` with every one of its options rather than four, a multiSelect one
 * with boxes and a Send, a permission prompt with Allow / Deny and the terminal's tail
 * that says what for. The answer is the same `MenuBarAnswer`, typed into the TUI by the
 * same keystrokes, so the chat and the panel can never answer differently.
 *
 * `unsupported` is a question the keystrokes cannot be guessed for (several questions
 * in one call, an answer already half-typed in the terminal): it is shown, and the only
 * way on is the terminal.
 *
 * `held` is the way round that: the app holds the agent's AskUserQuestion hook, so the
 * answer goes back as text rather than keystrokes, and every form is answerable. The
 * card is then a form (`QuestionForm`): each question with its options and a free-text
 * "other", answered together.
 *
 * WHAT THE TUI SHOWS, THE CARD SHOWS: the question's `header` as a tag above it, and an
 * option's `preview` (what picking it produces, a PR body for one) in a box under the
 * options, the one pointed at or, until then, the first that has one.
 *
 * A CONVERSATION, NOT A FORM. The question is one of Claude's bubbles, on its avatar's
 * row; the answers stand on the person's side, in their prompt colour, like replies ready
 * to send: one click sends one. They all take the widest one's width, and they group the
 * way the thread's bubbles do (`replyCorners`), mirrored: the big corners only on the
 * sides no other answer touches, the bottom right kept small like every prompt's.
 *
 * THE SELECTION IS LOCAL STATE, so the caller keys this by the question's token.
 */

export interface ChatQuestionOption {
  label: string
  description?: string
  /** Markdown. */
  preview?: string
}

export interface ChatQuestionItem {
  prompt: string
  header?: string
  options: ChatQuestionOption[]
  multiSelect?: boolean
}

export interface ChatQuestionData {
  kind: 'permission' | 'ask'
  prompt: string
  options: ChatQuestionOption[]
  multiSelect?: boolean
  unsupported?: boolean
  /** Every question of an `ask`, the first included. */
  questions?: ChatQuestionItem[]
  /** Answered as text, through the hook the app holds: see the note above. */
  held?: boolean
  /** The terminal's tail, for a permission prompt. */
  preview?: string
}

export interface ChatQuestionLabels {
  allow: string
  deny: string
  send: string
  multiHint: string
  unsupported: string
  showTerminal: string
  /** The free-text answer's placeholder, on a held question. */
  other: string
}

export interface ChatQuestionProps {
  question: ChatQuestionData
  labels: ChatQuestionLabels
  onAnswer: (answer: MenuBarAnswer) => void
  onShowTerminal: () => void
  /** An answer is being typed: every control waits. */
  busy?: boolean
  /**
   * The person's prompt colour, the answers' paint: `fill` and `ink` for a chosen answer,
   * `hue` for the ring and the word of one still on offer. The accent when absent.
   */
  tint?: ChatQuestionTint
}

export interface ChatQuestionTint {
  fill: string
  ink: string
  hue: string
}

const ACCENT_TINT: ChatQuestionTint = { fill: 'rgb(var(--c-accent))', ink: 'rgb(var(--c-on-brand))', hue: 'rgb(var(--c-accent))' }

export function ChatQuestion({ question, labels, onAnswer, onShowTerminal, busy, tint = ACCENT_TINT }: ChatQuestionProps) {
  const [picked, setPicked] = useState<number[]>([])
  const [shown, setShown] = useState(() => firstPreview(question.options))
  const permission = question.kind === 'permission'

  if (question.kind === 'ask' && question.held && !question.unsupported) {
    const items = question.questions ?? [{ prompt: question.prompt, options: question.options, multiSelect: question.multiSelect }]
    return <QuestionForm items={items} labels={labels} onAnswer={onAnswer} busy={busy} tint={tint} />
  }

  const bubble = (
    <QuestionRow>
      <QuestionBubble header={question.questions?.[0]?.header} prompt={question.prompt}>
        {question.multiSelect && !permission && !question.unsupported && <p className="mt-1 text-xs text-text-secondary">{labels.multiHint}</p>}
        {permission && question.preview && (
          <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded-[14px] bg-surface-sunken px-4 py-2.5 font-mono text-[length:var(--chat-code-size,12px)] leading-relaxed text-ink">
            {question.preview}
          </pre>
        )}
        {!permission && !question.unsupported && <OptionPreview option={question.options[shown]} />}
        {question.unsupported && (
          <div className="mt-3 flex items-center gap-3">
            <span className="flex-1 text-xs text-text-secondary">{labels.unsupported}</span>
            <Button size="xs" tone="solid" icon={SquareTerminal} onClick={onShowTerminal}>{labels.showTerminal}</Button>
          </div>
        )}
      </QuestionBubble>
    </QuestionRow>
  )

  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={question.prompt}>
      {bubble}
      {question.unsupported ? null : permission ? (
        <Answers columns={2}>
          {/* A pair side by side: the big corners on the pair's outer sides only. 18px, half
              of a line's 36px, so the two big corners of one side fit its height. */}
          <Answer tint={tint} corners="rounded-[18px] rounded-tr-md rounded-br-md" center disabled={busy} onClick={() => onAnswer({ kind: 'deny' })} label={labels.deny} />
          <Answer tint={tint} corners="rounded-[18px] rounded-tl-md rounded-bl-md rounded-br-md" center on disabled={busy} onClick={() => onAnswer({ kind: 'option', index: 0 })} label={labels.allow} />
        </Answers>
      ) : (
        <Answers>
          {question.options.map((option, index) => {
            const on = picked.includes(index)
            return (
              <Answer
                key={index}
                tint={tint}
                corners={runCorners(index, question.options.length)}
                label={option.label}
                description={option.description}
                on={on}
                pressed={question.multiSelect ? on : undefined}
                disabled={busy}
                onPoint={() => setShown((current) => previewOf(question.options, index, current))}
                onClick={() =>
                  question.multiSelect
                    ? setPicked(on ? picked.filter((i) => i !== index) : [...picked, index].sort((a, b) => a - b))
                    : onAnswer({ kind: 'option', index })
                }
              />
            )
          })}
          {question.multiSelect && (
            <SendAnswer tint={tint} label={labels.send} disabled={busy || picked.length === 0} onClick={() => onAnswer({ kind: 'options', indexes: picked })} />
          )}
        </Answers>
      )}
    </div>
  )
}

/**
 * The corners of answer `index` in a column of `count`: big where nothing touches it,
 * small towards its neighbours, and the bottom right always small, the prompts' tail.
 * 20px rather than 22: an answer with no description is one line, 36px, and a side's two
 * corners must fit its height or the browser shrinks them all.
 */
function runCorners(index: number, count: number): string {
  return [
    'rounded-[20px] rounded-br-md',
    index > 0 ? 'rounded-tl-md rounded-tr-md' : '',
    index < count - 1 ? 'rounded-bl-md' : '',
  ].filter(Boolean).join(' ')
}

/** Claude's avatar and the bubble beside it, as a reply row of the thread draws them. */
function QuestionRow({ children, avatar = true }: { children: ReactNode; avatar?: boolean }) {
  return (
    <div className="flex items-end gap-2">
      <span aria-hidden className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${avatar ? 'bg-ink/10' : ''}`}>
        {avatar && <ClaudeCode className="h-[18px] w-[18px]" style={{ color: CLAUDE_CORAL }} />}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function QuestionBubble({ header, prompt, children }: { header?: string; prompt: string; children?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[22px] rounded-bl-md bg-ink/[0.07] px-5 py-4">
      {header && <p className="mb-1 text-xs font-medium text-text-secondary">{header}</p>}
      <p className="whitespace-pre-wrap text-[15px] font-medium leading-snug text-ink">{prompt}</p>
      {children}
    </div>
  )
}

/**
 * THE PERSON'S SIDE: right-aligned, every answer as wide as the widest (a grid sized to
 * its content), never past the share of the line a prompt may take.
 */
function Answers({ children, columns }: { children: ReactNode; columns?: 2 }) {
  return (
    <div className="flex justify-end">
      <div className={`grid w-max max-w-[80%] gap-1.5 ${columns === 2 ? 'grid-cols-2' : ''}`}>{children}</div>
    </div>
  )
}

function Answer({ tint, corners, label, description, on = false, pressed, center = false, disabled, onClick, onPoint }: {
  tint: ChatQuestionTint
  corners: string
  label: string
  description?: string
  on?: boolean
  pressed?: boolean
  center?: boolean
  disabled?: boolean
  onClick: () => void
  onPoint?: () => void
}) {
  // Chosen: filled with the prompt colour, as the prompt it becomes. On offer: its ring
  // and its word in that colour, a wash of it under the pointer.
  const style = (on
    ? { backgroundColor: tint.fill, color: tint.ink }
    : { boxShadow: `inset 0 0 0 1.5px ${tint.hue}`, color: tint.hue, '--answer-hue': tint.hue }) as CSSProperties
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={pressed}
      onMouseEnter={onPoint}
      onFocus={onPoint}
      onClick={onClick}
      style={style}
      className={`flex flex-col px-4 py-2 transition-colors disabled:opacity-50 ${center ? 'items-center text-center' : 'items-end text-right'} ${
        on ? 'hover:brightness-95' : 'hover:[background-color:color-mix(in_srgb,var(--answer-hue)_14%,transparent)]'
      } ${corners}`}
    >
      <span className="text-sm font-medium">{label}</span>
      {description && <span className={`text-xs ${on ? 'opacity-80' : 'text-text-secondary'}`}>{description}</span>}
    </button>
  )
}

/** The send of a form or a multiSelect: a prompt of its own, under the answers it sends. */
function SendAnswer({ tint, label, disabled, onClick }: { tint: ChatQuestionTint; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{ backgroundColor: tint.fill, color: tint.ink }}
      className="mt-1.5 justify-self-end rounded-[18px] rounded-br-md px-4 py-2 text-sm font-medium transition-[filter,opacity] hover:brightness-95 disabled:opacity-40"
    >
      {label}
    </button>
  )
}

function firstPreview(options: ChatQuestionOption[]): number {
  return options.findIndex((option) => option.preview)
}

function previewOf(options: ChatQuestionOption[], index: number, current: number): number {
  return options[index]?.preview ? index : current
}

/** What the option pointed at produces, inside the question's bubble, sunk like a code block. */
function OptionPreview({ option }: { option?: ChatQuestionOption }) {
  if (!option?.preview) return null
  return (
    <div className="mt-3 max-h-80 overflow-auto rounded-[14px] bg-surface-sunken px-4 py-3">
      <ChatMarkdown text={option.preview} />
    </div>
  )
}

interface Draft {
  picked: number[]
  other: string
}

function QuestionForm({ items, labels, onAnswer, busy, tint }: {
  items: ChatQuestionItem[]
  labels: ChatQuestionLabels
  onAnswer: (answer: MenuBarAnswer) => void
  busy?: boolean
  tint: ChatQuestionTint
}) {
  const [drafts, setDrafts] = useState<Draft[]>(() => items.map(() => ({ picked: [], other: '' })))
  const [shown, setShown] = useState<number[]>(() => items.map((item) => firstPreview(item.options)))
  const point = (index: number, option: number) =>
    setShown((current) => current.map((s, i) => (i === index ? previewOf(items[index].options, option, s) : s)))
  // ONE question, one pick: the click is the answer, as the keystroke path's is.
  const oneClick = items.length === 1 && !items[0].multiSelect

  // An "other" replaces a single pick and joins a multiSelect's.
  const answerOf = (item: ChatQuestionItem, draft: Draft): string => {
    const other = draft.other.trim()
    if (!item.multiSelect) return other || (draft.picked.length ? item.options[draft.picked[0]].label : '')
    return [...draft.picked.map((i) => item.options[i].label), ...(other ? [other] : [])].join(', ')
  }
  const answers = items.map((item, i) => answerOf(item, drafts[i]))
  const complete = answers.every((a) => a !== '')
  const send = () => { if (complete && !busy) onAnswer({ kind: 'answers', answers }) }

  const update = (index: number, next: Partial<Draft>) =>
    setDrafts((current) => current.map((d, i) => (i === index ? { ...d, ...next } : d)))

  const pick = (index: number, option: number) => {
    const item = items[index]
    if (!item.multiSelect) {
      if (oneClick) { onAnswer({ kind: 'answers', answers: [item.options[option].label] }); return }
      update(index, { picked: [option], other: '' })
      return
    }
    const picked = drafts[index].picked
    update(index, { picked: picked.includes(option) ? picked.filter((p) => p !== option) : [...picked, option].sort((a, b) => a - b) })
  }

  const onOtherKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

  return (
    <div className="flex flex-col gap-3" role="group" aria-label={items[0]?.prompt}>
      {items.map((item, index) => {
        const count = item.options.length + 1
        const typed = drafts[index].other.trim() !== ''
        return (
          <div key={index} role="group" aria-label={item.prompt} className="flex flex-col gap-1.5">
            <QuestionRow>
              <QuestionBubble header={item.header} prompt={item.prompt}>
                {item.multiSelect && <p className="mt-1 text-xs text-text-secondary">{labels.multiHint}</p>}
                <OptionPreview option={item.options[shown[index]]} />
              </QuestionBubble>
            </QuestionRow>
            <Answers>
              {item.options.map((option, o) => (
                <Answer
                  key={o}
                  tint={tint}
                  corners={runCorners(o, count)}
                  label={option.label}
                  description={option.description}
                  on={drafts[index].picked.includes(o) && (item.multiSelect || !typed)}
                  pressed={drafts[index].picked.includes(o) && (item.multiSelect || !typed)}
                  disabled={busy}
                  onPoint={() => point(index, o)}
                  onClick={() => pick(index, o)}
                />
              ))}
              {/* The free answer closes the run, a prompt still to be written. */}
              <input
                type="text"
                value={drafts[index].other}
                disabled={busy}
                onChange={(e) => update(index, { other: e.target.value })}
                onKeyDown={onOtherKey}
                placeholder={labels.other}
                aria-label={labels.other}
                style={{ boxShadow: `inset 0 0 0 1.5px ${typed ? tint.hue : `color-mix(in srgb, ${tint.hue} 35%, transparent)`}` }}
                className={`w-full min-w-0 bg-transparent px-4 py-2 text-right text-sm text-ink outline-none placeholder:text-text-secondary/60 disabled:opacity-50 ${runCorners(count - 1, count)}`}
              />
            </Answers>
          </div>
        )
      })}
      {!(oneClick && drafts[0].other.trim() === '') && (
        <div className="flex justify-end">
          <SendAnswer tint={tint} label={labels.send} disabled={busy || !complete} onClick={send} />
        </div>
      )}
    </div>
  )
}
