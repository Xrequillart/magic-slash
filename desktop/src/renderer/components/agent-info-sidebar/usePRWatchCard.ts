import { useCallback, useEffect, useRef, useState } from 'react'
import {
  REVIEWER_VERDICT_TONE,
  type PRFactProps,
  type PRPreviewProps,
  type PRStatTile,
  type PRTone,
  type PRWatchCardBody,
  type PRWatchCardComments,
  type PRWatchCardProps,
  type PRWatchCardThread,
  type PullRequestState,
  type ReviewerVerdict,
} from '@ds/desktop'
import { AlertTriangle, CheckCircle2, GitMerge, Loader2, MinusCircle, XCircle } from '@ds/desktop/icons'
import type { IconComponent } from '@ds/desktop/types'
import { formatTimestamp } from './utils'
import {
  checkTiming,
  checksProgress,
  ciSummary,
  conflictState,
  diffFigure,
  hasLiveCheck,
  hasWatcherSnapshot,
  headerPill,
  prCardVariant,
  prMetaParts,
  previewLink,
  reviewTally,
  showsChecksDetail,
  showsStaleNote,
  staleNoteReadAt,
  threadPlace,
  unresolvedFigures,
  type CISummary,
} from './prCardModel'
import { checkListOf } from './stageModel'
import { REVIEW_BADGE, REVIEW_STATE_BADGE, THREAD_STATE, prUrlParts } from './prBadges'
import { useStore } from '../../store'
import { bracketedPaste, resolveAgentTarget } from '../../utils/agentTerminals'
import { formatThreadsContext, selectUnresolvedThreads } from '../../utils/prThreadContext'
import { useT, type MessageKey, type Translate } from '../../i18n'
import { showToast } from '../Toast'
import type { PRCheck, PRReviewThread, PRState, PRWatchError, RepositoryMetadata } from '../../../types'
import { isPRStatusError } from '../../../types'

/**
 * THE DATA HALF of the sidebar's pull request card. The drawing is `PRWatchCard` in the
 * design system; everything that needs the app is here — the watcher's snapshot, the
 * comments read on demand, the clock, the store, the terminal a command is typed into,
 * the toasts, and the catalogue every string comes out of.
 *
 * The decisions themselves (which variant, how far the run is, when the clock ticks every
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
}

/**
 * The header pill's tint for a verdict, as board 8 draws it: the same tints as the
 * reviewers' own pills below, so "Changes requested" is yellow in the header and on the
 * reviewer who asked for them. `REVIEW_BADGE` keeps its tones for the comments panel and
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
const WATCH_ERROR_LABELS: Record<PRWatchError, { label: MessageKey; fix: MessageKey }> = {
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

/** The compact card's CI verdict (board 8): a mark; the sentence is `ciLabel`'s. */
const CI_FACT: Record<CISummary, { icon: IconComponent; tone: PRTone; spin?: boolean }> = {
  passing: { icon: CheckCircle2, tone: 'green' },
  running: { icon: Loader2, tone: 'blue', spin: true },
  failing: { icon: XCircle, tone: 'red' },
  none: { icon: MinusCircle, tone: 'muted' },
}

/** The word on each reviewer's pill — board 8's "Approuvé", "Changements", "En attente". */
const VERDICT_LABELS: Record<ReviewerVerdict, MessageKey> = {
  approved: 'agentInfo.pr.verdict.approved',
  changes_requested: 'agentInfo.pr.verdict.changesRequested',
  commented: 'agentInfo.pr.verdict.commented',
  pending: 'agentInfo.pr.verdict.pending',
}

interface CommentRow {
  label: MessageKey
  value: number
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

/**
 * One thread, as `ReviewThreadLine` wants it: the four or five already-worded strings the
 * row draws. The row reports a click; the card knows what to open it on.
 */
function threadLine(
  thread: PRReviewThread,
  onOpen: (threadId: string) => void,
  now: number,
  t: Translate,
): PRWatchCardThread {
  const { root } = thread
  // When the thread was OPENED — the same stamp the list is sorted on, so the ages read
  // down the column in order. Not `updatedAt`: a row that said "5 min ago" between two
  // saying "2 d ago" would look misfiled.
  const createdAt = root.createdAt ? Date.parse(root.createdAt) : NaN
  const verdict = thread.kind === 'review' ? REVIEW_STATE_BADGE[(root.reviewState || '').toUpperCase()] : undefined

  // The basename only: a sidebar column cannot hold the full path, and the title keeps it.
  const where = thread.path
    ? `${thread.path.split('/').pop()}${typeof thread.line === 'number' ? `:${thread.line}` : ''}`
    : undefined

  // Only the inline threads have one: a conversation comment and a review summary are not
  // threads GitHub tracks the state of.
  const state = thread.kind === 'inline' ? THREAD_STATE[thread.state] : undefined

  return {
    id: thread.id,
    author: root.author,
    badge: verdict
      ? { label: t(REVIEW_BADGE[verdict].label), tone: REVIEW_BADGE[verdict].tone }
      /* A review whose verdict has no badge — DISMISSED, today. Untinted on purpose: it is
         the row saying which connection it came from. */
      : thread.kind === 'review'
        ? { label: t('agentInfo.pr.threadReview'), tone: 'muted' }
        : undefined,
    location: where,
    locationTitle: thread.path,
    // Two keys rather than one: the catalogue interpolates but does not pluralise.
    replies:
      thread.replyCount > 0
        ? t(thread.replyCount === 1 ? 'agentInfo.pr.threadReply' : 'agentInfo.pr.threadReplies', { count: thread.replyCount })
        : undefined,
    state: state ? { icon: state.Icon, label: t(state.label), tone: state.tone, strong: state.strong } : undefined,
    age: Number.isFinite(createdAt) ? formatTimestamp(createdAt, now, t) : undefined,
    resolved: thread.state === 'resolved',
    openLabel: t('prComments.openThread'),
    onOpen: () => onOpen(thread.id),
  }
}

export function usePRWatchCard({ prUrl, agentId, metadata }: UsePRWatchCardInput): PRWatchCardProps {
  const t = useT()
  const [refreshing, setRefreshing] = useState(false)
  const [enabling, setEnabling] = useState(false)
  // Comments start folded, always: the count is the answer most of the time.
  const [commentsOpen, setCommentsOpen] = useState(false)
  // The threads themselves, which no poll carries and nothing persists — fetched the first
  // time the fold is opened and kept exactly as long as this card.
  const [comments, setComments] = useState<PRReviewThread[] | null>(null)
  const [commentsError, setCommentsError] = useState<PRWatchError | null>(null)
  const [commentsLoading, setCommentsLoading] = useState(false)
  /**
   * What the loaded list is a picture OF. A ref rather than state: it gates the fetch
   * inside the effect that also writes it, and as state that write would re-run the effect
   * it just satisfied.
   */
  const loadedSignature = useRef<string | null>(null)

  // Absent means ON — the same reading as the watcher, the IPC handlers and the Settings
  // toggle.
  const watcherOff = useStore((state) => state.config?.prReviews?.enabled) === false
  const setConfig = useStore((state) => state.setConfig)

  /** Hand the sliding panel this card's whole loaded list, anchored on the row clicked. */
  const openPRComments = useStore((state) => state.openPRComments)
  const openComments = useCallback((threadId: string) => {
    if (comments) openPRComments({ prUrl, threads: comments }, threadId)
  }, [openPRComments, prUrl, comments])

  /**
   * Whether there is a terminal to paste into at all. A NAMED target — this card's own
   * agent — never the selection. Narrowed to the boolean so a change of live target does
   * not re-render the card.
   */
  const canSendToAgent = useStore(
    (state) => resolveAgentTarget(agentId, state.activeTerminalId, state.terminals) !== null,
  )

  /**
   * Paste a composed context into the agent's prompt — and stop there.
   *
   * A raw `terminal.write` rather than `prWatcher.sendCommand`: that path is a skill
   * AUTO-LAUNCH and it submits. This text is composed from review comments written by
   * anyone who can comment on the PR, so it lands in the prompt and the reader presses
   * Enter.
   */
  const sendToAgent = useCallback(async (text: string) => {
    // Re-read from the store, and guarded as well as disabled: the agent can be closed
    // between the render that enabled the button and the click.
    const state = useStore.getState()
    const id = resolveAgentTarget(agentId, state.activeTerminalId, state.terminals)
    if (!id) {
      showToast(t('agentInfo.pr.prepareThreadNoAgent'), 'error')
      return
    }
    if (text === '') return

    // AWAITED: an exited terminal keeps its entry in the store, so a dead pty is only
    // knowable from the write itself.
    const delivered = await window.electronAPI.terminal.write(id, bracketedPaste(text))
    if (!delivered) showToast(t('agentInfo.pr.prepareThreadFailed'), 'error')
  }, [agentId, t])

  // The inline threads still open — what the fold's bulk control is about.
  const unresolvedThreads = comments ? selectUnresolvedThreads(comments) : []

  // The clock every relative label and every live duration is drawn against.
  const [now, setNow] = useState(() => Date.now())

  const { repoSlug, prNumber } = prUrlParts(prUrl)

  // `prState` is the field to trust, but it is absent from every row written before this
  // feature — those only ever carried the two booleans. When nothing at all is known the
  // badge is dropped rather than guessed as "open".
  const state: PRState | undefined =
    metadata?.prState ??
    (metadata?.prMerged === true ? 'merged' : metadata?.prClosed === true ? 'closed' : undefined)

  // The header badge, as boards 7 and 8 draw it — see `headerPill` for the whole rule.
  const reviewStatus = metadata?.prReviewStatus
  const pill = headerPill(state, reviewStatus)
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
  const variant = prCardVariant(metadata)
  const progress = checksProgress(checks, checkList)
  const ci = ciSummary(progress)
  const checksDetail = showsChecksDetail(variant, ci)
  const liveChecks = checksDetail && hasLiveCheck(checkList)
  // No PR, no card on screen: no clock either, so the sidebar is not re-rendered for nothing.
  useEffect(() => {
    if (!prUrl) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), liveChecks ? 1_000 : 30_000)
    return () => clearInterval(id)
  }, [prUrl, liveChecks])
  const counts = metadata?.prCommentCounts
  const authors = metadata?.prCommentAuthors ?? metadata?.prReviewers ?? []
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

  // Counters are only worth a row once one of them is non-zero. The pre-split total is
  // the fallback for rows written before the buckets existed.
  const legacyCommentCount = metadata?.prReviewCommentCount ?? 0
  const splitRows: CommentRow[] = counts
    ? [
      { label: 'agentInfo.pr.commentsInline', value: counts.inline },
      { label: 'agentInfo.pr.commentsConversation', value: counts.conversation },
      { label: 'agentInfo.pr.commentsReviews', value: counts.reviewSummaries },
    ]
    : legacyCommentCount > 0
      ? [{ label: 'agentInfo.pr.comments', value: legacyCommentCount }]
      : []
  const commentRows = splitRows.filter((row) => row.value > 0)
  const commentTotal = counts
    ? counts.inline + counts.conversation + counts.reviewSummaries
    : legacyCommentCount

  /**
   * Read the threads when the fold opens, and again when the watcher reports that the
   * comments moved. The signature is the counts and the last review timestamp together;
   * a failed read clears it so the next open is a genuine retry.
   */
  const commentsSignature = `${commentTotal}:${metadata?.prReviewUpdatedAt ?? 0}`
  /**
   * Another PR, another list. The stage-driven column calls this hook once for whichever
   * agent is inspected, so the same instance outlives a switch between two PRs: what was
   * loaded for the first must not be shown for the second. Declared before the read so a
   * fold left open re-reads for the new PR in the same commit.
   */
  useEffect(() => {
    loadedSignature.current = null
    setComments(null)
    setCommentsError(null)
    setCommentsOpen(false)
  }, [prUrl])
  useEffect(() => {
    if (!commentsOpen || loadedSignature.current === commentsSignature) return
    loadedSignature.current = commentsSignature
    let cancelled = false
    setCommentsLoading(true)
    window.electronAPI.prWatcher.comments(prUrl)
      .then((result) => {
        if (cancelled) return
        if (isPRStatusError(result)) {
          loadedSignature.current = null
          setCommentsError(result.error)
          setComments(null)
        } else {
          setComments(result)
          setCommentsError(null)
        }
      })
      .catch(() => {
        if (cancelled) return
        loadedSignature.current = null
        setCommentsError('network')
        setComments(null)
      })
      .finally(() => {
        setCommentsLoading(false)
        // Closed (or replaced) before the read landed: nothing was stored, so the
        // signature must not claim otherwise.
        if (cancelled) loadedSignature.current = null
      })
    return () => { cancelled = true }
  }, [commentsOpen, commentsSignature, prUrl])

  const diff = metadata?.prDiff
  const filesLabel = diff
    ? t(diff.changedFiles === 1 ? 'agentInfo.pr.fileCount' : 'agentInfo.pr.filesCount', { count: diff.changedFiles })
    : undefined
  const reviewerList = metadata?.prReviewerList
  const conflict = conflictState(metadata?.prMergeable)
  const preview = previewLink(metadata?.prPreview)
  const unresolvedList = metadata?.prUnresolvedThreads ?? []
  const unresolvedCount = metadata?.prUnresolvedThreadCount ?? unresolvedList.length
  // Older threads than the ones read: the count is a floor, even at 0 ("0+").
  const unresolvedIncomplete = metadata?.prUnresolvedThreadCountIncomplete === true
  const unresolved = unresolvedFigures(unresolvedCount, unresolvedList.length, unresolvedIncomplete)
  const showUnresolved = unresolvedCount > 0 || unresolvedIncomplete
  // The compact list stands in for the threads until the fold has read them.
  const showUnresolvedList = unresolvedList.length > 0 && !(commentsOpen && comments !== null)

  // Board 7's three tiles, each only when the watcher has said something about it.
  const tiles: PRStatTile[] = []
  if (diff && filesLabel) tiles.push({ value: diffFigure(diff), label: filesLabel, mono: true })
  if (showMergeable) {
    const label = t('agentInfo.pr.conflictLabel')
    tiles.push(
      conflict === 'none'
        ? { value: t('agentInfo.pr.conflictNone'), label, tone: 'green' }
        : conflict === 'conflict'
          ? { value: t('agentInfo.pr.conflictFound'), label, tone: 'red', title: t('agentInfo.pr.conflicts') }
          : { value: t('agentInfo.pr.conflictUnknown'), label, title: t('agentInfo.pr.mergeableUnknown') },
    )
  }
  if (reviewerList) {
    const tally = reviewTally(reviewerList)
    tiles.push({ value: `${tally.approved} / ${tally.total}`, label: t('agentInfo.pr.reviewsLabel') })
  }

  // Board 7's checks panel: one row per check, its state, and how long it ran — or, for a
  // queued one, how long it has waited, said as such.
  const showChecksPanel = checks !== undefined || checkList.length > 0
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
  const progressLabel =
    progress.total === 0
      ? t('agentInfo.pr.noChecks')
      : t('agentInfo.pr.checksDone', { done: progress.done, total: progress.total })

  // Board 8's CI fact: one sentence for the whole run.
  const ciLabel =
    ci === 'none'
      ? t('agentInfo.pr.ciNone')
      : ci === 'failing'
        ? t('agentInfo.pr.ciFailing', { failed: progress.failed, total: progress.total })
        : ci === 'running'
          ? t('agentInfo.pr.ciRunning', { done: progress.done, total: progress.total })
          : t(progress.total === 1 ? 'agentInfo.pr.ciPassingOne' : 'agentInfo.pr.ciPassing', { count: progress.total })

  const verdictLabels = Object.fromEntries(
    (Object.keys(VERDICT_LABELS) as ReviewerVerdict[]).map((verdict) => [verdict, t(VERDICT_LABELS[verdict])]),
  ) as Record<ReviewerVerdict, string>

  // The preview: the words are picked here; which shape it takes is `PRPreview`'s.
  const previewProps: PRPreviewProps | undefined = preview
    ? preview.state === 'failed'
      ? { state: 'failed', label: t('agentInfo.pr.previewFailed') }
      : {
        state: preview.state,
        label: t(preview.state === 'ready' ? 'agentInfo.pr.preview' : 'agentInfo.pr.previewDeploying'),
        url: preview.url,
        onOpen: (url) => void window.electronAPI.shell.openExternal(url),
      }
    : undefined

  // Board 8's line of facts. The CI sentence only when the checks are folded into it.
  // Unknown mergeability is left out: on one line of facts, "unknown" reads as a problem.
  const facts: PRFactProps[] = []
  if (showChecksPanel && !checksDetail) {
    facts.push({ icon: CI_FACT[ci].icon, tone: CI_FACT[ci].tone, spin: CI_FACT[ci].spin, label: ciLabel })
  }
  if (showMergeable && conflict === 'none') facts.push({ icon: GitMerge, tone: 'green', label: t('agentInfo.pr.mergeable') })
  if (showMergeable && conflict === 'conflict') facts.push({ icon: AlertTriangle, tone: 'red', label: t('agentInfo.pr.conflicts') })

  const hasReviewers = (reviewerList?.length ?? 0) > 0

  const fullHasContent = tiles.length > 0 || showChecksPanel || preview !== undefined || hasReviewers
  const compactHasContent =
    showChecksPanel ||
    (showMergeable && conflict !== 'unknown') ||
    diff !== undefined ||
    preview !== undefined ||
    hasReviewers

  const body: PRWatchCardBody | undefined =
    (variant === 'full' && fullHasContent) || (variant === 'compact' && compactHasContent)
      ? {
        variant,
        tiles: variant === 'full' ? tiles : undefined,
        facts: variant === 'compact' ? facts : undefined,
        diff: variant === 'compact' && diff ? { additions: diff.additions, deletions: diff.deletions } : undefined,
        preview: previewProps,
        // Worst first and capped, both by the watcher: `more` says what the cap left out.
        checks:
          showChecksPanel && checksDetail
            ? {
              title: t('agentInfo.pr.checksTitle'),
              progressLabel,
              checks: checkRows,
              more: hiddenChecks > 0 ? t('agentInfo.pr.checksMore', { count: hiddenChecks }) : undefined,
            }
            : undefined,
        reviewers: reviewerList && hasReviewers ? { reviewers: reviewerList, labels: verdictLabels } : undefined,
      }
      : undefined

  // Every line gates itself on having something to say: an empty band under a hairline
  // reads as a rendering bug.
  const showComments = commentRows.length > 0 || authors.length > 0 || showUnresolved

  const commentsProps: PRWatchCardComments | undefined = showComments
    ? {
      label: t('agentInfo.pr.commentsLabel'),
      // Two keys rather than one: the catalogue interpolates but does not pluralise.
      total:
        commentTotal > 0
          ? t(commentTotal === 1 ? 'agentInfo.pr.commentCount' : 'agentInfo.pr.commentsCount', { count: commentTotal })
          : undefined,
      unresolved: showUnresolved
        ? t(unresolved.one ? 'agentInfo.pr.unresolvedOne' : 'agentInfo.pr.unresolvedMany', { count: unresolved.total })
        : undefined,
      open: commentsOpen,
      onToggle: () => setCommentsOpen(!commentsOpen),
      tally: commentRows.length > 0 ? commentRows.map((row) => ({ label: t(row.label), value: row.value })) : undefined,
      // Who spoke, until we know what they said: the threads name their own authors.
      authors: authors.length > 0 && comments === null ? authors.join(', ') : undefined,
      loadingLabel: commentsLoading ? t('agentInfo.pr.commentsLoading') : undefined,
      error:
        commentsError && !commentsLoading
          ? { label: t(WATCH_ERROR_LABELS[commentsError].label), fix: t(WATCH_ERROR_LABELS[commentsError].fix) }
          : undefined,
      threads:
        comments !== null && comments.length > 0
          ? comments.map((thread) => threadLine(thread, openComments, now, t))
          : undefined,
      // Only when there is something to send; disabled, with its reason, when the agent is
      // gone.
      sendAll:
        unresolvedThreads.length > 0
          ? {
            label: t('agentInfo.pr.prepareAllThreads'),
            disabled: !canSendToAgent,
            disabledTitle: t('agentInfo.pr.prepareThreadNoAgent'),
            onSend: () => void sendToAgent(formatThreadsContext(unresolvedThreads)),
          }
          : undefined,
      // Counted but unreadable: every body came back empty.
      emptyLabel:
        comments !== null && comments.length === 0 && !commentsLoading ? t('agentInfo.pr.commentsEmpty') : undefined,
      // Where the open threads are, from the snapshot alone. A row opens the fold above.
      unresolvedList: showUnresolvedList
        ? {
          rows: unresolvedList.map((thread) => {
            const place = threadPlace(thread.path, thread.line)
            return {
              place: place.file,
              location: place.dir,
              locationTitle: place.full,
              onOpen: () => setCommentsOpen(true),
            }
          }),
          stateLabel: t(THREAD_STATE.open.label),
          openLabel: t('agentInfo.pr.showComments'),
          more: unresolved.hidden ? t('agentInfo.pr.unresolvedMore', { count: unresolved.hidden }) : undefined,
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
    // "#418 · magic-slash · by you" on board 7, "#418 · 9 files" on board 8.
    meta: prMetaParts(
      variant,
      {
        prNumber,
        repoSlug,
        author: metadata?.prAuthor,
        authoredByViewer: metadata?.prAuthoredByViewer,
        changedFiles: diff?.changedFiles,
      },
      {
        byYou: t('agentInfo.pr.byYou'),
        byAuthor: (author) => t('agentInfo.pr.byAuthor', { author }),
        files: (count) => t(count === 1 ? 'agentInfo.pr.fileCount' : 'agentInfo.pr.filesCount', { count }),
      },
    ),
    badge,
    open: { label: t('agentInfo.viewPullRequest'), onOpen: () => window.electronAPI.shell.openExternal(prUrl) },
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
    comments: commentsProps,
    // Merged: the last box, and the only one with a command attached.
    done: showDone
      ? {
        label: t('agentInfo.pr.state.merged'),
        actionLabel: t('agentInfo.launchDone'),
        onDone: () => void runSlashCommand(agentId, '/magic:done', t),
      }
      : undefined,
  }
}
