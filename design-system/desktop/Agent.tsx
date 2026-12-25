import { useInsertionEffect } from 'react'
import type { DragEvent, MouseEvent } from 'react'
import { Icon } from './Icon'
import {
  Bot, Check, CheckCircle2, ClipboardCheck, Code, Eye, GitCommitHorizontal, GitCompareArrows, GitMerge, GitPullRequest,
  Globe, Lightbulb, LoaderCircle, MessageCircle, MessageCircleQuestionMark, ScanEye, SquareTerminal, TriangleAlert, XCircle,
} from './icons'
import { Loader } from './Loader'
import type { StageTone } from './stage'
import type { IconComponent } from './types'
import { Text } from './Text'

/**
 * One agent, as a row: what it is called and what it is doing.
 *
 * TWO FACTS IN ONE LINE, and the second one is a glyph. A list of a dozen agents is
 * read by scanning the right-hand edge, not by reading twelve titles — so the state
 * is a shape and a colour, and the title is what you check once you have found the
 * row you wanted.
 *
 * ONE GLYPH, NEVER TWO. While the agent works, asks or fails, it is that. At rest, it is
 * the step its work is on (`step`): comments to address, a red CI, a merged pull request.
 *
 * IDLE WITH NO STEP DRAWS NOTHING. Not a grey dot, not an empty circle: nothing at all. A
 * quiet list stays quiet.
 *
 * IT IS THE SAME ROW IN BOTH LISTS. The sidebar and the menu-bar panel are two views
 * of one set of agents, and a state that reads one way in the app and another in the
 * menu bar is worse than either — they had two copies of this and the copies had
 * already drifted apart on the ticket id.
 */

/**
 * What an agent can be doing.
 *
 * Named here rather than imported from the app, and that is the usual bargain: this
 * folder cannot reach into `desktop/src/types`, and the app's own `TerminalState` is
 * structurally this. The five are a WORKFLOW and not a severity — `waiting` is not a
 * worse `working`, it is the agent's turn ending and yours beginning.
 */
export type AgentState = 'idle' | 'working' | 'waiting' | 'completed' | 'error'

/** The five, in the order a reader meets them. */
export const AGENT_STATES: readonly AgentState[] = [
  'idle',
  'working',
  'waiting',
  'completed',
  'error',
]

/**
 * The colour of the state, on its glyph and nowhere else: the row stays neutral, selected
 * or not, so a colour in the list is always the mark at its end.
 */
const STATES: Record<AgentState, string> = {
  idle: 'text-text-secondary',
  working: 'text-accent',
  waiting: 'text-orange',
  completed: 'text-green',
  error: 'text-red',
}

/**
 * What the agent's work is on, as one glyph. A pull request's life has one each: `running`
 * (its CI at work), `review` (waiting on a reviewer), `alert` (a red CI), `comments`,
 * `conflicts`, `success` (approved) and `merged`.
 */
export type AgentStepMark =
  | 'plan' | 'code' | 'commit' | 'pr' | 'alert' | 'comments' | 'success' | 'merged'
  | 'running' | 'review' | 'conflicts'

/** `comments` is the `waiting` bubble without its question mark: somebody spoke, not the agent. */
const STEP_MARKS: Record<AgentStepMark, IconComponent> = {
  plan: ClipboardCheck,
  code: SquareTerminal,
  commit: GitCommitHorizontal,
  pr: GitPullRequest,
  alert: TriangleAlert,
  comments: MessageCircle,
  success: CheckCircle2,
  merged: GitMerge,
  running: LoaderCircle,
  review: Eye,
  conflicts: GitCompareArrows,
}

/**
 * The step's colour: the step card's own, plus `muted` for a step that only informs (a CI at
 * work, a review awaited), grey so that colour on the right edge always means something to do.
 */
export type AgentStepTone = StageTone | 'muted'

const STEP_INK: Record<AgentStepTone, string> = {
  muted: 'text-icon',
  accent: 'text-accent',
  success: 'text-green',
  danger: 'text-red',
  warning: 'text-yellow',
  review: 'text-orange',
  merged: 'text-purple',
}

export interface AgentStep {
  mark: AgentStepMark
  tone: AgentStepTone
  /** The step in words, for the tooltip. Translated. */
  label: string
  /** A figure beside the mark: the comments left to address. */
  count?: number
}

/**
 * The `waiting` glyph's arrival, and the only thing here that cannot be a class.
 *
 * A QUESTION BUBBLE, because that state is the agent asking you something rather than
 * the agent being slow: nothing moves until the person answers. So it ARRIVES rather
 * than gestures — a small lift with a tilt into it, a settle back past level, then
 * rest, which is the motion of a message landing in a list.
 *
 * The lift is a PERCENTAGE of the glyph's own height and not a pixel count, so it
 * reads the same at any size this is drawn at. One arrival per 3s loop and the rest is
 * most of it: the keyframes are spaced evenly so the default ease-in-out shapes the
 * motion like a breath rather than a snap — a sidebar that can hold a dozen of these
 * has to stay calm.
 *
 * Under reduced motion the animation is dropped entirely, which leaves the glyph
 * untransformed: at rest, which is where the loop spends most of its time anyway.
 */
const AGENT_CSS = `
.ds-agent-ask {
  animation: ds-agent-ask-arrive 3s ease-in-out infinite;
}
@keyframes ds-agent-ask-arrive {
  0%, 44%, 100% { transform: translateY(0) rotate(0deg); }
  14% { transform: translateY(-14%) rotate(-5deg); }
  30% { transform: translateY(0) rotate(2deg); }
}
@media (prefers-reduced-motion: reduce) {
  .ds-agent-ask { animation: none; }
}
/* A few drifts as the agent falls asleep, then rest, dimmed. Asleep is the idle app's
   steady state, and one endless animation is enough to keep the window rendering
   sixty frames a second for nobody. */
.ds-agent-zz > span {
  animation: ds-agent-zz-drift 2.8s ease-in-out 3 both;
}
.ds-agent-zz > span:last-child { animation-delay: 0.6s; }
@keyframes ds-agent-zz-drift {
  0%, 100% { transform: translateY(0); opacity: 0.45; }
  50% { transform: translateY(-18%); opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .ds-agent-zz > span { animation: none; opacity: 1; }
}
`

const STYLE_ID = 'ds-agent-styles'

/**
 * The stylesheet, put in the document once — the same bargain `Loader` strikes, for
 * the same reason: a component that carries its own keyframes needs no wiring in
 * either app, where a CSS file in this folder would be a fourth thing to wire.
 */
function useAgentStyles() {
  useInsertionEffect(() => {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = AGENT_CSS
    document.head.appendChild(style)
  }, [])
}

/** What kind of session the row is: it is drawn as a mark in front of the name. */
export type AgentKind = 'code' | 'review' | 'plan' | 'global'

const KIND_MARKS: Record<AgentKind, IconComponent> = {
  code: Code,
  review: ScanEye,
  plan: Lightbulb,
  global: Globe,
}

export interface AgentProps {
  /**
   * What the agent is called. It truncates: a title is written by whoever started the
   * agent, and the column is 288px at its narrowest.
   */
  name: string
  state: AgentState
  /**
   * A ticket id in front of the name, drawn QUIETER than it. Not a `Label`: a plate
   * here would be a third weight in a row that already has a title and a badge, and
   * the id is a prefix to the name rather than a thing beside it.
   */
  ticketId?: string
  /**
   * This is the row being looked at: a neutral plate under it, and its name in full ink.
   */
  active?: boolean
  /**
   * THE LIST DRAWS THE PLATE: the active row keeps its full ink but no ground of its own,
   * because one plate under the whole list slides from row to row (`Sidebar`). Off, the row
   * wears its own plate, for a row standing alone.
   */
  sharedPlate?: boolean
  /** Its id, as `data-agent-id`, for the list that has to find the active row to slide under it. */
  agentId?: string
  /** Where its work stands, drawn when the agent itself has nothing more pressing to say. */
  step?: AgentStep
  /** The tooltip, translated. Defaults to the name and the step. */
  title?: string
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  draggable?: boolean
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void
  /**
   * THE STATE ALONE, for the compact column: the row a square holding the glyph it
   * always ends on, and an agent with nothing to report (`idle`) wears a robot there
   * instead of nothing, since an empty square would read as a missing row. The name
   * moves to the tooltip and the accessible name.
   */
  compact?: boolean
  /**
   * ITS CLAUDE CODE IS ASLEEP: stopped after a while alone to free its memory, to start
   * again on the same conversation when it is opened. Drawn as a `zZ` in place of what
   * an agent at rest with no step shows (nothing, or the tick of a finished turn), in the idle grey:
   * it is a fact about the process, not a sixth state of the work.
   */
  asleep?: boolean
  /**
   * The kind of session, as a mark in front of the name: code, review, plan or global. In the
   * row's own colour, so it brightens with the name on hover and on the active row. Compact,
   * it replaces the robot an idle row wears.
   */
  kind?: AgentKind
  /** The colour a person gave the session, as a CSS colour, on its `kind` mark alone: the end of the row stays the state's. */
  color?: string
  /** Margins and width. Not the grounds, the padding or any of the state colours. */
  className?: string
}

export function Agent({
  name,
  state,
  ticketId,
  step,
  active = false,
  sharedPlate = false,
  agentId,
  title,
  onClick,
  draggable,
  onDragStart,
  compact = false,
  asleep = false,
  kind,
  color,
  className = '',
}: AgentProps) {
  useAgentStyles()

  // Only an agent at rest sleeps; at work or on a question, the state says more.
  const sleeping = asleep && (state === 'idle' || state === 'completed')
  const resting = state === 'idle' || state === 'completed'
  const fullName = ticketId ? `${ticketId} ${name}` : name
  const tooltip = title ?? [fullName, step?.label].filter(Boolean).join(' · ')

  const mark = resting && step ? (
    <span className={`flex flex-shrink-0 items-center gap-1 ${STEP_INK[step.tone]}`}>
      <Icon glyph={STEP_MARKS[step.mark]} size="md" tone="inherit" />
      {step.count !== undefined && step.count > 0 && !compact && (
        <Text size="xs" weight="medium" tone="inherit">{String(step.count)}</Text>
      )}
    </span>
  ) : sleeping ? (
    <span className={`flex flex-shrink-0 items-center ${STATES.idle}`}><SleepGlyph /></span>
  ) : state !== 'idle' ? (
    <span className={`flex flex-shrink-0 items-center ${STATES[state]}`}><StateGlyph state={state} /></span>
  ) : compact ? (
    <span className={`flex items-center ${STATES.idle}`} style={{ color }}><Icon glyph={kind ? KIND_MARKS[kind] : Bot} size="md" tone="inherit" /></span>
  ) : null

  return (
    <button
      type="button"
      data-agent-id={agentId}
      onClick={onClick}
      draggable={draggable}
      onDragStart={onDragStart}
      title={tooltip}
      aria-label={compact ? fullName : undefined}
      // 40px, like the menu rows above it (`MenuSidebarItem`'s `lg`); compact, a square of it.
      className={`flex h-10 flex-shrink-0 items-center rounded-xl border-none text-left transition-colors
        ${compact ? 'mx-auto w-10 justify-center' : 'w-full gap-3 px-2'}
        ${draggable ? 'cursor-pointer active:cursor-grab' : 'cursor-pointer'}
        ${active ? `${sharedPlate ? '' : 'bg-ink/10 '}text-ink` : 'text-text-secondary hover:text-ink'}
        ${className}`}
    >
      {/* `min-w-0` on the growing child, or a flex item refuses to shrink below its
          content and the mark is pushed off the end instead of the name giving way. */}
      {!compact && kind && (
        <span className={`flex flex-shrink-0 ${color ? '' : 'opacity-70'}`} style={{ color }}>
          <Icon glyph={KIND_MARKS[kind]} size="sm" tone="inherit" />
        </span>
      )}
      {!compact && (
        <span className="min-w-0 flex-1 truncate text-sm">
          {ticketId && <span className="text-text-secondary/70">{ticketId} </span>}
          {/* `inherit`, because the row owns the colour: secondary at rest, ink when
              active or hovered. A tone here would fight both. */}
          <Text size="sm" tone="inherit" weight="medium">{name}</Text>
        </span>
      )}
      {mark}
    </button>
  )
}

/**
 * A small `z` and a bigger `Z`, rising in turn: the agent's Claude Code is asleep. Type
 * rather than an icon, since no icon set draws it, sized to the 16px box the state
 * glyphs share so the right-hand edge stays one column.
 */
function SleepGlyph() {
  return (
    <span aria-hidden="true" className="ds-agent-zz relative inline-block h-4 w-4 flex-shrink-0 font-semibold leading-none">
      <span className="absolute bottom-0 left-0.5 text-[8px]">z</span>
      <span className="absolute right-0 top-0 text-[11px]">Z</span>
    </span>
  )
}

/**
 * The state, as one mark.
 *
 * Every one of them takes the row's colour through `currentColor` rather than naming
 * its own — the wrapper above has already decided, and a glyph with an opinion would
 * be a second place to keep the five hues in step.
 */
function StateGlyph({ state }: { state: Exclude<AgentState, 'idle'> }) {
  switch (state) {
    case 'working':
      return <Loader className="flex-shrink-0" />
    case 'waiting':
      return <Icon glyph={MessageCircleQuestionMark} size="md" tone="inherit" className="ds-agent-ask" />
    case 'completed':
      return <Icon glyph={Check} size="md" tone="inherit" />
    case 'error':
      return <Icon glyph={XCircle} size="md" tone="inherit" />
  }
}
