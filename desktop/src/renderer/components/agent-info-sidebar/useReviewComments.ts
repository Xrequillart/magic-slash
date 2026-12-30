import { useEffect, useRef, useState } from 'react'
import type {
  CardAlert,
  ReviewCommentCardProps,
  ReviewCommentsSectionProps,
  ReviewCommentsTab,
} from '@ds/desktop'
import { useStore } from '../../store'
import { resolveAgentTarget } from '../../utils/agentTerminals'
import { useT, type MessageKey, type Translate } from '../../i18n'
import { formatTimestamp, isCommitsOpen, reviewCommentsOutByDefault, type CommitsFold } from './utils'
import { runCommand, useIsRunning } from './commandRuns'
import type { PRCommentsFeed } from './usePRComments'
// Why the threads could not be read: the pull request card's own sentences.
import { WATCH_ERROR_LABELS } from './usePRWatchCard'
import {
  REVIEW_TABS,
  buildFixCommand,
  excerptLines,
  isBlocking,
  splitThreads,
  threadLocation,
} from './reviewCommentsModel'
import type { PRComment, PRReviewThread, PRStatusError, PRThreadMutationResult, PRWatchError } from '../../../types'
import { isPRStatusError } from '../../../types'

/**
 * THE DATA HALF of the Review step's comments section (#396). The drawing is
 * `ReviewCommentsSection` in the design system; which thread goes in which tab is
 * `reviewCommentsModel`'s. What is here is the state around them: the tab picked, each
 * thread's reply box and its draft, the write in flight, the error GitHub answered.
 *
 * NO OPTIMISTIC UPDATE. A reply or a resolve changes nothing on screen until GitHub has
 * confirmed it: the thread is re-read then (`reload`), and it is that read that moves it to
 * "Resolved" or shows the reply. Refused, the thread stays exactly as it was, the draft is
 * kept, and the reason is on its card.
 *
 * The threads come from the column's one reader (`usePRComments`), shared with the pull
 * request card: this hook reads nothing itself.
 */
export interface UseReviewCommentsInput {
  prUrl: string
  /** Terminal id "Fix with the agent" types into. */
  agentId: string
  feed: PRCommentsFeed
  /** The section is drawn (`shouldShowSection`). Off, the hook answers undefined. */
  show: boolean
  /**
   * Claude Code is waiting on an answer in the terminal: anything typed would answer it, so
   * "Fix with the agent" holds still, as the step's own button does.
   */
  locked: boolean
  /** Claude asks something: a fix under way stops turning, its button waits for the answer. */
  waiting: boolean
  /**
   * A review session reads somebody else's PR: the threads are followed and answered, never
   * fixed from here, so "Fix with the agent" is not offered.
   */
  reviewing?: boolean
}

/** One card's own state, kept by thread id. */
interface ThreadUi {
  replyOpen: boolean
  draft: string
  busy: 'reply' | 'resolve' | null
  alert?: CardAlert
}

const IDLE: ThreadUi = { replyOpen: false, draft: '', busy: null }

/** The tab labels, "To handle". */
const TAB_LABELS: Record<ReviewCommentsTab, MessageKey> = {
  toHandle: 'agentInfo.reviewComments.tab.toHandle',
  resolved: 'agentInfo.reviewComments.tab.resolved',
  general: 'agentInfo.reviewComments.tab.general',
}

const TAB_EMPTY: Record<ReviewCommentsTab, MessageKey> = {
  toHandle: 'agentInfo.reviewComments.empty.toHandle',
  resolved: 'agentInfo.reviewComments.empty.resolved',
  general: 'agentInfo.reviewComments.empty.general',
}

/** Why a reply or a resolve did not land, per GitHub's named failure. */
const WRITE_ERROR_LABELS: Record<PRWatchError, MessageKey> = {
  'no-token': 'agentInfo.reviewComments.error.noToken',
  'not-found': 'agentInfo.reviewComments.error.notFound',
  forbidden: 'agentInfo.reviewComments.error.forbidden',
  'rate-limited': 'agentInfo.reviewComments.error.rateLimited',
  network: 'agentInfo.reviewComments.error.network',
}

/** "2 h ago", or "now" inside the first minute. */
function ageOf(createdAt: string, now: number, t: Translate): string | undefined {
  const at = createdAt ? Date.parse(createdAt) : NaN
  if (!Number.isFinite(at)) return undefined
  return now - at < 60_000 ? t('relative.now') : t('relative.ago', { time: formatTimestamp(at, now, t) })
}

/**
 * A refused write as the card's strip: the sentence in the app's words, GitHub's own reason
 * under it (the one thing that tells "no write access" from "thread deleted").
 */
function writeAlert(error: PRStatusError, t: Translate): CardAlert {
  return { message: t(WRITE_ERROR_LABELS[error.error]), hint: error.message || undefined }
}

function openOnGitHub(url: string | undefined): (() => void) | undefined {
  return url ? () => void window.electronAPI.shell.openExternal(url) : undefined
}

export function useReviewComments({
  prUrl,
  agentId,
  feed,
  show,
  locked,
  waiting,
  reviewing = false,
}: UseReviewCommentsInput): ReviewCommentsSectionProps | undefined {
  const t = useT()
  const [activeTab, setActiveTab] = useState<ReviewCommentsTab>('toHandle')
  const [ui, setUi] = useState<Record<string, ThreadUi>>({})
  // The reader's last press on the chevron, for this PR only: the rule is the commits card's.
  const [fold, setFold] = useState<CommitsFold | undefined>(undefined)

  // The PR an answer belongs to: a write that lands after a switch to another PR must not
  // touch the new one's cards.
  const currentPr = useRef(prUrl)
  useEffect(() => {
    currentPr.current = prUrl
    setUi({})
    setActiveTab('toHandle')
    setFold(undefined)
  }, [prUrl])

  // Whether there is a terminal to type into: the agent's own, never the selection.
  const canFix = useStore((state) => resolveAgentTarget(agentId, state.activeTerminalId, state.terminals) !== null)

  const isRunning = useIsRunning(agentId)

  if (!show) return undefined

  const patch = (id: string, change: Partial<ThreadUi> | ((current: ThreadUi) => Partial<ThreadUi>)) =>
    setUi((all) => {
      const current = all[id] ?? IDLE
      return { ...all, [id]: { ...current, ...(typeof change === 'function' ? change(current) : change) } }
    })

  /** Runs one write on one thread; the card changes only once GitHub has said yes. */
  const write = (id: string, kind: 'reply' | 'resolve', run: () => Promise<PRThreadMutationResult>) => {
    const pr = prUrl
    patch(id, { busy: kind, alert: undefined })
    // The bridge never rejects; a rejection anyway (the IPC itself failing) reads as "unreachable".
    run()
      .catch((): PRThreadMutationResult => ({ error: 'network', message: '' }))
      .then((result) => {
        if (currentPr.current !== pr) return
        if (isPRStatusError(result)) {
          patch(id, { busy: null, alert: writeAlert(result, t) })
          return
        }
        patch(id, kind === 'reply' ? { busy: null, replyOpen: false, draft: '' } : { busy: null })
        feed.reload()
      })
  }

  const reply = (id: string) => {
    const body = (ui[id]?.draft ?? '').trim()
    if (!body || ui[id]?.busy) return
    write(id, 'reply', () => window.electronAPI.prWatcher.replyThread(id, body))
  }

  const resolve = (id: string) => {
    if (ui[id]?.busy) return
    write(id, 'resolve', () => window.electronAPI.prWatcher.resolveThread(id))
  }

  const fix = (id: string) => {
    const command = buildFixCommand(id)
    if (!command || ui[id]?.busy) return
    patch(id, { alert: undefined })
    void runCommand(agentId, `fix:${id}`, command, t)
  }

  const now = Date.now()
  const split = splitThreads(feed.threads ?? [])
  // Every thread answered, as opposed to none ever opened (a general comment alone).
  const settled = split.toHandle.length === 0 && split.resolved.length > 0

  const replyOf = (comment: PRComment) => ({
    id: comment.id,
    author: comment.author,
    avatarUrl: comment.avatarUrl,
    age: ageOf(comment.createdAt, now, t),
    body: comment.body,
  })

  const card = (thread: PRReviewThread, tab: ReviewCommentsTab): ReviewCommentCardProps & { id: string } => {
    const state = ui[thread.id] ?? IDLE
    const place = threadLocation(thread)
    const inline = tab !== 'general'
    const fixCommand = tab === 'toHandle' && !reviewing ? buildFixCommand(thread.id) : null
    return {
      id: thread.id,
      author: thread.root.author,
      avatarUrl: thread.root.avatarUrl,
      age: ageOf(thread.root.createdAt, now, t),
      badge: isBlocking(thread) ? { label: t('agentInfo.reviewComments.blocking'), tone: 'red' } : undefined,
      // An inline thread says where it hangs; a general comment has no place in the code, so
      // its link says where it can be read instead. Either opens the comment on GitHub.
      location: place?.label ?? t('agentInfo.reviewComments.openOnGitHub'),
      onOpenLocation: openOnGitHub(thread.root.url),
      excerpt: inline ? excerptLines(thread) : undefined,
      body: thread.root.body,
      replies: thread.replies.length > 0 ? thread.replies.map(replyOf) : undefined,
      resolved: tab === 'resolved',
      // Resolved: only answering is left. General: GitHub tracks no thread to answer or to
      // resolve, so the card is read-only.
      actions: inline
        ? {
            fix: fixCommand
              ? {
                  label: t('agentInfo.reviewComments.fix'),
                  busy: isRunning(`fix:${thread.id}`) && !waiting,
                  disabled: !canFix || locked || state.busy !== null,
                  onClick: () => fix(thread.id),
                }
              : undefined,
            reply: state.replyOpen
              ? undefined
              : {
                  label: t('agentInfo.reviewComments.reply'),
                  onClick: () => patch(thread.id, { replyOpen: true, alert: undefined }),
                },
            resolve: tab === 'toHandle'
              ? {
                  label: t('agentInfo.reviewComments.resolve'),
                  busy: state.busy === 'resolve',
                  onClick: () => resolve(thread.id),
                }
              : undefined,
          }
        : undefined,
      composer: inline && state.replyOpen
        ? {
            value: state.draft,
            placeholder: t('agentInfo.reviewComments.replyPlaceholder'),
            sendLabel: t('chat.send'),
            cancelLabel: t('common.cancel'),
            busy: state.busy === 'reply',
            onChange: (value) => patch(thread.id, { draft: value }),
            onSend: () => reply(thread.id),
            onCancel: () => patch(thread.id, { replyOpen: false, alert: undefined }),
          }
        : undefined,
      alert: state.alert,
    }
  }

  const readError = feed.error
  const total = split.toHandle.length + split.resolved.length + split.general.length
  // Nothing on screen yet and a read under way, or about to start: shut, on a loader. A re-read
  // behind comments already listed leaves the section as it is.
  const checking = total === 0 && (feed.loading || (feed.threads === null && !readError))
  const none = total === 0 && !checking && !readError
  // Closed when nothing is left to handle, open while something is; a press holds until that
  // changes, so a new comment to handle brings the section back out.
  const byDefault = reviewCommentsOutByDefault(split.toHandle.length, feed.threads != null)
  const open = isCommitsOpen(fold, byDefault)
  return {
    title: t('agentInfo.reviewComments.title'),
    count: split.toHandle.length > 0
      ? t('agentInfo.reviewComments.count', { count: split.toHandle.length })
      : settled ? t('agentInfo.reviewComments.settled')
        : none ? t('agentInfo.reviewComments.none') : undefined,
    settled,
    tabs: REVIEW_TABS.map((key) => ({ key, label: t(TAB_LABELS[key]), count: split[key].length })),
    activeTab,
    onSelectTab: setActiveTab,
    tabsLabel: t('agentInfo.reviewComments.tabsLabel'),
    threads: split[activeTab].map((thread) => card(thread, activeTab)),
    loading: checking,
    loadingLabel: t('agentInfo.reviewComments.loading'),
    none,
    empty: t(TAB_EMPTY[activeTab]),
    emptyHint: activeTab === 'toHandle' ? t('agentInfo.reviewComments.empty.hint') : undefined,
    alert:
      readError && !feed.loading
        ? { message: t(WATCH_ERROR_LABELS[readError].label), hint: t(WATCH_ERROR_LABELS[readError].fix) }
        : undefined,
    codeCopyLabels: { copy: t('common.copy'), copied: t('common.copied') },
    collapse: {
      open,
      label: t(open ? 'usage.minimize' : 'usage.expand'),
      onToggle: () => setFold({ open: !open, byDefault }),
    },
  }
}
