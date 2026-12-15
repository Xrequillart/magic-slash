import { stageIndex, type StageId, type StageTone } from '@ds/desktop/stage'
import { checksProgress } from './prCardModel'
import type { MessageKey } from '../../i18n'
import type { PRCheck, RepositoryMetadata, TerminalMetadata, TerminalState } from '../../../types'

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
export type StageIcon = 'working' | 'plan' | 'implemented' | 'pr' | 'alert' | 'review' | 'merged' | 'done' | 'success'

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

/** The mapping proper, before the terminal's error state is laid over it. */
function base({ status, state, uncommitted, ciFailed, failedCheck, unresolved }: StageModelInput): StageModel {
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
      }

    case 'in progress':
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
      if (uncommitted > 0) {
        return {
          ...at('commit'),
          tone: 'accent',
          icon: 'implemented',
          eyebrowKey: 'agentInfo.stage.eyebrow.codeDone',
          titleKey: 'agentInfo.stage.commit.title',
          action: { skill: '/magic:commit', labelKey: 'agentInfo.stage.action.commit' },
        }
      }
      // At rest with nothing written yet: still the code step, waiting on the reader.
      return {
        ...at('code'),
        tone: 'accent',
        icon: 'working',
        eyebrowKey: NEXT,
        titleKey: 'agentInfo.stage.code.idleTitle',
        bodyKey: 'agentInfo.stage.code.idleBody',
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

    default: {
      // Exhaustive at compile time, but `/status` takes raw strings at runtime (a newer skill,
      // a typo): an unknown status reads as Prep rather than handing the column `undefined`.
      const unknown: never = status
      void unknown
      return base({ status: '', state, uncommitted, ciFailed, failedCheck, unresolved })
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
    }
  }
  return model
}

/**
 * WHY THE PRIMARY BUTTON IS LOCKED, if it is: while Claude Code shows a permission prompt or
 * asks a question (`waiting`), typing a skill or a prompt followed by Return would answer
 * that prompt instead of running anything. The key is the button's tooltip.
 */
export function primaryLock(state: TerminalState | undefined): MessageKey | undefined {
  return state === 'waiting' ? 'agentInfo.stage.waitingLocked' : undefined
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
