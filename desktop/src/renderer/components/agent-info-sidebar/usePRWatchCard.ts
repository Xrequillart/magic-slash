import { useEffect, useState } from 'react'
import {
  REVIEWER_VERDICT_TONE,
  type PRStatusRow,
  type PRTone,
  type PRWatchCardBody,
  type PRWatchCardProps,
  type PullRequestState,
  type ReviewerVerdict,
} from '@ds/desktop'
import { AlertTriangle, CheckCircle2, GitMerge, Globe, Loader2, MessagesSquare, MinusCircle, XCircle } from '@ds/desktop/icons'
import type { IconComponent } from '@ds/desktop/types'
import { formatTimestamp } from './utils'
import type { PRCommentsFeed } from './usePRComments'
import {
  checkTiming,
  checksProgress,
  ciSummary,
  conflictState,
  hasLiveCheck,
  hasWatcherSnapshot,
  headerPill,
  prMetaParts,
  previewLink,
  showsStaleNote,
  staleNoteReadAt,
  unresolvedFigures,
  type CISummary,
} from './prCardModel'
import { checkListOf } from './stageModel'
import { REVIEW_BADGE, prUrlParts } from './prBadges'
import { useStore } from '../../store'
import { useT, type MessageKey, type Translate } from '../../i18n'
import { showToast } from '../Toast'
import type { PRCheck, PRState, PRWatchError, RepositoryMetadata } from '../../../types'

/**
 * THE DATA HALF of the sidebar's pull request card. The drawing is `PRWatchCard` in the
 * design system; everything that needs the app is here — the watcher's snapshot, the
 * comments read on demand, the clock, the store, the terminal a command is typed into,
 * the toasts, and the catalogue every string comes out of.
 *
 * The decisions themselves (how far the run is, when the clock ticks every
 * second) are `prCardModel`'s, as plain functions a test can import. What is left here is
 * the React state around them and the translation.
 */
export interface UsePRWatchCardInput {
  /**
   * The card exists as soon as this is set — never gated on `prReviews.enabled`.
   * When the watcher IS off, the card says so and offers to switch it back on
   * rather than quietly showing a snapshot nothing will ever update.
   *
   * '' when the agent has no PR yet: the stage-driven column calls this hook
   * unconditionally and drops the result. Nothing is read for '' — the only requests
   * here are a click on refresh and opening the comments, neither of which a card that
   * is not drawn can receive.
   */
  prUrl: string
  /** Terminal id the slash commands are typed into. */
  agentId: string
  /**
   * Everything below is optional and frequently absent: `repositoryMetadata` lives
   * in a jsonb copied back verbatim, so rows written before this feature carry
   * `prUrl` and little else. Every branch here has to survive that.
   */
  metadata: RepositoryMetadata | undefined
  /**
   * A colleague's PR, read by a reviewer session (#347): nothing on the card asks the agent to
   * handle its comments or to close it out, which are its author's to do, and the reader's own
   * line among the reviewers says "you".
   */
  reviewing?: boolean
  /**
   * A reader of the threads shared with another surface (the Review step's section, #396).
   * Given, the fold draws from it and this card reads nothing itself; absent, the card
   * reads on its own when the fold opens.
   */
  comments?: PRCommentsFeed
}

/**
 * The header pill's tint for a verdict, on the rows too old to list their reviewers. `REVIEW_BADGE` keeps its tones for the comments panel and
 * the thread rows, which mark a review summary rather than the PR's standing.
 */
const HEADER_VERDICT_TONE: Record<NonNullable<RepositoryMetadata['prReviewStatus']>, PRTone> = {
  approved: REVIEWER_VERDICT_TONE.approved,
  'changes-requested': REVIEWER_VERDICT_TONE.changes_requested,
  commented: REVIEWER_VERDICT_TONE.commented,
  pending: REVIEWER_VERDICT_TONE.pending,
}

const STATE_LABELS: Record<PRState, MessageKey> = {
  open: 'agentInfo.pr.state.open',
  draft: 'agentInfo.pr.state.draft',
  merged: 'agentInfo.pr.state.merged',
  closed: 'agentInfo.pr.state.closed',
}

// Badge colours, not a status colour scale: merged is purple on GitHub and the sidebar
// keeps that association so the state reads at a glance.
const STATE_TONE: Record<PRState, PRTone> = {
  open: 'green',
  draft: 'neutral',
  merged: 'purple',
  closed: 'red',
}

// Each failure names its own fix: an error with no remedy is a dead end.
export const WATCH_ERROR_LABELS: Record<PRWatchError, { label: MessageKey; fix: MessageKey }> = {
  'no-token': { label: 'agentInfo.pr.error.noToken', fix: 'agentInfo.pr.error.noTokenFix' },
  'not-found': { label: 'agentInfo.pr.error.notFound', fix: 'agentInfo.pr.error.notFoundFix' },
  forbidden: { label: 'agentInfo.pr.error.forbidden', fix: 'agentInfo.pr.error.forbiddenFix' },
  'rate-limited': { label: 'agentInfo.pr.error.rateLimited', fix: 'agentInfo.pr.error.rateLimitedFix' },
  network: { label: 'agentInfo.pr.error.network', fix: 'agentInfo.pr.error.networkFix' },
}

// What each check state is CALLED. The glyph and the colour are `CHECK_STATE_MARK`'s in
// the design system. `PRCheck['state']` is already a `CheckState`, so the day the two
// diverge, the check rows below stop compiling.
const CHECK_STATE_LABELS = {
  passed: 'agentInfo.pr.checkPassed',
  failed: 'agentInfo.pr.checkFailed',
  running: 'agentInfo.pr.checkRunning',
  skipped: 'agentInfo.pr.checkSkipped',
} as const satisfies Record<PRCheck['state'], MessageKey>

/** The CI row's mark; its answer is `ciValue`'s. */
const CI_MARK: Record<CISummary, { icon: IconComponent; tone: PRTone; spin?: boolean }> = {
  passing: { icon: CheckCircle2, tone: 'green' },
  running: { icon: Loader2, tone: 'blue', spin: true },
  failing: { icon: XCircle, tone: 'red' },
  none: { icon: MinusCircle, tone: 'muted' },
}

/** The word at the end of each reviewer's line. */
const VERDICT_LABELS: Record<ReviewerVerdict, MessageKey> = {
  approved: 'agentInfo.pr.verdict.approved',
  changes_requested: 'agentInfo.pr.verdict.changesRequested',
  commented: 'agentInfo.pr.verdict.commented',
  pending: 'agentInfo.pr.verdict.pending',
}

async function runSlashCommand(terminalId: string, command: string, t: Translate) {
  try {
    const result = await window.electronAPI.prWatcher.sendCommand(terminalId, command)
    if (result.launched) {
      showToast(t('toast.commandSent', { command }), 'success')
    } else if (result.copied) {
      showToast(t('toast.commandCopied', { command }), 'warning')
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : t('toast.commandFailed'), 'error')
  }
}

export function usePRWatchCard({
  prUrl,
  agentId,
  metadata,
  comments: sharedFeed,
  reviewing = false,
}: UsePRWatchCardInput): PRWatchCardProps {
  const t = useT()
  const [refreshing, setRefreshing] = useState(false)
  const [enabling, setEnabling] = useState(false)
  // The whole card's fold, per agent: the hook outlives an agent switch. OPEN by default in a
  // code session, where the PR is the author's own work; FOLDED in a review session, where it
  // sits right under the step and its header (state, title, refresh, open) is what is read.
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const cardOpen = opened[agentId] ?? !reviewing
  // Absent means ON — the same reading as the watcher, the IPC handlers and the Settings
  // toggle.
  const watcherOff = useStore((state) => state.config?.prReviews?.enabled) === false
  const setConfig = useStore((state) => state.setConfig)

  // The clock every relative label and every live duration is drawn against.
  const [now, setNow] = useState(() => Date.now())

  const { prNumber } = prUrlParts(prUrl)

  // `prState` is the field to trust, but it is absent from every row written before this
  // feature — those only ever carried the two booleans. When nothing at all is known the
  // badge is dropped rather than guessed as "open".
  const state: PRState | undefined =
    metadata?.prState ??
    (metadata?.prMerged === true ? 'merged' : metadata?.prClosed === true ? 'closed' : undefined)

  // The header badge: see `headerPill` for the whole rule.
  const reviewStatus = metadata?.prReviewStatus
  const pill = headerPill(state, reviewStatus, (metadata?.prReviewerList?.length ?? 0) > 0)
  const badge =
    pill === 'verdict' && reviewStatus
      ? { label: t(REVIEW_BADGE[reviewStatus].label), tone: HEADER_VERDICT_TONE[reviewStatus] }
      : pill === 'state' && state
        ? { label: t(STATE_LABELS[state]), tone: STATE_TONE[state] }
        : undefined

  const checks = metadata?.prChecks
  // The named checks behind the counts. Rows written before `prCheckList` existed carry
  // the two capped name arrays instead, rebuilt into the same shape, worst first.
  const checkList = checkListOf(metadata)
  // Said out loud rather than silently dropped: the watcher caps the list.
  const hiddenChecks = Math.max(0, (checks?.total ?? 0) - checkList.length)

  // The "checked X ago" label goes stale on its own, so the card re-renders every 30 s,
  // and every second for exactly as long as a listed check is live.
  const progress = checksProgress(checks, checkList)
  const ci = ciSummary(progress)
  const liveChecks = hasLiveCheck(checkList)
  // No PR, no card on screen: no clock either, so the sidebar is not re-rendered for nothing.
  useEffect(() => {
    if (!prUrl) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), liveChecks ? 1_000 : 30_000)
    return () => clearInterval(id)
  }, [prUrl, liveChecks])
  const watchError = metadata?.prWatchError

  // Whether a read has ever landed on this PR. A card built from `prUrl` alone knows
  // nothing, and must say nothing.
  const hasSnapshot = hasWatcherSnapshot(metadata)

  // A finished PR has nothing left to merge; before the first read, "mergeability unknown"
  // would read as a verdict about the PR when it is about the watcher.
  const showMergeable = hasSnapshot && state !== 'merged' && state !== 'closed'

  // There is something to close out only once the PR is merged.
  const showDone = state === 'merged' || metadata?.prMerged === true

  // Legacy rows have no `prLastCheckedAt`; the review timestamp is the closest honest
  // answer, and "never" is better than a blank when neither exists.
  const checkedAt = metadata?.prLastCheckedAt ?? metadata?.prReviewUpdatedAt
  // "checked now ago" is not a sentence: inside the first minute, "now".
  const relativeTime = (at: number | undefined): string | undefined =>
    typeof at !== 'number'
      ? undefined
      : now - at < 60_000
        ? t('relative.now')
        : t('relative.ago', { time: formatTimestamp(at, now, t) })
  const checkedTime = relativeTime(checkedAt)
  const checkedLabel = checkedTime ? t('agentInfo.pr.lastChecked', { time: checkedTime }) : t('agentInfo.pr.neverChecked')

  // GitHub refused or could not be reached: the figures are the last snapshot, dated by
  // the last SUCCESSFUL read. When it shows is `showsStaleNote`'s call.
  const staleReadTime = relativeTime(staleNoteReadAt(metadata))
  const staleLabel = showsStaleNote(metadata)
    ? staleReadTime
      ? t('agentInfo.pr.staleData', { time: staleReadTime })
      : t('agentInfo.pr.staleDataUndated')
    : undefined

  const diff = metadata?.prDiff
  const reviewerList = metadata?.prReviewerList
  const conflict = conflictState(metadata?.prMergeable)
  const preview = previewLink(metadata?.prPreview)
  const unresolvedList = metadata?.prUnresolvedThreads ?? []
  const unresolvedCount = metadata?.prUnresolvedThreadCount ?? unresolvedList.length
  // Older threads than the ones read: the count is a floor, even at 0 ("0+").
  const unresolvedIncomplete = metadata?.prUnresolvedThreadCountIncomplete === true
  const unresolved = unresolvedFigures(unresolvedCount, unresolvedList.length, unresolvedIncomplete)
  const showUnresolved = unresolvedCount > 0 || unresolvedIncomplete

  // Under the CI row: one line per check, its state, and how long it ran — or, for a
  // queued one, how long it has waited, said as such.
  const hasChecks = checks !== undefined || checkList.length > 0
  const checkRows = checkList.map((check) => {
    const timing = checkTiming(check, now)
    return {
      name: check.name,
      state: check.state,
      stateLabel: t(CHECK_STATE_LABELS[check.state]),
      queued: timing.queued,
      duration: timing.queued
        ? timing.time
          ? t('agentInfo.pr.checkQueued', { time: timing.time })
          : t('agentInfo.pr.checkQueuedNoTime')
        : timing.time,
    }
  })
  // The answer at the end of the CI row. One failure is named, several are counted.
  const failedNames = checkList.filter((check) => check.state === 'failed').map((check) => check.name)
  const passedCount = checks?.passed ?? checkList.filter((check) => check.state === 'passed').length
  const ciValue =
    ci === 'none'
      ? t('agentInfo.pr.noChecks')
      : ci === 'failing'
        ? progress.failed === 1
          ? failedNames[0]
            ? t('agentInfo.pr.checkFailsNamed', { check: failedNames[0] })
            : t('agentInfo.pr.checksFailOne')
          : t('agentInfo.pr.checksFailMany', { count: progress.failed })
        : ci === 'running'
          ? t('agentInfo.pr.checksDone', { done: progress.done, total: progress.total })
          : passedCount === 0
            ? t('agentInfo.pr.checkSkipped')
            : t(passedCount === 1 ? 'agentInfo.pr.checksPassedOne' : 'agentInfo.pr.checksPassed', { count: passedCount })

  const verdictLabels = Object.fromEntries(
    (Object.keys(VERDICT_LABELS) as ReviewerVerdict[]).map((verdict) => [verdict, t(VERDICT_LABELS[verdict])]),
  ) as Record<ReviewerVerdict, string>

  // One row per question, each only when the watcher has said something about it.
  const rows: PRStatusRow[] = []
  if (hasChecks) {
    rows.push({
      id: 'ci',
      ...CI_MARK[ci],
      label: t('agentInfo.pr.row.ci'),
      value: ciValue,
      alert: ci === 'failing',
      // Worst first and capped, both by the watcher: `more` says what the cap left out.
      checks: {
        entries: checkRows,
        more: hiddenChecks > 0 ? t('agentInfo.pr.checksMore', { count: hiddenChecks }) : undefined,
        open: ci === 'running' || ci === 'failing',
      },
    })
  }
  if (showMergeable) {
    const label = t('agentInfo.pr.row.merge')
    rows.push(
      conflict === 'none'
        ? { id: 'merge', icon: GitMerge, tone: 'green', label, value: t('agentInfo.pr.mergeable') }
        : conflict === 'conflict'
          ? { id: 'merge', icon: AlertTriangle, tone: 'red', label, value: t('agentInfo.pr.conflicts'), alert: true }
          : {
            id: 'merge',
            icon: GitMerge,
            tone: 'muted',
            label,
            value: t('agentInfo.pr.conflictUnknown'),
            title: t('agentInfo.pr.mergeableUnknown'),
          },
    )
  }
  if (preview) {
    const label = t('agentInfo.pr.preview')
    const url = preview.state === 'failed' ? undefined : preview.url
    const onOpen = url ? () => void window.electronAPI.shell.openExternal(url) : undefined
    rows.push(
      preview.state === 'failed'
        ? { id: 'preview', icon: AlertTriangle, tone: 'red', label, value: t('agentInfo.pr.previewFailed'), alert: true }
        : preview.state === 'deploying'
          ? { id: 'preview', icon: Loader2, tone: 'blue', spin: true, label, value: t('agentInfo.pr.previewDeploying'), onOpen, title: url }
          : { id: 'preview', icon: Globe, tone: 'neutral', label, onOpen, title: url },
    )
  }
  if (showUnresolved) {
    rows.push({
      id: 'feedback',
      icon: MessagesSquare,
      tone: 'orange',
      label: t('agentInfo.pr.row.feedback'),
      value: t('agentInfo.pr.toAddress', { count: unresolved.total }),
      alert: true,
    })
  }

  const hasReviewers = (reviewerList?.length ?? 0) > 0

  const body: PRWatchCardBody | undefined =
    rows.length > 0 || diff !== undefined || hasReviewers
      ? {
        rows,
        diff: diff ? { additions: diff.additions, deletions: diff.deletions } : undefined,
        reviewers: reviewerList && hasReviewers
          ? {
            reviewers: reviewerList.map(({ isViewer, ...reviewer }) =>
              reviewing && isViewer ? { ...reviewer, name: t('agentInfo.pr.you') } : reviewer),
            labels: verdictLabels,
          }
          : undefined,
      }
      : undefined

  const handleEnableWatcher = async () => {
    setEnabling(true)
    try {
      // The main process starts the watcher with an immediate tick, so there is nothing
      // to refresh on top.
      setConfig(await window.electronAPI.prWatcher.setEnabled(true))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('agentInfo.pr.enableWatcherFailed'), 'error')
    } finally {
      setEnabling(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      // The click always reads now, and waits for any tick already in flight. Only a real
      // failure gets a toast.
      await window.electronAPI.prWatcher.refresh(prUrl)
      // The threads too: a reader whose last read failed has nothing in its signature that
      // the watcher's refresh would move when the PR itself did not change.
      sharedFeed?.reload()
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('agentInfo.pr.refreshFailed'), 'error')
    } finally {
      setRefreshing(false)
    }
  }

  return {
    state: state as PullRequestState | undefined,
    // The PR's own title; before the watcher has read one, "Pull request #N".
    title: metadata?.prTitle ?? (prNumber ? t('agentInfo.pr.number', { number: prNumber }) : t('agentInfo.pr.title')),
    // "#418 · 9 files".
    meta: prMetaParts(
      {
        prNumber,
        author: metadata?.prAuthor,
        authoredByViewer: metadata?.prAuthoredByViewer,
        changedFiles: diff?.changedFiles,
      },
      {
        byAuthor: (author) => t('agentInfo.pr.byAuthor', { author }),
        files: (count) => t(count === 1 ? 'agentInfo.pr.fileCount' : 'agentInfo.pr.filesCount', { count }),
      },
    ),
    badge,
    open: { label: t('agentInfo.viewPullRequest'), onOpen: () => window.electronAPI.shell.openExternal(prUrl) },
    collapse: {
      open: cardOpen,
      label: t(cardOpen ? 'usage.minimize' : 'usage.expand'),
      onToggle: () => setOpened((previous) => ({ ...previous, [agentId]: !cardOpen })),
    },
    // Dropped while the watcher is off: a refresh button would be a control that cannot do
    // what it says.
    footer: watcherOff
      ? undefined
      : {
        label: checkedLabel,
        refresh: {
          label: t('agentInfo.pr.refresh'),
          busy: refreshing,
          onRefresh: handleRefresh,
        },
      },
    watcherOff: watcherOff
      ? {
        label: t('agentInfo.pr.watcherOff'),
        // A card with a snapshot hidden behind it is dated; one carrying only the link is
        // empty.
        hint: t(hasSnapshot ? 'agentInfo.pr.watcherOffStale' : 'agentInfo.pr.watcherOffEmpty'),
        enable: {
          label: t('agentInfo.pr.enableWatcher'),
          busy: enabling,
          onEnable: () => void handleEnableWatcher(),
        },
      }
      : undefined,
    error: watchError
      ? { label: t(WATCH_ERROR_LABELS[watchError].label), fix: t(WATCH_ERROR_LABELS[watchError].fix) }
      : undefined,
    staleLabel,
    body,
    // Merged: the last box, and the only one with a command attached.
    done: showDone && !reviewing
      ? {
        label: t('agentInfo.pr.state.merged'),
        actionLabel: t('agentInfo.launchDone'),
        onDone: () => void runSlashCommand(agentId, '/magic:done', t),
      }
      : undefined,
  }
}
