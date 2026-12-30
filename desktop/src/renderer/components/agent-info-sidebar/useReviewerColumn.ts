import type {
  EditableTextContent,
  EditableTextFieldContent,
  CoderRepository,
  CurrentStepCardProps,
  PRWatchCardProps,
  ReviewCommentsSectionProps,
  ReviewResultCardProps,
  RunningScriptsCardProps,
  TitleAgentCardProps,
} from '@ds/desktop'
import { useEffect, useState } from 'react'
import { nextStageIndex, remainingAfterNext } from '@ds/desktop'
import { Archive, CheckCircle2, ExternalLink, Eye, GitMerge, Trash2 } from '@ds/desktop/icons'
import { useStore } from '../../store'
import type { Translate } from '../../i18n'
import { usePendingQuestion } from '../../hooks/usePendingQuestion'
import type { TerminalMetadata, TerminalState } from '../../../types'
import type { RepoGitData } from './types'
import { hasWatcherSnapshot } from './prCardModel'
import { prUrlParts } from './prBadges'
import { repoStanding } from './repoStanding'
import { formatTimestamp, isCommitsOpen, reviewResultOutByDefault, type CommitsFold } from './utils'
import {
  REVIEWER_STEP_NAMES,
  REVIEWER_TOTAL,
  authorPush,
  authorReplies,
  isReviewedPr,
  reviewProgress,
  reviewResultView,
  reviewStanding,
  reviewSubject,
  reviewerRepoIds,
  reviewerStage,
  shownReview,
  viewerVerdict,
} from './reviewerModel'
import { primaryLock } from './stageModel'
import { runCommand, useIsRunning } from './commandRuns'
import { useAnswerQuestion } from './useAnswerQuestion'
import { usePRComments } from './usePRComments'
import { useReviewComments } from './useReviewComments'
import { usePRWatchCard } from './usePRWatchCard'
import { useRunningScripts } from './useRunningScripts'
import { showToast } from '../Toast'

/**
 * THE DATA OF THE REVIEWER COLUMN (#347), as `SidebarAgentReviewerInfo`'s props: the identity
 * header, the review's three steps, what was asked and the pull request being read.
 *
 * `useStageColumn`'s SIBLING, and it keeps its two rules: one call for the inspected agent,
 * hooks unconditional, describing ONE repository, the one picked in the header's menu; and
 * nothing memoised. The step is the SESSION's and does not move with the repository.
 *
 * THE PR COMES FROM GITHUB, NOT FROM THE CHECKOUT: the colleague's branch is never checked out
 * (the skill reads it with `git show`), so the branches named in the toolbar are the PR's.
 *
 * `undefined` for anything but a reviewer.
 */

interface ReviewerColumnInput {
  /** The inspected agent, '' when it is not a reviewer. */
  agentId: string
  agentName: string
  metadata: TerminalMetadata | undefined
  state: TerminalState | undefined
  /** The agent's configured repositories, the primary first. */
  repoPaths: string[]
  /** Whether a path belongs to a configured repository, attached or not. */
  isConfigured: (path: string) => boolean
  /** The repository picked in the header's menu, if any was. */
  pick: { path: string; at: number } | undefined
  onShowRepository: (path: string) => void
  /** Whether the skill posts without asking in this repository (`review.mode`). */
  postsAlone: (path: string) => boolean
  /** Whether the review gives a confidence score in this repository (`review.confidenceScore`). */
  scoreShown: (path: string) => boolean
  archive: TitleAgentCardProps['archive']
  /** Each of `repoPaths` as the coder's column builds it, reused for its header. */
  repositories: CoderRepository[]
  repoGitData: Record<string, RepoGitData>
  copiedBranch: string | null
  onCopyBranchName: (branch: string) => void
  /** The column is open and describes a reviewer: off, nothing is read for it. */
  enabled: boolean
  /**
   * The session's own title and description, editable as a code session's are
   * (`useTicketCard`). Shown when set; the ticket's or the PR's words stand in otherwise.
   */
  ticketCard?: TitleAgentCardProps
  t: Translate
}

export interface ReviewerColumnProps {
  identity: TitleAgentCardProps
  currentStep: CurrentStepCardProps
  review?: ReviewResultCardProps
  pullRequest?: PRWatchCardProps
  reviewComments?: ReviewCommentsSectionProps
  scripts: RunningScriptsCardProps
}

export function useReviewerColumn({
  agentId,
  agentName,
  metadata,
  state,
  repoPaths,
  isConfigured,
  pick,
  onShowRepository,
  postsAlone,
  scoreShown,
  archive,
  repositories,
  repoGitData,
  copiedBranch,
  onCopyBranchName,
  enabled,
  ticketCard,
  t,
}: ReviewerColumnInput): ReviewerColumnProps | undefined {
  const openCloseAgentModal = useStore((s) => s.openCloseAgentModal)
  const watcherOff = useStore((s) => s.config?.prReviews?.enabled) === false
  const isRunning = useIsRunning(agentId)

  const byRepo = metadata?.repositoryMetadata
  const rowIds = reviewerRepoIds(repoPaths, byRepo, isConfigured)
  const reviewed = rowIds.filter((id) => isReviewedPr(byRepo?.[id]))
  const shownId = shownReview(rowIds, byRepo, pick)
  // The worktree /magic:review checks the PR out in (`{repo}-review-{N}`): the scripts and the
  // editor of the card run there, on the PR's code, and it is not a second row of the switcher.
  const tryoutOf = (id: string) => rowIds.find((other) => other !== id && other.startsWith(`${id}-review-`))
  const tryoutId = shownId ? tryoutOf(shownId) : undefined
  const shownMetadata = shownId ? byRepo?.[shownId] : undefined
  const pr = isReviewedPr(shownMetadata) ? shownMetadata : undefined
  const prUrl = pr?.prUrl
  const prNumber = prUrl ? prUrlParts(prUrl).prNumber : undefined

  const question = usePendingQuestion(enabled ? agentId : '')
  const { busy, answer } = useAnswerQuestion(agentId, question, t)
  const pullRequest = usePRWatchCard({ prUrl: prUrl ?? '', agentId, metadata: pr, reviewing: true })
  // The PR's comments from the Posted step on: the reviewer follows the replies to what they
  // posted, answers or resolves a thread, without leaving the app.
  const posted = metadata?.status === 'reviewed' && Boolean(prUrl)
  const commentsFeed = usePRComments({ prUrl: prUrl ?? '', metadata: pr, enabled: enabled && posted })
  const reviewComments = useReviewComments({
    prUrl: prUrl ?? '',
    agentId,
    feed: commentsFeed,
    show: posted,
    locked: Boolean(primaryLock(state)),
    waiting: state === 'waiting',
    reviewing: true,
  })
  const scripts = useRunningScripts({ repoPath: repoPaths, agentId })

  // The clock behind "Sent 3 min ago": ticks only while a posted review is on screen.
  const sentAt = pr?.review?.result?.state === 'posted' ? pr.review.receivedAt : undefined
  const [now, setNow] = useState(() => Date.now())
  // The merge the Approved step runs, while it runs.
  const [merging, setMerging] = useState(false)
  // The reader's last press on Claude's review card, per PR of this session. In memory only: a
  // restart goes back to the default, out while it is a draft and folded once the review is out.
  const [reviewFolds, setReviewFolds] = useState<Record<string, CommitsFold | undefined>>({})
  useEffect(() => {
    if (!enabled || sentAt === undefined) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [enabled, sentAt])

  if (!agentId) return undefined

  // ── The step ──────────────────────────────────────────────────────────────────────
  const status = metadata?.status ?? ''
  const push = authorPush(pr, status)
  const stage = reviewerStage({
    status,
    state,
    question,
    progress: reviewProgress(reviewed.map((id) => byRepo?.[id]), metadata?.phase),
    author: pr?.prAuthor,
    postsAlone: shownId ? postsAlone(shownId) : false,
    hasPr: prNumber !== undefined,
    verdict: viewerVerdict(pr),
    push,
    replies: status === 'reviewed' ? authorReplies(pr) : undefined,
    merged: pr?.prMerged === true || pr?.prState === 'merged',
    closed: pr?.prClosed === true || pr?.prState === 'closed',
  })
  const params = {
    count: stage.count ?? 0,
    pr: prNumber ? `#${prNumber}` : '',
    author: pr?.prAuthor ?? '',
    commits: stage.commits ?? 0,
    replied: stage.replies?.replied ?? 0,
    total: stage.replies?.total ?? 0,
  }
  // "Review again" (#406) runs /magic:review on the PR in this session, the way the coder's step
  // button runs its skill: it turns until the command is over, and is locked while Claude Code
  // waits on an answer in the terminal, which the text would answer instead.
  const againKey = `reviewer:again:${prUrl ?? ''}`
  const doneKey = `reviewer:done:${prUrl ?? ''}`
  const lockKey = primaryLock(state)
  const lock = lockKey
    ? { disabled: true, title: t(lockKey), note: state === 'waiting' ? t('agentInfo.stage.questionPending') : undefined }
    : {}
  const sentence = t(stage.titleKey, params)
  const subline = t('agentInfo.stage.subline', { n: stage.step, total: REVIEWER_TOTAL })
  const next = nextStageIndex(stage.step, REVIEWER_TOTAL)
  const more = remainingAfterNext(stage.step, REVIEWER_TOTAL)
  const { answers, postKey } = stage
  // Merged with the repository's default method, remote branch deleted. GitHub's refusal is
  // said as is: a check still running, a protected branch, a missing approval.
  const merge = async (url: string) => {
    setMerging(true)
    const result = await window.electronAPI.prWatcher.merge(url).catch(() => ({ ok: false, error: t('agentInfo.unknownError') }))
    setMerging(false)
    if (!result.ok) showToast(t('agentInfo.reviewer.approved.mergeFailed', { reason: result.error ?? '' }), 'error')
  }
  const currentStep: CurrentStepCardProps = {
    label: t('agentInfo.stage.label'),
    stepper: {
      index: stage.step,
      total: REVIEWER_TOTAL,
      name: t(REVIEWER_STEP_NAMES[stage.step - 1]),
      subline,
      nextLabel: t('agentInfo.stage.next'),
      nextName: next ? t(REVIEWER_STEP_NAMES[next - 1]) : undefined,
    },
    tone: stage.tone,
    eyebrow: t(stage.eyebrowKey),
    // With several PRs, the question is about one of them, and not always the one on screen.
    title: reviewed.length > 1 && stage.askedPr
      ? t('agentInfo.reviewer.comments.titleOn', { pr: stage.askedPr, title: sentence })
      : sentence,
    body: stage.finished && tryoutId
      ? t('agentInfo.reviewer.merged.bodyCleanUp')
      : stage.bodyKey ? t(stage.bodyKey, params) : undefined,
    doneSteps: stage.step > 1
      ? REVIEWER_STEP_NAMES.slice(0, stage.step - 1).map((key) => t(key)).join(', ')
      : undefined,
    moreLabel: more > 0
      ? t(more === 1 ? 'agentInfo.stage.thenMore.one' : 'agentInfo.stage.thenMore.other', { count: more })
      : undefined,
    // Merged or closed, with the review's worktree still there: /magic:done removes it first.
    primary: stage.finished && tryoutId
      ? {
          label: t('agentInfo.reviewer.merged.cleanUp'),
          skill: '/magic:done',
          icon: Trash2,
          busy: isRunning(doneKey) && state !== 'waiting',
          ...lock,
          onClick: () => void runCommand(agentId, doneKey, '/magic:done', t, '/magic:done'),
        }
      : stage.finished
      ? {
          label: t('agentInfo.stage.action.closeAgent'),
          icon: Archive,
          onClick: () => openCloseAgentModal({ terminalId: agentId, terminalName: agentName }),
        }
      : stage.approved && prUrl
        ? {
            label: t('agentInfo.reviewer.approved.merge'),
            icon: GitMerge,
            busy: merging,
            onClick: () => void merge(prUrl),
          }
        // Only once the author answered (pushed or replied): before, it would read the same PR.
        : stage.again && prUrl
          ? {
              label: t('agentInfo.reviewer.pushed.reviewAgain'),
              skill: '/magic:review',
              icon: Eye,
              busy: isRunning(againKey) && state !== 'waiting',
              ...lock,
              onClick: () => void runCommand(agentId, againKey, `/magic:review ${prUrl}`, t, '/magic:review'),
            }
          : answers && postKey
            ? { label: t(postKey, params), icon: stage.approves ? CheckCircle2 : undefined, busy, onClick: () => answer(answers.post) }
            : undefined,
    secondary: stage.finished && tryoutId
      ? [{
          label: t('agentInfo.stage.action.closeAgent'),
          icon: Archive,
          onClick: () => openCloseAgentModal({ terminalId: agentId, terminalName: agentName }),
        }]
      : stage.step >= 3
      ? prUrl
        ? [{
            label: t('agentInfo.reviewer.posted.seeOnGitHub'),
            icon: ExternalLink,
            onClick: () => window.electronAPI.shell.openExternal(prUrl),
          }]
        : undefined
      : answers
        ? [{ label: t('agentInfo.reviewer.comments.postNothing'), disabled: busy, onClick: () => answer(answers.nothing) }]
        : undefined,
  }

  // ── The header ────────────────────────────────────────────────────────────────────
  const row = (id: string) => repositories.find((repo) => repo.id === id)
  const nameOf = (id: string) => row(id)?.header.name ?? id.split('/').pop() ?? id
  const shown = shownId ? row(shownId) : undefined
  const tryout = tryoutId ? row(tryoutId) : undefined
  const switcherIds = rowIds.filter((id) => !rowIds.some((main) => main !== id && id.startsWith(`${main}-review-`)))
  const branch = pr?.prHeadBranch
  const repo: TitleAgentCardProps['repo'] = shownId
    ? {
        name: nameOf(shownId),
        color: shown?.header.color,
        branch: branch
          ? {
              branch,
              base: pr.prBaseBranch,
              copy: {
                label: t('agentInfo.copyBranch'),
                copied: copiedBranch === branch,
                onCopy: () => onCopyBranchName(branch),
              },
            }
          // Without a PR of somebody else's, the checkout's own branch is the right one.
          : pr ? undefined : shown?.branch,
        // Until the first read of the PR, which a watcher switched off never makes.
        branchLoading: Boolean(pr) && !branch && !watcherOff && !hasWatcherSnapshot(pr) && !pr?.prWatchError,
        scripts: (tryout ?? shown)?.header.scripts,
        editor: (tryout ?? shown)?.header.editor,
        remote: shown?.header.remote,
        remove: shown?.header.remove,
        switcher: {
          label: t('agentInfo.repoSwitcher.label'),
          repos: switcherIds.map((id) => {
            const standing = reviewStanding(byRepo?.[id], stage, reviewed.length > 1, status)
            return {
              id,
              name: nameOf(id),
              color: row(id)?.header.color,
              ...(standing
                ? { detail: t(standing.key, standing.params), alert: standing.alert }
                : repoStanding(byRepo?.[id], repoGitData[id], t)),
            }
          }),
          selectedId: shownId,
          onSelect: onShowRepository,
        },
      }
    : undefined

  // The ticket's or the PR's words, under the session's own once it has some: both editable, as a
  // code session's. A title the skill wrote as "PROJ-123: …" reads without its id here, where
  // the ticket card below already names it.
  const { title, description, ticket } = reviewSubject(pr, {})
  const ownTitle = (metadata?.title ?? '').replace(/^(#\d+|[A-Z][A-Z0-9]+-\d+)\s*:\s*/, '')
  // Editing starts from what is shown, not from an empty field when the words are the PR's.
  const editable = (field: EditableTextContent, value: string): EditableTextContent =>
    'readOnly' in field && field.readOnly
      ? { ...field, value }
      : {
          ...(field as EditableTextFieldContent),
          value,
          onStartEditing: () => {
            ;(field as EditableTextFieldContent).onStartEditing()
            ;(field as EditableTextFieldContent).onDraftChange(value)
          },
        }
  const subjectDescription = description && ('text' in description ? description.text : t(description.key, description.params))
  const foldLabels = { more: t('agentInfo.descriptionMore'), less: t('agentInfo.descriptionLess') }
  const identity: TitleAgentCardProps = {
    repo,
    sessionLabel: t('agentInfo.reviewer.session'),
    archive,
    linkedTicket: ticket && {
      tracker: ticket.tracker,
      ticketId: ticket.ticketId,
      title: ticket.title,
      status: ticket.status ? { label: ticket.status } : undefined,
      onOpen: () => window.electronAPI.shell.openExternal(ticket.url),
    },
    title: ticketCard?.title ? editable(ticketCard.title, ownTitle || title || metadata?.title || '') : { readOnly: true, value: ownTitle || title },
    description: ticketCard?.description
      ? { ...editable(ticketCard.description, metadata?.description || subjectDescription || ''), foldLabels }
      : subjectDescription ? { readOnly: true, value: subjectDescription, foldLabels } : undefined,
  }

  // ── Claude's review ───────────────────────────────────────────────────────────────
  const result = reviewResultView(pr, shownId ? scoreShown(shownId) : true, status)
  const reviewState = pr?.review?.result?.state
  const reviewFoldKey = `${agentId}:${prUrl ?? ''}`
  const reviewByDefault = reviewState ? reviewResultOutByDefault(reviewState) : true
  const reviewOpen = isCommitsOpen(reviewFolds[reviewFoldKey], reviewByDefault)
  const review: ReviewResultCardProps | undefined = result && {
    title: t('agentInfo.reviewer.claude.title'),
    value: t(result.valueKey, result.valueParams),
    tone: result.tone,
    verdict: {
      value: t(result.verdictKey),
      note: t(result.noteKey, {
        time: result.sentAt === undefined
          ? ''
          : now - result.sentAt < 60_000
            ? t('relative.now')
            : t('relative.ago', { time: formatTimestamp(result.sentAt, now, t) }),
      }),
      tone: result.verdictTone,
    },
    requirements: result.requirements && {
      value: t('agentInfo.reviewer.requirements.covered', { count: result.requirements.covered, total: result.requirements.total }),
      label: t('agentInfo.reviewer.claude.requirements'),
    },
    confidence: result.confidence === undefined
      ? undefined
      : { value: t('agentInfo.reviewer.claude.score', { score: result.confidence }), label: t('agentInfo.reviewer.claude.confidence') },
    comments: result.rows.map((row, index) => ({
      id: String(index),
      label: t(row.labelKey, { kind: row.kind ?? '' }),
      tone: row.tone,
      location: row.location,
      text: row.text,
      posted: row.postedKey && { label: t(row.postedKey, { author: pr?.prAuthor ?? '' }), url: row.url, tone: row.postedTone },
      muted: row.muted,
    })),
    onOpenComment: (url) => window.electronAPI.shell.openExternal(url),
    collapse: {
      open: reviewOpen,
      label: t(reviewOpen ? 'usage.minimize' : 'usage.expand'),
      onToggle: () => setReviewFolds((previous) => ({ ...previous, [reviewFoldKey]: { open: !reviewOpen, byDefault: reviewByDefault } })),
    },
  }

  return { identity, currentStep, review, pullRequest: prUrl ? pullRequest : undefined, reviewComments, scripts }
}
