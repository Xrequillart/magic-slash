import { PLANNER_PHASES, type AgentPhase, type PlannerPhase, type TerminalState } from '../../../types'

/**
 * THE STEP A PLANNER STANDS AT, from what the app knows (boards P1 to P7).
 *
 * /magic:plan announces its phase (`/metadata?phase=`) at each step, and ends with
 * `status=planned`. This turns that, and the terminal's state, into what the step card says:
 * which of the seven steps, in which tone, under which eyebrow, and whether its two buttons
 * can answer the review question for the reader.
 *
 * Pure, like `stageModel`: the hook around it reads the store, this only decides.
 */

/** The seven steps, in order. `planned` is the last, reached on `status=planned`. */
export const PLANNER_STEPS = [...PLANNER_PHASES, 'planned'] as const
export type PlannerStep = (typeof PLANNER_STEPS)[number]
export const PLANNER_TOTAL = PLANNER_STEPS.length

export type PlannerTone = 'accent' | 'warning' | 'danger' | 'success'

export interface PlannerModelInput {
  /** The workflow status: `planning` until the tickets are filed, then `planned`. */
  status: string
  phase?: AgentPhase | null
  state?: TerminalState
  /** Whether the agent has said where it writes the spec: a skill from before the phases
   *  sends none, and the spec path is then the only sign it is past the idea. */
  specKnown: boolean
  /** A two-way question is pending that the column's two buttons can answer. */
  questionAnswerable: boolean
}

export interface PlannerModel {
  step: PlannerStep
  /** 1 to 7. */
  index: number
  done: boolean
  tone: PlannerTone
  eyebrowKey: string
  titleKey: string
  bodyKey?: string
  /** Validate / ask for a change, answering the review question for the reader. */
  approval: boolean
}

const isPlannerPhase = (phase: AgentPhase | null | undefined): phase is PlannerPhase =>
  Boolean(phase) && (PLANNER_PHASES as readonly string[]).includes(phase as string)

export function resolvePlannerStep(input: PlannerModelInput): PlannerModel {
  const { status, phase, state, specKnown, questionAnswerable } = input

  if (status === 'planned' || status === 'done') {
    return {
      step: 'planned',
      index: PLANNER_TOTAL,
      done: true,
      tone: 'success',
      eyebrowKey: 'agentInfo.stage.eyebrow.done',
      titleKey: 'agentInfo.planner.planned.title',
      bodyKey: 'agentInfo.planner.planned.body',
      approval: false,
    }
  }

  const step: PlannerPhase = isPlannerPhase(phase) ? phase : specKnown ? 'explore' : 'idea'
  const index = PLANNER_STEPS.indexOf(step) + 1
  const at = { step, index, done: false }

  if (state === 'error') {
    return {
      ...at,
      tone: 'danger',
      eyebrowKey: 'agentInfo.planner.eyebrow.error',
      titleKey: `agentInfo.planner.${step}.title`,
      bodyKey: 'agentInfo.planner.errorBody',
      approval: false,
    }
  }

  // Busy: Claude is doing the step.
  if (state === 'working') {
    return {
      ...at,
      tone: 'accent',
      eyebrowKey: 'agentInfo.stage.eyebrow.now',
      titleKey: `agentInfo.planner.${step}.title`,
      bodyKey: `agentInfo.planner.${step}.body`,
      approval: false,
    }
  }

  // Not busy: the reader's turn. A planner at rest has asked something, in a question or in
  // its text, and the plan does not move until it is answered.
  if (step === 'approve') {
    return {
      ...at,
      tone: 'warning',
      eyebrowKey: 'agentInfo.planner.eyebrow.yourTurn',
      titleKey: 'agentInfo.planner.approve.waitingTitle',
      bodyKey: questionAnswerable ? 'agentInfo.planner.approve.waitingBody' : 'agentInfo.planner.answerInChat',
      approval: questionAnswerable && state === 'waiting',
    }
  }
  return {
    ...at,
    tone: 'warning',
    eyebrowKey: 'agentInfo.planner.eyebrow.yourTurn',
    titleKey: step === 'frame' ? 'agentInfo.planner.frame.waitingTitle' : 'agentInfo.planner.waitingTitle',
    bodyKey: 'agentInfo.planner.answerInChat',
    approval: false,
  }
}

/** The tracker a filed ticket's key belongs to: `#412` is GitHub's, anything else Jira's. */
export function trackerOfKey(key: string): 'github' | 'jira' {
  return key.startsWith('#') ? 'github' : 'jira'
}

/** One row of the plan's tickets band, before the app turns it into the card's props. */
export interface PlannerTicketRow {
  key?: string
  url?: string
  title: string
  kind: 'epic' | 'story'
  pending: boolean
}

export interface PlannerTickets {
  /** Which heading: the tickets to create, or the ones created. */
  heading: 'toCreate' | 'created'
  rows: PlannerTicketRow[]
  /** "2 / 4" while they are filed. */
  progress?: { done: number; total: number }
}

/**
 * WHAT THE TICKETS BAND LISTS, at each step. Once filed (`/plan/tickets`), the real tickets.
 * Before, from the review on, the ones the plan proposes (`/plan/proposed`): all faded at the
 * review, then lit one by one as `/plan/progress` counts them filed. Nothing before the review:
 * the breakdown is still being written, and the spec already shows it.
 */
export function plannerTickets(input: {
  step: PlannerStep
  filed: { key: string; url: string; title?: string; kind: 'epic' | 'story' }[]
  proposed: { title: string; kind: 'epic' | 'story' }[]
  created?: number
}): PlannerTickets | undefined {
  const { step, filed, proposed } = input
  if (filed.length > 0) {
    return {
      heading: 'created',
      rows: filed.map((ticket) => ({ key: ticket.key, url: ticket.url, title: ticket.title ?? ticket.key, kind: ticket.kind, pending: false })),
    }
  }
  if (proposed.length === 0 || (step !== 'approve' && step !== 'create' && step !== 'planned')) return undefined
  const done = step === 'create' ? Math.min(Math.max(input.created ?? 0, 0), proposed.length) : 0
  return {
    heading: step === 'create' ? 'created' : 'toCreate',
    rows: proposed.map((ticket, index) => ({ title: ticket.title, kind: ticket.kind, pending: index >= done })),
    progress: step === 'create' ? { done, total: proposed.length } : undefined,
  }
}
