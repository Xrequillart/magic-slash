import type { AgentStepMark, AgentStepTone } from '@ds/desktop'
import type { MessageKey } from '../i18n'
import type { RepositoryMetadata, TerminalMetadata, TerminalState } from '../../types'
import { checkListOf, ciFailure, resolveStage, type StageModel } from './agent-info-sidebar/stageModel'
import { checksProgress } from './agent-info-sidebar/prCardModel'
import { resolveAgentType } from './agent-info-sidebar/utils'
import { authorPush, isReviewedPr, viewerVerdict } from './agent-info-sidebar/reviewerModel'

/**
 * WHERE A SESSION STANDS, as the mark at the end of its row in the left sidebar and the few
 * words of its tooltip.
 *
 * THE RIGHT COLUMN'S OWN READING, shortened: `resolveStage` decides the step and its colour,
 * and this only picks a mark and swaps its sentence for a short one. Two readings of one status would
 * end up disagreeing across the window.
 */

/** The short wording of each sentence `resolveStage` can answer with. */
export const SHORT_TITLES: Partial<Record<MessageKey, MessageKey>> = {
  'agentInfo.stage.prep.title': 'sidebar.status.prep',
  'agentInfo.stage.plan.writingTitle': 'sidebar.status.planning',
  'agentInfo.stage.plan.title': 'sidebar.status.planned',
  'agentInfo.stage.code.title': 'sidebar.status.coding',
  'agentInfo.stage.code.idleTitle': 'sidebar.status.waiting',
  'agentInfo.stage.commit.title': 'sidebar.status.codeDone',
  'agentInfo.stage.commit.committingTitle': 'sidebar.status.committing',
  'agentInfo.stage.pr.openTitle': 'sidebar.status.committed',
  'agentInfo.stage.pr.ciFailed': 'sidebar.status.ciFailed',
  'agentInfo.stage.pr.ciFailedOn': 'sidebar.status.ciFailedOn',
  'agentInfo.stage.pr.createdTitle': 'sidebar.status.prCreated',
  'agentInfo.stage.pr.ciGreenTitle': 'sidebar.status.ciGreen',
  'agentInfo.stage.review.waitingTitle': 'sidebar.status.inReview',
  'agentInfo.stage.review.changesTitle': 'sidebar.status.changes',
  'agentInfo.stage.review.changesCount.one': 'sidebar.status.changesCount.one',
  'agentInfo.stage.review.changesCount.other': 'sidebar.status.changesCount.other',
  'agentInfo.stage.review.addressedTitle': 'sidebar.status.addressed',
  'agentInfo.stage.merged.title': 'sidebar.status.merged',
  'agentInfo.stage.done.title': 'sidebar.status.done',
  'agentInfo.stage.error.title': 'sidebar.status.error',
}

export interface SessionStatus {
  key: MessageKey
  params?: Record<string, string | number>
  tone: AgentStepTone
  mark: AgentStepMark
  /** The comments left to address, on the `comments` mark only. */
  count?: number
}

function markOf({ stage, tone, titleKey }: StageModel): AgentStepMark {
  if (tone === 'danger') return 'alert'
  if (tone === 'review') return 'comments'
  if (tone === 'success') return 'success'
  if (titleKey === 'agentInfo.stage.pr.openTitle') return 'commit'
  switch (stage) {
    case 'plan': case 'commit': case 'merged': return stage
    case 'pr': case 'review': return 'pr'
    case 'done': return 'success'
    default: return 'code'
  }
}

const unresolvedOf = (repo: RepositoryMetadata | undefined) =>
  repo?.prUnresolvedThreadCount ?? repo?.prUnresolvedThreads?.length

/**
 * The pull request that speaks for the session: the one that needs somebody, or the first.
 * One that is merged or closed needs nobody, so it only speaks when it is alone.
 */
function speakingPr(metadata: TerminalMetadata | undefined): RepositoryMetadata | undefined {
  const all = Object.values(metadata?.repositoryMetadata ?? {}).filter((repo) => repo.prUrl)
  const open = all.filter((repo) => !repo.prMerged && !repo.prClosed && repo.prState !== 'merged' && repo.prState !== 'closed')
  return open.find((repo) => ciFailure(repo).failed) ?? open.find((repo) => (unresolvedOf(repo) ?? 0) > 0) ?? open[0] ?? all[0]
}

/** Undefined for a session no skill has reported on yet: there is nothing to say about it. */
export function sessionStatus(metadata: TerminalMetadata | undefined, state: TerminalState | undefined): SessionStatus | undefined {
  const status = metadata?.status ?? ''
  if (status === '' && state !== 'error') return undefined
  // A GLOBAL SESSION HAS NO STEP: whatever a skill run inside it reported (a commit, a PR),
  // the row says only what the agent is doing, and an error.
  if (resolveAgentType(metadata?.type) === 'global') {
    return state === 'error' ? { key: 'sidebar.status.error', tone: 'danger', mark: 'alert' } : undefined
  }

  // A planner's `planned` is a spec that is written, not a plan waiting for a yes.
  if (resolveAgentType(metadata?.type) === 'planner' && state !== 'error') {
    if (status === 'planning') return { key: 'sidebar.status.specWriting', tone: 'accent', mark: 'plan' }
    if (status === 'planned') return { key: 'sidebar.status.specReady', tone: 'success', mark: 'plan' }
  }

  // A reviewer's PR is somebody else's: its CI and its open threads are not news here. Asleep
  // or at rest mid-review, the row keeps the PR mark; the agent at work or asking something is
  // drawn by `Agent` itself, over any mark.
  if (resolveAgentType(metadata?.type) === 'reviewer') {
    // The author pushed to a PR it reviewed (#406): the commit mark, blue, before the check.
    if (Object.values(metadata?.repositoryMetadata ?? {}).some((repo) => isReviewedPr(repo) && authorPush(repo, status))) {
      return { key: 'sidebar.status.newCommits', tone: 'accent', mark: 'commit' }
    }
    const reviewed = Object.values(metadata?.repositoryMetadata ?? {}).filter(isReviewedPr)
    if (status === 'reviewed' && reviewed.some((repo) => repo.prMerged || repo.prState === 'merged')) {
      return { key: 'sidebar.status.merged', tone: 'merged', mark: 'merged' }
    }
    if (status === 'reviewed' && reviewed.some((repo) => viewerVerdict(repo) === 'approved' && !repo.prClosed && repo.prState !== 'closed')) {
      return { key: 'sidebar.status.approved', tone: 'success', mark: 'success' }
    }
    if (status === 'reviewed') return { key: 'sidebar.status.reviewed', tone: 'success', mark: 'success' }
    if (state !== 'error') return { key: 'sidebar.status.reviewing', tone: 'accent', mark: 'pr' }
  }

  const pr = speakingPr(metadata)
  const ci = ciFailure(pr)
  const unresolved = unresolvedOf(pr)
  const model = resolveStage({
    status,
    state,
    // Git is polled for the session on screen only. The skills announce `code-done` anyway.
    uncommitted: 0,
    ciFailed: ci.failed,
    failedCheck: ci.check,
    unresolved,
    phase: metadata?.phase,
  })

  if (model.titleKey === 'agentInfo.stage.pr.createdTitle') {
    const checks = checksProgress(pr?.prChecks, checkListOf(pr))
    if (checks.running > 0) {
      return { key: 'sidebar.status.ciRunning', params: { done: checks.done, total: checks.total }, tone: 'muted', mark: 'running' }
    }
  }

  const openPr = pr !== undefined && !pr.prMerged && !pr.prClosed && pr.prState !== 'merged' && pr.prState !== 'closed'
  const calm = (model.stage === 'pr' || model.stage === 'review') && model.tone !== 'danger' && model.tone !== 'review'

  // Conflicts block the merge, approved or not: they come before the approval. A red CI and
  // comments to address come before them, since fixing those usually moves the branch anyway.
  // `prMergeable` is absent while GitHub has not computed it: only `false` means conflicts.
  if (calm && openPr && pr.prMergeable === false) {
    return { key: 'sidebar.status.conflicts', tone: 'review', mark: 'conflicts' }
  }

  // An open PR GitHub holds approved, with nothing red or left to address: ready to merge.
  if (calm && openPr && pr.prReviewStatus === 'approved') {
    return { key: 'sidebar.status.approved', tone: 'success', mark: 'success' }
  }

  const key = SHORT_TITLES[model.titleKey] ?? model.titleKey
  const mark = markOf(model)
  return {
    key,
    params: { count: unresolved ?? 0, check: ci.check ?? '' },
    ...pullRequestLook(key, model.tone, mark),
    count: mark === 'comments' ? unresolved : undefined,
  }
}

/**
 * A PULL REQUEST'S LOOK on the row: four colours and one glyph per status. Grey while it
 * waits on somebody else (a review, a re-review), orange when it waits on you (a red CI, like
 * comments and conflicts), green approved, purple merged. The right column keeps its own
 * colours: there a red CI stays red.
 */
const WAITING_ON_REVIEW: ReadonlySet<MessageKey> = new Set<MessageKey>([
  'sidebar.status.prCreated',
  'sidebar.status.ciGreen',
  'sidebar.status.inReview',
  'sidebar.status.addressed',
])

function pullRequestLook(key: MessageKey, tone: StageModel['tone'], mark: AgentStepMark): { tone: AgentStepTone; mark: AgentStepMark } {
  if (WAITING_ON_REVIEW.has(key)) return { tone: 'muted', mark: 'review' }
  if (key === 'sidebar.status.ciFailed' || key === 'sidebar.status.ciFailedOn') return { tone: 'review', mark: 'alert' }
  return { tone, mark }
}

/**
 * The statuses the left column marks on a session at rest. Those that wait on the person: a
 * plan to approve, a pause mid-code waiting for an answer, code done to test and commit, a red
 * CI, review comments to address, conflicts, new commits to review again, an agent stopped on
 * an error. And every step of an open pull request, in grey while it waits on somebody else,
 * so its whole life reads on the row. The rest (preparing, coding, committed, done…) asks
 * nothing of anyone and stays in the tooltip only. An agent at work keeps its loader, one
 * asking a question its bubble, and one done with a prompt its green tick: those are its state,
 * not its status.
 */
const MARKED_ON_THE_ROW: ReadonlySet<MessageKey> = new Set<MessageKey>([
  'sidebar.status.planned',
  'sidebar.status.waiting',
  'sidebar.status.codeDone',
  'sidebar.status.ciFailed',
  'sidebar.status.ciFailedOn',
  'sidebar.status.changes',
  'sidebar.status.changesCount.one',
  'sidebar.status.changesCount.other',
  'sidebar.status.newCommits',
  'sidebar.status.error',
  // The PR's outcome: approved, it waits for a merge; merged, for /magic:done or a close.
  'sidebar.status.approved',
  'sidebar.status.merged',
  'sidebar.status.conflicts',
  // A pull request waiting on somebody else: grey, see `pullRequestLook`.
  'sidebar.status.ciRunning',
  'sidebar.status.prCreated',
  'sidebar.status.ciGreen',
  'sidebar.status.inReview',
  'sidebar.status.addressed',
])

/** Whether the status is marked on the row. */
export function marksTheRow(status: SessionStatus | undefined): boolean {
  return status !== undefined && MARKED_ON_THE_ROW.has(status.key)
}
