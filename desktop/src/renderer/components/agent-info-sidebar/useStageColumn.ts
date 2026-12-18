import type {
  CardCollapse,
  ChangesCardProps,
  CoderRepository,
  CoderStageContent,
  CommitCardProps,
  CurrentStepCardProps,
  FoldedFooterProps,
  RunningScriptsCardProps,
  PRWatchCardProps,
  ReviewCommentsSectionProps,
  StageId,
  TicketSummaryCardProps,
  TicketSummaryLine,
  TicketSummaryStat,
  TicketCardProps,
  TitleAgentCardProps,
  ToVerifyCardProps,
  ContextAgentCardProps,
  IconComponent,
  PlanCardProps,
  SetupChecklistCardProps,
  StepStatusItem,
} from '@ds/desktop'
import { useState } from 'react'
import { STAGE_IDS, STAGE_TOTAL, nextStageIndex, remainingAfterNext } from '@ds/desktop'
import {
  Archive,
  Bot,
  CircleCheck,
  ClipboardCheck,
  GitCommitHorizontal,
  GitPullRequest,
  Loader2,
  MessageSquare,
  PartyPopper,
  Sparkles,
  TriangleAlert,
} from '@ds/desktop/icons'
import { useStore } from '../../store'
import { useLocale, type MessageKey, type Translate } from '../../i18n'
import {
  checkListOf,
  ciFailure,
  planQuestionAnswerable,
  primaryLock,
  resolveStage,
  type StageIcon,
  type StageModel,
  type WorkflowStatus,
} from './stageModel'
import { usePendingQuestion } from '../../hooks/usePendingQuestion'
import { usePlan } from '../../hooks/usePlan'
import { useAnswerQuestion } from './useAnswerQuestion'
import { runCommand, useIsRunning } from './commandRuns'
import { useRepoStanding } from './useRepoStanding'
import { usePRWatchCard } from './usePRWatchCard'
import { usePRComments } from './usePRComments'
import { useReviewComments } from './useReviewComments'
import { shouldShowSection } from './reviewCommentsModel'
import { useRunningScripts } from './useRunningScripts'
import { useTicketHeader, type TicketHeaderView } from './useTicketHeader'
import { prUrlParts } from './prBadges'
import { ciSummary, checksProgress, diffFigure } from './prCardModel'
import { repoStanding } from './repoStanding'
import { commitsOutByDefault, formatRelativeDate, isCommitsOpen, isToVerifyDone, toVerifyOutByDefault, type CommitsFold } from './utils'
import type { RepoGitData } from './types'
import type { AgentPlan, RepositoryMetadata, TerminalMetadata, TerminalState } from '../../../types'
import type { TaskSelection } from '../../utils/taskSelection'

/**
 * THE DATA OF THE STAGE-DRIVEN COLUMN (#394), for a coder agent: the identity header, the
 * current step and its next action, the step's own cards and the folded footer — all as
 * `SidebarAgentCoderInfo`'s props. WHICH cards a step shows, their order and their look are
 * the design system's; this only answers what each one says.
 *
 * A HOOK CALLED ONCE, unconditionally, for the inspected agent. The PR watcher and the
 * running scripts both need hooks, and hooks cannot run per repository in a `.map()`: so
 * the column describes ONE repository, the one picked in the header's switcher (`shownPath`):
 * its branch, its files, its commits and its PR. The step, the ticket, the plan and the test
 * list are the AGENT's and do not move with it.
 *
 * NOTHING IS MEMOISED. Every prop is rebuilt from the store's metadata on each render, so
 * a status change moves the step, the card and the buttons in the very next render.
 *
 * `undefined` when the agent has no configured repository: the column then keeps its older
 * arrangement, which is the one with the box that attaches a repository.
 */

interface StageColumnInput {
  /** The inspected agent. '' when none, which returns `undefined`. */
  agentId: string
  agentName: string
  metadata: TerminalMetadata | undefined
  state: TerminalState | undefined
  /** The agent's configured repositories, the primary first. */
  repoPaths: string[]
  /** The one the column shows, among `repoPaths`. */
  shownPath: string | undefined
  onShowRepository: (path: string) => void
  archive: TitleAgentCardProps['archive']
  /** Each of them as the older column builds it — reused for its header, diff and commits. */
  repositories: CoderRepository[]
  repoGitData: Record<string, RepoGitData>
  /** The four-fact card's arguments: ticket badge, status picker, title. */
  ticketCard: TitleAgentCardProps
  taskSelection: TaskSelection | null
  toVerify: ToVerifyCardProps | undefined
  /** The usage card's arguments, or undefined when usage is switched off. */
  usage: ContextAgentCardProps | undefined
  /**
   * The primary repository's `commit.pushAfterCommit`: "Push to origin" is drawn as the step
   * after the commits only when /magic:commit will actually push (#395).
   */
  pushAfterCommit?: boolean
  /**
   * A GLOBAL SESSION (`type: 'global'`), about no ticket in particular: no step, no ticket
   * slot, no plan, no pull request. The header, the commands, the commits and the files stay.
   */
  global?: boolean
  /** The header's "global session" switch. */
  scope?: TitleAgentCardProps['scope']
  /** The column is open and describes a coder: off, nothing is read for it. */
  enabled: boolean
  t: Translate
}

export interface StageColumnProps {
  stage: StageId
  identity: TitleAgentCardProps
  /** The current step. Undefined for a global session, which has none. */
  currentStep?: CurrentStepCardProps
  /** A global session's own cards, in place of the step's. */
  contentOverride?: readonly CoderStageContent[]
  pullRequest?: PRWatchCardProps
  /** Review's comments, above the pull request card (#396). Undefined: no section. */
  reviewComments?: ReviewCommentsSectionProps
  changes?: ChangesCardProps
  /** The test list, folded by the step (`toVerifyOutByDefault`). */
  toVerify?: ToVerifyCardProps
  summary?: TicketSummaryCardProps
  /** Prep's setup checklist (#395). */
  setup?: SetupChecklistCardProps
  /** The plan: a proposal on Plan, a to-do on Code (#395). */
  plan?: PlanCardProps
  /** What is still to come after the commits being written: "Push to origin". */
  commitsPending?: StepStatusItem[]
  /** The commits card folds: shut by default once the pull request is open. */
  commitsCollapse: CardCollapse
  /** The commits card before the first commit. */
  commitsEmpty: { label: string; hint?: string }
  footer: FoldedFooterProps
  scripts: RunningScriptsCardProps
}

/** What a global session's column shows under its header, whatever a skill reported. */
const GLOBAL_CONTENT: readonly CoderStageContent[] = ['toVerify', 'changes']

/** The tile's mark, per meaning. */
/** The uncommitted files drawn before the rest folds. */
const SHOWN_FILES = 5

const ICONS: Record<StageIcon, IconComponent> = {
  working: Loader2,
  plan: ClipboardCheck,
  implemented: Sparkles,
  commit: GitCommitHorizontal,
  pr: GitPullRequest,
  alert: TriangleAlert,
  review: MessageSquare,
  merged: Archive,
  done: PartyPopper,
  success: CircleCheck,
}

/** The button's mark, per skill. */
const SKILL_ICONS: Record<NonNullable<StageModel['action']>['skill'], IconComponent> = {
  '/magic:commit': GitCommitHorizontal,
  '/magic:pr': GitPullRequest,
  '/magic:resolve': Bot,
  '/magic:done': Archive,
}

const NAME_KEYS: Record<StageId, MessageKey> = {
  prep: 'agentInfo.stage.name.prep',
  plan: 'agentInfo.stage.name.plan',
  code: 'agentInfo.stage.name.code',
  commit: 'agentInfo.stage.name.commit',
  pr: 'agentInfo.stage.name.pr',
  review: 'agentInfo.stage.name.review',
  merged: 'agentInfo.stage.name.merged',
  done: 'agentInfo.stage.name.done',
}

/** Whether the PR is merged, by the watcher's word or the workflow's. */
/**
 * The identity header's ticket card: the tracker's mark and the id, the ticket's title as
 * its tracker spells it and its tracker status (no assignee: the header has no use for it). Undefined while the agent has
 * no ticket, which leaves the header its "add a ticket" badge. Before the tracker answers
 * (or when it cannot), the title falls back to the agent's, its "394: " prefix dropped.
 */
function linkedTicketCard(
  metadata: TerminalMetadata | undefined,
  taskSelection: TaskSelection | null,
  header: TicketHeaderView,
  onOpen: (() => void) | undefined,
): TicketCardProps | undefined {
  const id = metadata?.ticketId?.trim().replace(/^#/, '')
  if (!id || !onOpen) return undefined
  const tracker = taskSelection?.tracker ?? (/^\d+$/.test(id) ? 'github' : 'jira')
  const ticketId = tracker === 'github' ? `#${id}` : id.toUpperCase()
  const fallback = (metadata?.title ?? '').replace(new RegExp(`^#?${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`, 'i'), '')
  return {
    tracker,
    ticketId,
    title: header.title ?? (fallback || ticketId),
    status: header.trackerStatus ? { ...header.trackerStatus, strength: 'soft' } : undefined,
    onOpen,
  }
}

function isMerged(metadata: RepositoryMetadata | undefined, status: WorkflowStatus): boolean {
  return metadata?.prState === 'merged' || metadata?.prMerged === true || status === 'PR merged' || status === 'done'
}

export function useStageColumn({
  agentId,
  agentName,
  metadata,
  state,
  repoPaths,
  shownPath,
  onShowRepository,
  archive,
  repositories,
  repoGitData,
  ticketCard,
  taskSelection,
  toVerify,
  usage,
  pushAfterCommit,
  global = false,
  scope,
  enabled,
  t,
}: StageColumnInput): StageColumnProps | undefined {
  const locale = useLocale()
  const openCloseAgentModal = useStore((s) => s.openCloseAgentModal)
  const isRunning = useIsRunning(agentId)
  // The commits card's fold, per agent and repository. In memory only: a restart goes back to
  // the default.
  const [commitsFolds, setCommitsFolds] = useState<Record<string, CommitsFold | undefined>>({})
  // The same, for the test list and the files changed. The rule of each default is below.
  const [toVerifyFolds, setToVerifyFolds] = useState<Record<string, CommitsFold | undefined>>({})
  const [changesFolds, setChangesFolds] = useState<Record<string, CommitsFold | undefined>>({})

  const status: WorkflowStatus = metadata?.status ?? ''
  const primaryPath = shownPath
  const primary = repositories.find((repo) => repo.id === primaryPath)
  const primaryGit = primaryPath ? repoGitData[primaryPath] : undefined

  // The PR: the shown repository's, or else the first one, which the step still needs to know
  // about. Its cards are drawn only when it is the shown repository's.
  const hasPr = (path: string | undefined) => Boolean(path && metadata?.repositoryMetadata?.[path]?.prUrl)
  const prPath = hasPr(primaryPath) ? primaryPath : repoPaths.find(hasPr)
  const prOnScreen = prPath === primaryPath
  const prMetadata = prPath ? metadata?.repositoryMetadata?.[prPath] : undefined
  const prUrl = prMetadata?.prUrl

  // A global session's repository card. Run for every agent (React's rule), drawn only there.
  const standing = useRepoStanding({
    agentId,
    path: primaryPath,
    repoName: primary?.header.name ?? '',
    git: primaryGit,
    repoMetadata: primaryPath ? metadata?.repositoryMetadata?.[primaryPath] : undefined,
    state,
    t,
  })

  // Every hook runs, whatever the agent: React's rule. Their results are dropped below
  // when there is nothing for them to describe.
  // The plan /magic:start wrote, and the question the agent may be blocked on (#395).
  // Read nothing while the column is off: an empty id subscribes to nothing.
  const liveId = enabled ? agentId : ''
  const agentPlan = usePlan(liveId)
  const question = usePendingQuestion(liveId)
  // The order /magic:start asks it in: 0 approves the plan, 1 asks for changes.
  const { busy: answeringPlan, answer: answerPlan } = useAnswerQuestion(agentId, question, t)

  // ── The step ──────────────────────────────────────────────────────────────────────
  // Worked out BEFORE the remaining hooks, from plain data: whether the step is Review
  // decides what the comments reader and the pull request card are asked for (#396).
  const uncommitted = repoPaths.reduce((sum, path) => {
    const stats = repoGitData[path]?.stats
    return sum + (stats?.isGitRepo ? stats.filesChanged : 0)
  }, 0)
  const ci = ciFailure(prMetadata)
  const unresolved = prMetadata?.prUnresolvedThreadCount ?? prMetadata?.prUnresolvedThreads?.length
  const phase = metadata?.phase ?? undefined
  const plan = agentPlan && agentPlan.steps.length > 0 ? agentPlan : undefined
  // The column answers the plan's question only when it is the plan's: the agent announced
  // the plan phase, the plan is on screen, and the question is a plain two-way choice.
  const planWaiting = phase === 'plan' && Boolean(plan) && planQuestionAnswerable(question)
  const stepsDone = plan ? plan.steps.filter((step) => step.status === 'done').length : 0
  const branchCommits = primaryGit?.commits?.commits.length ?? 0
  const model = resolveStage({
    status,
    state,
    uncommitted,
    ciFailed: ci.failed,
    failedCheck: ci.check,
    unresolved,
    phase,
    planWaiting,
    plan: plan ? { done: stepsDone, total: plan.steps.length } : undefined,
    commits: branchCommits,
  })

  // ── The review's comments (#396) ──────────────────────────────────────────────────
  // ONE reader of the PR's threads for the whole column. On the steps that show the pull
  // request (PR and Review) it reads up front, so every comment is listed in the section and
  // the card's fold draws from it too; at any other step the card keeps its own reader.
  const prShown = model.stage === 'pr' || model.stage === 'review'
  const commentsFeed = usePRComments({ prUrl: prUrl ?? '', metadata: prMetadata, enabled: enabled && prShown })
  const showReviewComments = shouldShowSection(model.stage, commentsFeed.threads)
  // With the section on screen, the card moves under it, compact and without its fold:
  // the threads would otherwise be listed twice.
  const pullRequestCard = usePRWatchCard({
    prUrl: prUrl ?? '',
    agentId,
    metadata: prMetadata,
    comments: prShown ? commentsFeed : undefined,
    underReviewSection: showReviewComments,
  })
  const reviewComments = useReviewComments({
    prUrl: prUrl ?? '',
    agentId,
    feed: commentsFeed,
    show: showReviewComments,
    locked: Boolean(primaryLock(state)),
    waiting: state === 'waiting',
  })
  // Every attached repository's scripts, not only the one shown: a server keeps running
  // when the column switches to another repository, and has to stay within reach.
  const scripts = useRunningScripts({ repoPath: repoPaths, agentId })
  const ticketHeader = useTicketHeader({ taskSelection, status, enabled: enabled && Boolean(primary) })
  const trackerStatus = ticketHeader.trackerStatus

  if (!agentId || !primary || !primaryPath) return undefined

  const ticketLabel = metadata?.ticketId ? ticketCard.ticket?.children : undefined
  const params = {
    ticket: ticketLabel ?? t('agentInfo.stage.theTicket'),
    check: ci.check ?? '',
    count: unresolved ?? 0,
  }
  const titleParams = model.stage === 'done' ? { ...params, ticket: ticketLabel ?? t('agentInfo.stage.theTicketStart') } : params
  const bodyParams = model.bodyParams ? { ...params, ...model.bodyParams } : params

  const index = model.index
  const next = index !== undefined ? nextStageIndex(index) : undefined
  const nextStage = next !== undefined ? STAGE_IDS[next - 1] : undefined
  const allDone = t('agentInfo.stage.allDone')
  // THE SUBLINE'S TIME, only where the app holds a date for it. Committed (board 6): the last
  // commit's date, from the branch's polled git log (newest first). The other boards' times
  // ("for 42 min", "merged 3 min ago") have no source: nothing records when the workflow
  // status or the terminal state last changed, and the PR watcher does not keep `mergedAt`.
  const lastCommit = primaryGit?.commits?.commits[0]
  const committedAgo =
    (status === 'committed' || status === 'ready for PR') && lastCommit?.relativeDate
      ? formatRelativeDate(lastCommit.relativeDate, t)
      : undefined
  const subline =
    index === undefined
      ? ''
      : committedAgo
        ? t('agentInfo.stage.sublineCommitted', { n: index, total: STAGE_TOTAL, ago: committedAgo })
        : t('agentInfo.stage.subline', { n: index, total: STAGE_TOTAL })
  const stepper: CurrentStepCardProps['stepper'] =
    index === undefined
      ? { total: STAGE_TOTAL, doneTitle: allDone, label: allDone }
      : {
          index,
          total: STAGE_TOTAL,
          name: t(NAME_KEYS[model.stage]),
          subline,
          nextLabel: t('agentInfo.stage.next'),
          nextName: nextStage ? t(NAME_KEYS[nextStage]) : undefined,
          label: subline,
        }

  const action = model.action
  const promptAction = model.promptAction
  // The button turns until its command is over or the step changes: the step is in its name.
  // Not while the agent waits for an answer: then the button is locked, and says why.
  const runKey = `${model.stage}:${action?.skill ?? promptAction?.prompt ?? ''}`
  const busy = isRunning(runKey) && state !== 'waiting'
  // Locked while Claude Code waits on an answer in the terminal: the text would answer it.
  const lockKey = primaryLock(state)
  // A question pending is also said under the button, not only in its tooltip: it is the one
  // lock the reader has to act on.
  const lock = lockKey
    ? { disabled: true, title: t(lockKey), note: state === 'waiting' ? t('agentInfo.stage.questionPending') : undefined }
    : {}
  const send = (text: string, name?: string) => void runCommand(agentId, runKey, text, t, name)
  // "Fix the CI" (board 7): no skill does it on demand (`/magic:pr` only fixes CI inside its
  // own watch loop), so it is a prompt, naming the PR and its failed checks.
  const failedChecks = checkListOf(prMetadata)
    .filter((check) => check.state === 'failed')
    .map((check) => check.name)
  const fixCiPrompt = failedChecks.length > 0
    ? t('agentInfo.stage.fixCi.prompt', { pr: prUrl ?? '', checks: failedChecks.join(', ') })
    : t('agentInfo.stage.fixCi.promptNoCheck', { pr: prUrl ?? '' })
  // The review's remarks, counted as the board words them; the plan's own body without any.
  const reviewNotes = plan?.reviewNotes.length ?? 0
  const body = model.approval && reviewNotes > 0
    ? t(reviewNotes === 1 ? 'agentInfo.stage.plan.reviewedBody.one' : 'agentInfo.stage.plan.reviewedBody.other', { count: reviewNotes })
    : model.bodyKey ? t(model.bodyKey, bodyParams) : undefined
  const currentStep: CurrentStepCardProps = {
    label: t('agentInfo.stage.label'),
    stepper,
    tone: model.tone,
    icon: ICONS[model.icon],
    eyebrow: t(model.eyebrowKey),
    title: t(model.titleKey, titleParams),
    body,
    progress: model.progress,
    doneSteps:
      index !== undefined && index > 1
        ? STAGE_IDS.slice(0, index - 1)
            .map((id) => t(NAME_KEYS[id]))
            .join(', ')
        : undefined,
    moreLabel:
      index !== undefined && remainingAfterNext(index, STAGE_TOTAL) > 0
        ? t(remainingAfterNext(index, STAGE_TOTAL) === 1 ? 'agentInfo.stage.thenMore.one' : 'agentInfo.stage.thenMore.other', {
            count: remainingAfterNext(index, STAGE_TOTAL),
          })
        : undefined,
    primary: model.approval
      ? {
          label: t('agentInfo.stage.action.approvePlan'),
          busy: answeringPlan,
          onClick: () => answerPlan(0),
        }
      : action
      ? {
          label: t(action.labelKey),
          skill: action.skill,
          icon: SKILL_ICONS[action.skill],
          busy,
          ...lock,
          onClick: () => send(action.skill),
        }
      : promptAction && prUrl
        ? {
            label: t(promptAction.labelKey),
            busy,
            ...lock,
            onClick: () => send(fixCiPrompt, t(promptAction.labelKey)),
          }
        : model.stage === 'done'
          ? {
              label: t('agentInfo.stage.action.closeAgent'),
              onClick: () => openCloseAgentModal({ terminalId: agentId, terminalName: agentName }),
            }
          : undefined,
    // Approve / Edit (board 2) answer the question the agent asks about its plan, side by side.
    // Edit picks the second option: the agent then waits for the changes in its own pane, the
    // chat or the terminal beside this column, which is where the reader types them.
    // "Start #413, next in the epic" (board 10) is not drawn: the app knows of no next ticket.
    secondary: model.approval
      ? [{ label: t('agentInfo.stage.action.editPlan'), disabled: answeringPlan, onClick: () => answerPlan(1) }]
      : undefined,
    pair: model.approval || undefined,
  }

  // ── The header ────────────────────────────────────────────────────────────────────
  const identity: TitleAgentCardProps = {
    repo: {
      name: primary.header.name,
      color: primary.header.color,
      branch: primary.branch,
      branchLoading: !primary.branch && !primaryGit,
      standing: global ? standing : undefined,
      scripts: primary.header.scripts,
      editor: primary.header.editor,
      remote: primary.header.remote,
      remove: primary.header.remove,
      switcher: {
        label: t('agentInfo.repoSwitcher.label'),
        repos: repositories.map((repo) => ({
          id: repo.id,
          name: repo.header.name,
          color: repo.header.color,
          ...repoStanding(metadata?.repositoryMetadata?.[repo.id], repoGitData[repo.id], t),
        })),
        selectedId: primaryPath,
        onSelect: onShowRepository,
      },
    },
    sessionLabel: t(global ? 'agentInfo.stage.sessionGlobal' : 'agentInfo.stage.sessionCode'),
    // The model the agent runs on, beside the session pill: the usage card's own reading.
    sessionMeta: usage?.model,
    archive,
    // A global session has no ticket: no badge, no card, no tracker pill.
    ticket: global ? undefined : ticketCard.ticket,
    trackerStatus: global ? undefined : trackerStatus,
    linkedTicket: global ? undefined : linkedTicketCard(metadata, taskSelection, ticketHeader, ticketCard.ticket?.onClick),
    title: ticketCard.title,
    description: ticketCard.description,
    scope,
  }

  // ── The step's cards ──────────────────────────────────────────────────────────────
  const filesChanged = primaryGit?.stats?.isGitRepo ? primaryGit.stats.filesChanged : 0
  // Out by default, at every step: folding them is the reader's call.
  const changesKey = `${agentId}:${primaryPath}`
  const changesOpen = isCommitsOpen(changesFolds[changesKey], true)
  const changes: ChangesCardProps | undefined =
    primary.changes && filesChanged > 0
      ? {
          additions: primary.changes.additions,
          deletions: primary.changes.deletions,
          files: primary.changes.files,
          onOpenFile: primary.changes.onOpenFile,
          // From the Commit step on, the files are what is LEFT uncommitted: said so.
          title: t(
            !['prep', 'plan', 'code'].includes(model.stage)
              ? filesChanged === 1 ? 'agentInfo.stage.changes.uncommitted.one' : 'agentInfo.stage.changes.uncommitted.other'
              : filesChanged === 1 ? 'agentInfo.stage.changes.files.one' : 'agentInfo.stage.changes.files.other',
            { count: filesChanged },
          ),
          fold: {
            shown: SHOWN_FILES,
            label: t(
              primary.changes.files.length - SHOWN_FILES === 1 ? 'agentInfo.stage.changes.more.one' : 'agentInfo.stage.changes.more.other',
              { count: primary.changes.files.length - SHOWN_FILES },
            ),
            lessLabel: t('agentInfo.commitsLess'),
          },
          collapse: {
            open: changesOpen,
            label: t(changesOpen ? 'usage.minimize' : 'usage.expand'),
            onToggle: () => setChangesFolds((previous) => ({ ...previous, [changesKey]: { open: !changesOpen, byDefault: true } })),
          },
        }
      : undefined

  // The test list's fold is the STEP's: out on Code done, folded once the commit is under way.
  // A press holds until that default changes (another step, the last box ticked).
  const toVerifyByDefault = toVerifyOutByDefault(model.stage, model.committing === true, isToVerifyDone(toVerify?.items ?? []))
  const toVerifyOpen = isCommitsOpen(toVerifyFolds[agentId], toVerifyByDefault)
  const stagedToVerify: ToVerifyCardProps | undefined = toVerify && {
    ...toVerify,
    collapse: {
      open: toVerifyOpen,
      label: t(toVerifyOpen ? 'usage.minimize' : 'usage.expand'),
      onToggle: () => setToVerifyFolds((previous) => ({ ...previous, [agentId]: { open: !toVerifyOpen, byDefault: toVerifyByDefault } })),
    },
  }

  const summary = buildSummary({
    stage: model.stage,
    status,
    prUrl,
    prMetadata,
    baseBranch: primaryGit?.commits?.baseBranch,
    commitCount: branchCommits,
    toVerify,
    ticketLabel,
    trackerLabel: trackerStatus?.label,
    trackerDone: ticketHeader.finished === true,
    locale,
    t,
  })

  // ── The footer ────────────────────────────────────────────────────────────────────
  const commitsCard: CommitCardProps | undefined =
    (primary.commits && {
      ...primary.commits,
      label: t(branchCommits === 1 ? 'agentInfo.stage.summary.commits.one' : 'agentInfo.stage.summary.commits.other', { count: branchCommits }),
      summary: primaryGit?.commits?.commits.every((commit) => commit.isPushed) ? t('agentInfo.stage.commits.pushed') : undefined,
    }) ??
    (primaryGit?.commits
      ? { label: t('agentInfo.commits'), commits: [], onCopyHash: () => undefined }
      : undefined)
  const ticketOpen = ticketCard.ticket?.onClick
  const footer: FoldedFooterProps = {
    toVerifyValue: toVerify && toVerify.items.length > 0
      ? t('agentInfo.stage.footer.tally', {
          checked: toVerify.items.filter((item) => item.checked).length,
          total: toVerify.items.length,
        })
      : undefined,
    // The ticket, read by its tracker: "Ticket #412 · In Progress". Opens onto its title and
    // the same Tasks view the header's ticket chip opens.
    ticket: ticketLabel
      ? {
          label: t('agentInfo.stage.footer.ticket', { ticket: ticketLabel }),
          value: trackerStatus?.label,
          content: {
            title: ticketCard.title.value || undefined,
            open: ticketOpen ? { label: t('agentInfo.stage.footer.openTicket'), onClick: ticketOpen } : undefined,
          },
        }
      : undefined,
    commits: commitsCard
      ? {
          label: t('agentInfo.stage.footer.commits'),
          value: branchCommits > 0 ? String(branchCommits) : t('agentInfo.stage.footer.none'),
          content: commitsCard,
        }
      : undefined,
    usage: usage
      ? {
          label: t('agentInfo.stage.footer.usage'),
          value: usageValue(usage, t),
          content: usage,
        }
      : undefined,
  }

  // ── The cards of Prep, Plan and Code (#395) ────────────────────────────────────────
  const setup = model.stage === 'prep' && phase === 'prep'
    ? buildSetup({
        metadata,
        ticketLabel,
        header: ticketHeader,
        repoName: primary.header.name,
        baseBranch: primaryGit?.commits?.baseBranch ?? metadata?.baseBranch,
        t,
      })
    : undefined
  const planCard = plan && (model.stage === 'plan' || model.stage === 'code')
    ? buildPlanCard(plan, model.stage === 'plan' ? 'proposal' : 'todo', t)
    : undefined
  const commitsPending: StepStatusItem[] | undefined = model.committing && pushAfterCommit
    ? [{ label: t('agentInfo.stage.commit.push'), state: 'pending', detail: t('agentInfo.stage.commit.pushNext') }]
    : undefined

  const commitsKey = `${agentId}:${primaryPath}`
  const commitsByDefault = commitsOutByDefault(hasPr(primaryPath), model.committing === true, branchCommits)
  const commitsOpen = isCommitsOpen(commitsFolds[commitsKey], commitsByDefault)
  const commitsCollapse: CardCollapse = {
    open: commitsOpen,
    label: t(commitsOpen ? 'usage.minimize' : 'usage.expand'),
    onToggle: () => setCommitsFolds((previous) => ({ ...previous, [commitsKey]: { open: !commitsOpen, byDefault: commitsByDefault } })),
  }

  if (global) {
    // No step: the commands, the test list and the files, whatever the status. No commits
    // card: a session about no ticket has no branch of its own to follow.
    return {
      stage: 'code',
      identity,
      contentOverride: GLOBAL_CONTENT,
      changes,
      toVerify: stagedToVerify,
      commitsPending,
      commitsCollapse,
      commitsEmpty: { label: t('agentInfo.stage.commits.empty'), hint: t('agentInfo.stage.commits.emptyHint') },
      footer,
      scripts,
    }
  }
  return {
    stage: model.stage,
    identity,
    currentStep,
    pullRequest: prUrl && prOnScreen ? pullRequestCard : undefined,
    reviewComments: prUrl && prOnScreen ? reviewComments : undefined,
    changes,
    toVerify: stagedToVerify,
    summary,
    setup,
    plan: planCard,
    commitsPending,
    commitsCollapse,
    commitsEmpty: { label: t('agentInfo.stage.commits.empty'), hint: t('agentInfo.stage.commits.emptyHint') },
    footer,
    scripts,
  }
}

/**
 * PREP'S CHECKLIST, FROM WHAT THE APP HAS SEEN (board 1). No skill pings each item, so every
 * row is derived, and a row the app cannot vouch for is left out rather than ticked: the
 * ticket read (the agent carries its id), taken (the tracker shows it assigned or started),
 * the repository chosen, the worktree and its branch (a branch other than the base), then the
 * analysis and the plan, under way for as long as the phase is `prep`.
 */
function buildSetup({
  metadata,
  ticketLabel,
  header,
  repoName,
  baseBranch,
  t,
}: {
  metadata: TerminalMetadata | undefined
  ticketLabel: string | undefined
  header: TicketHeaderView
  repoName: string
  baseBranch: string | undefined
  t: Translate
}): SetupChecklistCardProps {
  const items: StepStatusItem[] = []
  if (ticketLabel) items.push({ label: t('agentInfo.stage.setup.ticketRead', { ticket: ticketLabel }), state: 'done' })
  const status = header.trackerStatus?.label
  if (header.assignee) {
    items.push({
      label: status && header.started
        ? t('agentInfo.stage.setup.assignedIn', { name: header.assignee, status })
        : t('agentInfo.stage.setup.assigned', { name: header.assignee }),
      state: 'done',
    })
  } else if (header.started && status) {
    items.push({ label: t('agentInfo.stage.setup.movedTo', { status }), state: 'done' })
  }
  items.push({ label: t('agentInfo.stage.setup.repository', { name: repoName }), state: 'done' })
  const branch = metadata?.branchName
  items.push({
    label: t('agentInfo.stage.setup.worktree'),
    state: branch && branch !== baseBranch ? 'done' : 'pending',
  })
  items.push({ label: t('agentInfo.stage.setup.analysis'), state: 'running' })
  return { title: t('agentInfo.stage.setup.title'), items }
}

/** The plan card's arguments: the proposal (Plan) or the to-do (Code). */
function buildPlanCard(plan: AgentPlan, variant: PlanCardProps['variant'], t: Translate): PlanCardProps {
  const steps = plan.steps.map((step) => ({
    title: step.title,
    files: step.files.length > 0 ? step.files.join(', ') : undefined,
    state: step.status,
  }))
  if (variant === 'todo') return { variant, title: t('agentInfo.stage.planCard.todoTitle'), steps }
  const files = new Set(plan.steps.flatMap((step) => step.files)).size
  const count = plan.steps.length
  return {
    variant,
    title: t('agentInfo.stage.planCard.title'),
    count: t(count === 1 ? 'agentInfo.stage.planCard.steps.one' : 'agentInfo.stage.planCard.steps.other', { count }),
    steps,
    markdown: plan.markdown,
    strategy:
      plan.strategy === 'multi'
        ? plan.agents && plan.agents > 1
          ? t('agentInfo.stage.planCard.strategyAgents', { count: plan.agents })
          : t('agentInfo.stage.planCard.strategyMulti')
        : t('agentInfo.stage.planCard.strategySolo'),
    reach: files > 0
      ? t(files === 1 ? 'agentInfo.stage.planCard.files.one' : 'agentInfo.stage.planCard.files.other', { count: files })
      : undefined,
  }
}

/** "38 % · Opus", or the percentage alone before the model is known. */
function usageValue(usage: ContextAgentCardProps, t: Translate): string | undefined {
  const percent = Math.round(usage.contextPercent)
  if (!Number.isFinite(percent)) return undefined
  return usage.model
    ? t('agentInfo.stage.footer.usageValue', { percent, model: usage.model })
    : t('agentInfo.stage.footer.usagePercent', { percent })
}

interface SummaryInput {
  stage: StageId
  status: WorkflowStatus
  prUrl: string | undefined
  prMetadata: RepositoryMetadata | undefined
  baseBranch: string | undefined
  commitCount: number
  toVerify: ToVerifyCardProps | undefined
  ticketLabel: string | undefined
  trackerLabel: string | undefined
  trackerDone: boolean
  locale: string
  t: Translate
}

/**
 * "Ticket at a glance" (Merged) and "What was done" (Done), FROM WHAT THE APP KNOWS ONLY.
 * Every figure and line below has a source in the watcher's snapshot, the branch's git data
 * or the test list; one without is left out rather than guessed. The boards' durations
 * ("3 h 40 from start to merge") and review rounds have no source yet, so they are not drawn.
 */
function buildSummary({
  stage,
  status,
  prUrl,
  prMetadata,
  baseBranch,
  commitCount,
  toVerify,
  ticketLabel,
  trackerLabel,
  trackerDone,
  locale,
  t,
}: SummaryInput): TicketSummaryCardProps | undefined {
  if (stage !== 'merged' && stage !== 'done') return undefined

  const prNumber = prUrl ? prUrlParts(prUrl).prNumber : undefined
  const merged = isMerged(prMetadata, status)
  const diff = prMetadata?.prDiff
  const tested = toVerify && toVerify.items.length > 0
    ? { checked: toVerify.items.filter((item) => item.checked).length, total: toVerify.items.length }
    : undefined
  const approvers = (prMetadata?.prReviewerList ?? [])
    .filter((reviewer) => reviewer.verdict === 'approved')
    .map((reviewer) => reviewer.login)
  const checks = prMetadata
    ? ciSummary(checksProgress(prMetadata.prChecks, prMetadata.prCheckList ?? []))
    : 'none'

  const lines: TicketSummaryLine[] = []
  if (stage === 'done' && ticketLabel && trackerLabel && trackerDone) {
    lines.push({ text: t('agentInfo.stage.summary.ticketMoved', { ticket: ticketLabel, state: trackerLabel }) })
  }
  if (prNumber && merged) {
    lines.push({
      text: baseBranch
        ? t('agentInfo.stage.summary.mergedInto', { number: prNumber, base: baseBranch })
        : t('agentInfo.stage.summary.merged', { number: prNumber }),
      kind: stage === 'merged' ? 'merge' : 'check',
    })
  }
  if (approvers.length > 0) {
    const names = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(approvers)
    lines.push({ text: t('agentInfo.stage.summary.approvedBy', { names }) })
  }
  if (stage === 'merged' && checks === 'passing') {
    lines.push({ text: t('agentInfo.stage.summary.ciGreen') })
  }

  const stats: TicketSummaryStat[] = []
  const commitsPhrase = commitCount > 0
    ? t(commitCount === 1 ? 'agentInfo.stage.summary.commits.one' : 'agentInfo.stage.summary.commits.other', { count: commitCount })
    : undefined
  if (stage === 'merged') {
    if (diff) {
      const files = t(diff.changedFiles === 1 ? 'agentInfo.pr.fileCount' : 'agentInfo.pr.filesCount', { count: diff.changedFiles })
      stats.push({
        value: diffFigure(diff),
        caption: commitsPhrase ? `${files}, ${commitsPhrase}` : files,
        mono: true,
      })
    }
    if (tested) {
      stats.push({ value: t('agentInfo.stage.summary.tested', tested), caption: t('agentInfo.stage.summary.testedCaption') })
    }
  } else {
    if (commitCount > 0) {
      stats.push({ value: String(commitCount), caption: t('agentInfo.stage.summary.commitsCaption') })
    }
    if (tested) {
      stats.push({ value: t('agentInfo.stage.summary.tested', tested), caption: t('agentInfo.stage.summary.testedShort') })
    }
  }

  if (lines.length === 0 && stats.length === 0) return undefined
  return {
    variant: stage === 'merged' ? 'brief' : 'recap',
    title: t(stage === 'merged' ? 'agentInfo.stage.summary.briefTitle' : 'agentInfo.stage.summary.recapTitle'),
    stats,
    lines,
  }
}
