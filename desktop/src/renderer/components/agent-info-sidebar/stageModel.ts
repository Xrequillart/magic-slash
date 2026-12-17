import { stageIndex, type StageId, type StageTone } from '@ds/desktop/stage'
import { checksProgress } from './prCardModel'
import type { MessageKey } from '../../i18n'
import type { AgentPhase, PRCheck, RepositoryMetadata, TerminalMetadata, TerminalState, TrayQuestion } from '../../../types'

/**
 * WHERE A CODER SESSION STANDS, AS THE RIGHT COLUMN DRAWS IT (#394): the app's workflow
 * status, read together with what the agent is doing right now, mapped onto the design
 * system's eight steps and the next action of each.
 *
 * PURE, AND IN ITS OWN FILE, for `prCardModel.ts`'s reason: the root Vitest suite runs in
 * Node without React, and this mapping is the part worth locking down. Type imports and
 * the import-free `stage.ts` only.
 *
 * EXHAUSTIVE OVER THE STATUS TYPE. A status added to `TerminalMetadata['status']` without a
 * case here is a `tsc` error (`never` below), not a column that silently shows Prep.
 *
 * KEYS, NOT STRINGS. The caller translates, with the params `{ ticket, check, count }`: the
 * model only decides WHICH sentence a state reads as.
 */

/** A workflow status, the empty one included (an agent that has not reported yet). */
export type WorkflowStatus = NonNullable<TerminalMetadata['status']>

/** The mark in the next-action panel's tile, by meaning. The renderer picks the glyph. */
export type StageIcon = 'working' | 'plan' | 'implemented' | 'commit' | 'pr' | 'alert' | 'review' | 'merged' | 'done' | 'success'

/** A skill the step card's primary button runs in the agent's terminal. */
export interface StageSkillAction {
  skill: '/magic:commit' | '/magic:pr' | '/magic:resolve' | '/magic:done'
  labelKey: MessageKey
}

/**
 * A primary button that types a PROMPT rather than a skill: there is no skill for "fix the
 * CI" outside `/magic:pr`'s own watch loop, so the caller words the request. Drawn without
 * the mono skill name and without the hint, as board 7 draws it.
 */
export interface StagePromptAction {
  prompt: 'fixCi'
  labelKey: MessageKey
}

export interface StageModelInput {
  status: WorkflowStatus
  /** The agent's terminal state: whether Claude is working, waiting, idle, done or failed. */
  state: TerminalState | undefined
  /** Files changed and not committed, summed over the agent's repositories. */
  uncommitted: number
  /** The pull request's CI has at least one failed check. */
  ciFailed: boolean
  /** The first failed check's name, when known: "CI fails on Lint". */
  failedCheck?: string
  /** Review threads still open, when the watcher knows: "3 review comments to address". */
  unresolved?: number
  /**
   * Where the agent is inside `in progress`, as its skills announce it (#395). It picks the
   * step there instead of the guess from the terminal state and the files on disk. Absent or
   * null (skills that predate phases, or a cleared phase): the guess, unchanged.
   */
  phase?: AgentPhase | null
  /**
   * The plan is on screen and the agent asks for the go-ahead on it, in a question the column
   * can answer (see `planQuestionAnswerable`). Read under the `plan` phase only.
   */
  planWaiting?: boolean
  /** The plan's steps, done and in all, once the agent has written one. Read under `code`. */
  plan?: { done: number; total: number }
  /** Commits on the branch, from its polled git log. Read under `committing`. */
  commits?: number
}

export interface StageModel {
  stage: StageId
  /** 1..8. Absent on Done, which has no numbered step. */
  index?: number
  tone: StageTone
  icon: StageIcon
  eyebrowKey: MessageKey
  titleKey: MessageKey
  bodyKey?: MessageKey
  /** Figures the body's sentence takes, beside the caller's own `{ ticket, check, count }`. */
  bodyParams?: Record<string, number>
  /** The bar under the text, 0 to 1: the plan's steps done while the agent codes. */
  progress?: number
  /** The plan waits for the reader: the card offers Approve and Edit side by side. */
  approval?: boolean
  /**
   * "Commit in progress" (board 5) rather than "Code done" (board 4): one Commit step on the
   * bar, two sets of cards under it.
   */
  committing?: boolean
  /** The primary button, when the next step is a skill. */
  action?: StageSkillAction
  /** The primary button, when the next step is a prompt for the agent (CI red). */
  promptAction?: StagePromptAction
}

const NOW: MessageKey = 'agentInfo.stage.eyebrow.now'
const NEXT: MessageKey = 'agentInfo.stage.eyebrow.next'

/** The step and its index together, so the two cannot disagree. */
function at(stage: StageId): Pick<StageModel, 'stage' | 'index'> {
  return { stage, index: stageIndex(stage) }
}

/** "Code done" (board 4): the next step is the commit. */
const CODE_DONE: StageModel = {
  ...at('commit'),
  tone: 'accent',
  icon: 'implemented',
  eyebrowKey: 'agentInfo.stage.eyebrow.codeDone',
  titleKey: 'agentInfo.stage.commit.title',
  action: { skill: '/magic:commit', labelKey: 'agentInfo.stage.action.commit' },
}

/**
 * `in progress` READ FROM THE PHASE the skills announce (#395), or undefined to fall back on
 * the guess. The phase says which step; the terminal state still says whether the agent is
 * busy, blocked on a question or at rest.
 */
function byPhase(input: StageModelInput): StageModel | undefined {
  const { phase, state, planWaiting, plan, commits } = input
  const working = state === 'working'
  const waiting = state === 'waiting'
  switch (phase) {
    case 'prep':
      return base({ ...input, status: '', phase: undefined })
    case 'plan':
      // Waiting on the reader (a question in the pane), the plan is up for approval even when
      // the column cannot answer it itself: then only the buttons are missing.
      return base({ ...input, status: planWaiting || waiting ? 'planned' : 'planning', phase: undefined })
    case 'code': {
      const steps = plan && plan.total > 0 ? plan : undefined
      const position = steps ? { n: Math.min(steps.done + 1, steps.total), total: steps.total } : undefined
      const progress = steps ? Math.min(1, steps.done / steps.total) : undefined
      const code: Pick<StageModel, 'stage' | 'index' | 'tone' | 'icon'> = { ...at('code'), tone: 'accent', icon: 'working' }
      // Blocked on a permission prompt or a question: the "waiting" eyebrow, as without a phase.
      if (waiting) {
        return {
          ...code,
          eyebrowKey: 'agentInfo.stage.eyebrow.waiting',
          titleKey: 'agentInfo.stage.code.idleTitle',
          bodyKey: 'agentInfo.stage.code.waitingBody',
          progress,
        }
      }
      // At rest with uncommitted work and no plan step left (a session resumed by
      // `/magic:continue`, which tracks no steps and never sends `code-done`): the code is
      // there to commit, as without a phase.
      if (!working && input.uncommitted > 0 && (!steps || steps.done >= steps.total)) return CODE_DONE
      // At rest before `code-done`: it stopped mid-plan, most likely to ask something in text.
      if (!working) {
        return {
          ...code,
          eyebrowKey: NEXT,
          titleKey: 'agentInfo.stage.code.idleTitle',
          bodyKey: 'agentInfo.stage.code.pausedBody',
          progress,
        }
      }
      return {
        ...code,
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.code.title',
        bodyKey: position ? 'agentInfo.stage.code.planBody' : 'agentInfo.stage.code.body',
        bodyParams: position,
        progress,
      }
    }
    case 'code-done':
      return CODE_DONE
    case 'committing':
      // Only while the agent works, or waits on a prompt mid-commit (a permission before the
      // push): a `committing` left behind (a commit run that stopped before `committed`)
      // reads as the code done, with the commit still to run.
      if (!working && !waiting) return CODE_DONE
      return {
        ...at('commit'),
        tone: 'accent',
        icon: 'commit',
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.commit.committingTitle',
        bodyKey:
          !commits || commits <= 0
            ? 'agentInfo.stage.commit.committingFirst'
            : commits === 1
              ? 'agentInfo.stage.commit.committingCount.one'
              : 'agentInfo.stage.commit.committingCount.other',
        bodyParams: { count: commits ?? 0 },
        committing: true,
      }
    default:
      return undefined
  }
}

/** The mapping proper, before the terminal's error state is laid over it. */
function base(input: StageModelInput): StageModel {
  const { status, state, uncommitted, ciFailed, failedCheck, unresolved } = input
  const working = state === 'working'
  const waiting = state === 'waiting'

  switch (status) {
    case '':
      return {
        ...at('prep'),
        tone: 'accent',
        icon: 'working',
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.prep.title',
        bodyKey: 'agentInfo.stage.prep.body',
      }

    case 'planning':
      return {
        ...at('plan'),
        tone: 'accent',
        icon: 'working',
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.plan.writingTitle',
        bodyKey: 'agentInfo.stage.plan.writingBody',
      }

    case 'planned':
      return {
        ...at('plan'),
        tone: 'warning',
        icon: 'plan',
        eyebrowKey: 'agentInfo.stage.eyebrow.goAhead',
        titleKey: 'agentInfo.stage.plan.title',
        bodyKey: 'agentInfo.stage.plan.body',
        approval: input.planWaiting === true,
      }

    case 'in progress': {
      const phased = byPhase(input)
      if (phased) return phased
      // Working: the agent codes (or commits, board 5: the status does not tell them apart).
      if (working) {
        return {
          ...at('code'),
          tone: 'accent',
          icon: 'working',
          eyebrowKey: NOW,
          titleKey: 'agentInfo.stage.code.title',
          bodyKey: 'agentInfo.stage.code.body',
        }
      }
      // Waiting on a permission prompt or a question in the terminal: the agent is not done,
      // whatever is on disk, so the step stays Code and the card asks for an answer there.
      if (waiting) {
        return {
          ...at('code'),
          tone: 'accent',
          icon: 'working',
          eyebrowKey: 'agentInfo.stage.eyebrow.waiting',
          titleKey: 'agentInfo.stage.code.idleTitle',
          bodyKey: 'agentInfo.stage.code.waitingBody',
        }
      }
      // At rest with work on disk: the code is done, the next step is the commit.
      if (uncommitted > 0) return CODE_DONE
      // At rest with nothing written yet: still the code step, waiting on the reader.
      return {
        ...at('code'),
        tone: 'accent',
        icon: 'working',
        eyebrowKey: NEXT,
        titleKey: 'agentInfo.stage.code.idleTitle',
        bodyKey: 'agentInfo.stage.code.idleBody',
      }
    }

    case 'committed':
    case 'ready for PR':
      return {
        ...at('pr'),
        tone: 'accent',
        icon: 'pr',
        eyebrowKey: NEXT,
        titleKey: 'agentInfo.stage.pr.openTitle',
        action: { skill: '/magic:pr', labelKey: 'agentInfo.stage.action.pr' },
      }

    case 'PR created':
      if (ciFailed) {
        return {
          ...at('pr'),
          tone: 'danger',
          icon: 'alert',
          eyebrowKey: NEXT,
          titleKey: failedCheck ? 'agentInfo.stage.pr.ciFailedOn' : 'agentInfo.stage.pr.ciFailed',
          bodyKey: 'agentInfo.stage.pr.ciFailedBody',
          promptAction: { prompt: 'fixCi', labelKey: 'agentInfo.stage.action.fixCi' },
        }
      }
      return {
        ...at('pr'),
        tone: 'accent',
        icon: 'pr',
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.pr.createdTitle',
        bodyKey: 'agentInfo.stage.pr.createdBody',
      }

    case 'CI green':
      return {
        ...at('pr'),
        tone: 'success',
        icon: 'success',
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.pr.ciGreenTitle',
        bodyKey: 'agentInfo.stage.pr.ciGreenBody',
      }

    case 'in review':
      return {
        ...at('review'),
        tone: 'accent',
        icon: 'review',
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.review.waitingTitle',
        bodyKey: 'agentInfo.stage.review.waitingBody',
      }

    case 'changes requested':
      return {
        ...at('review'),
        tone: 'review',
        icon: 'review',
        eyebrowKey: NEXT,
        titleKey:
          unresolved === undefined || unresolved <= 0
            ? 'agentInfo.stage.review.changesTitle'
            : unresolved === 1
              ? 'agentInfo.stage.review.changesCount.one'
              : 'agentInfo.stage.review.changesCount.other',
        bodyKey: 'agentInfo.stage.review.changesBody',
        action: { skill: '/magic:resolve', labelKey: 'agentInfo.stage.action.resolve' },
      }

    case 'Review addressed':
      return {
        ...at('review'),
        tone: 'accent',
        icon: 'review',
        eyebrowKey: NOW,
        titleKey: 'agentInfo.stage.review.addressedTitle',
        bodyKey: 'agentInfo.stage.review.addressedBody',
      }

    case 'PR merged':
      return {
        ...at('merged'),
        tone: 'merged',
        icon: 'merged',
        eyebrowKey: NEXT,
        titleKey: 'agentInfo.stage.merged.title',
        bodyKey: 'agentInfo.stage.merged.body',
        action: { skill: '/magic:done', labelKey: 'agentInfo.stage.action.done' },
      }

    case 'done':
      // No index: the Done board has no numbered step, only the eight green segments.
      return {
        stage: 'done',
        tone: 'success',
        icon: 'done',
        eyebrowKey: 'agentInfo.stage.eyebrow.done',
        titleKey: 'agentInfo.stage.done.title',
        bodyKey: 'agentInfo.stage.done.body',
      }

    // A reviewer's statuses, which `reviewerModel.ts` reads: a reviewer has a column of its
    // own. A coder only meets one when its type was lost, and its Review step says it best.
    case 'reviewing':
    case 'reviewed':
      return base({ ...input, status: 'in review' })

    default: {
      // Exhaustive at compile time, but `/status` takes raw strings at runtime (a newer skill,
      // a typo): an unknown status reads as Prep rather than handing the column `undefined`.
      const unknown: never = status
      void unknown
      return base({ ...input, status: '' })
    }
  }
}

/**
 * The step a session is on, and what its card says and offers.
 *
 * A TERMINAL IN ERROR keeps its step — the work did not move back — but the card turns red
 * and says so. Done is the exception: once everything is closed, a dead terminal is not news.
 */
export function resolveStage(input: StageModelInput): StageModel {
  const model = base(input)
  if (input.state === 'error' && model.stage !== 'done') {
    return {
      ...model,
      tone: 'danger',
      icon: 'alert',
      eyebrowKey: NOW,
      titleKey: 'agentInfo.stage.error.title',
      bodyKey: 'agentInfo.stage.error.body',
      bodyParams: undefined,
      approval: false,
    }
  }
  return model
}

/**
 * WHETHER THE COLUMN CAN ANSWER THE PLAN'S QUESTION with two buttons (#395): an
 * `AskUserQuestion` (not a permission prompt), one question only, one choice only, readable by
 * the app, with at least the two options the buttons stand for (approve first, edit second).
 * Anything else is answered where it is asked, in the agent's own pane.
 */
export function planQuestionAnswerable(question: TrayQuestion | null | undefined): question is TrayQuestion {
  if (!question || question.kind !== 'ask' || question.unsupported || question.multiSelect) return false
  if (question.questions && question.questions.length !== 1) return false
  return question.options.length >= 2
}

/**
 * WHY A BUTTON THAT TYPES INTO THE AGENT IS LOCKED, if it is. The key is its tooltip.
 *
 * - `waiting`: Claude Code shows a permission prompt or asks a question, and a skill or a
 *   prompt followed by Return would answer it instead of running anything.
 * - `working`: Claude is still at its turn. What is typed then is queued behind it, or lost
 *   when the turn ends on a question, so the button waits for the agent to be free.
 *
 * Not `idle`, `completed` or `error`: the agent is at its prompt. Not an agent asleep either:
 * `runSkill` wakes it first.
 */
export function primaryLock(state: TerminalState | undefined): MessageKey | undefined {
  if (state === 'waiting') return 'agentInfo.stage.waitingLocked'
  if (state === 'working') return 'agentInfo.stage.workingLocked'
  return undefined
}

/**
 * The checks of a PR as the watcher last read them: the full list, or — on rows written
 * before it existed — the two capped name arrays rebuilt into the same shape, worst first.
 * Shared by the stage column and `usePRWatchCard`, so both read CI the same way.
 */
export function checkListOf(metadata: RepositoryMetadata | undefined): PRCheck[] {
  if (!metadata) return []
  return (
    metadata.prCheckList ?? [
      ...(metadata.prFailedChecks ?? []).map((name) => ({ name, state: 'failed' as const })),
      ...(metadata.prRunningChecks ?? []).map((name) => ({ name, state: 'running' as const })),
    ]
  )
}

/**
 * What the column needs to know of a PR's CI: whether it is red, and on which check. Read
 * off the watcher's snapshot, no new request. A PR the watcher has not read is not red.
 */
export function ciFailure(metadata: RepositoryMetadata | undefined): { failed: boolean; check?: string } {
  if (!metadata) return { failed: false }
  const list = checkListOf(metadata)
  const failed = checksProgress(metadata.prChecks, list).failed > 0
  return { failed, check: failed ? list.find((check) => check.state === 'failed')?.name : undefined }
}
