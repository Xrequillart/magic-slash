import { BrowserWindow } from 'electron'
import { readConfig } from '../config/config'
import { getAllTerminals, updateTerminalMetadataFromHook } from '../pty/terminal-manager'
import { addHistoryEntry } from '../config/activity-history'
import { fetchPRStatus, parsePRUrl } from '../github'
import { MAX_UNRESOLVED_THREADS } from '../github-graphql'
import { prPushNotification, prReviewNotification } from '../notifications/pr-review-message'
import { shouldEmitMerged } from './merge-detection'
import { reviewNotificationEvent, reviewerPushEvent, reviewerPushState } from './review-notification'
import { carryPendingReviewers, planStatusWrite } from './status-advance'
import {
  nextInterval,
  nextBackoff,
  snapshotKey,
  isTerminalPR,
  clampPollInterval,
  DEFAULT_POLL_INTERVAL_MS,
  MAX_POLL_INTERVAL_MS,
} from './scheduling'
import type {
  AggregatedReviewStatus,
  PRCheck,
  PRStatusError,
  PRStatusSnapshot,
  PRWatchError,
  RepositoryMetadata,
} from '../../types'
import { isPRStatusError } from '../../types'
import { t } from '../i18n'

/**
 * Remaining GraphQL budget below which the watcher stops writing this tick.
 *
 * Expressed in GraphQL POINTS, not REST requests: the GraphQL API has its own
 * 5000 points/hour pool, entirely separate from the REST pool the old code read.
 * 500 points is 10 % of that hourly budget, which leaves room for the things the
 * user actually triggers (skills shelling out to `gh`) after the watcher has
 * decided to stand down.
 */
const RATE_LIMIT_SAFETY_FLOOR = 500
const NOTIFICATION_COOLDOWN_MS = 5 * 60 * 1000

/**
 * Minimum spacing between two focus-triggered ticks. Alt-tabbing is not a request
 * for fresh data, and without this an alt-tab-heavy minute would issue a GraphQL
 * query per PR per switch. Deliberately NOT applied to the card's refresh button:
 * a click is an explicit ask, and refusing it because a background poll happened
 * to land a second earlier makes the button look broken.
 */
const FOCUS_TICK_THROTTLE_MS = 15_000

/**
 * How many checks the card is given to list. A monorepo can attach dozens, and this
 * list is persisted per agent per repo, so it stays a preview — `prChecks.total` is
 * what says how many there really are, and the card says how many it is not showing.
 */
const CHECK_LIST_CAP = 20

/** Worst first, so a list cut at the cap still leads with what needs acting on. */
const CHECK_STATE_ORDER: Record<PRCheck['state'], number> = {
  failed: 0,
  running: 1,
  passed: 2,
  skipped: 3,
}

interface LastKnown {
  status: AggregatedReviewStatus
  /** Tracked so a merge is emitted once per PR, not on every subsequent tick. */
  merged: boolean
  /** Composite identity (head SHA + updatedAt + rollup + check/comment counts) — see `snapshotKey`. */
  key: string
}

/** One card to keep up to date: a repository entry, on a terminal, carrying a PR URL. */
interface Target {
  terminalId: string
  repoPath: string
  prUrl: string
  existing: RepositoryMetadata
}

/**
 * The targets as they stand once GitHub has answered. A skill can write on the same entry
 * during the read (a review that starts again dates itself on it), and the entry is written
 * back whole: built from the copy taken before the read, it would undo that. One that moved
 * to another PR meanwhile is left out, this answer is not about it.
 */
function afterRead(group: Target[]): Target[] {
  const terminals = getAllTerminals()
  return group.flatMap((target) => {
    const existing = terminals.find((t) => t.id === target.terminalId)?.metadata?.repositoryMetadata?.[target.repoPath]
    return existing?.prUrl === target.prUrl ? [{ ...target, existing }] : []
  })
}

/** Backoff bookkeeping for a PR whose last read failed. */
interface RetryState {
  /** Consecutive failures, feeding the backoff ladder. */
  attempt: number
  /** Epoch ms before which this PR must not be read again. */
  notBefore: number
}

interface TickOptions {
  /**
   * Run even when `prReviews.enabled` is false, ignore the per-PR backoff, and
   * stamp the freshness of the read even when nothing moved. Set only by an
   * explicit user action — the card's refresh button — which is why an unchanged
   * PR is still worth a write here and never is on the periodic tick.
   */
  force?: boolean
  /** Restrict the tick to a single PR (manual refresh of one card). */
  prUrl?: string
}

export class PRReviewWatcher {
  /**
   * A self-rescheduling timeout, NOT a fixed interval: the cadence is recomputed
   * after every tick from what the PRs actually look like (see `scheduleNext`).
   */
  private timeoutId: ReturnType<typeof setTimeout> | null = null
  /** Whether the watcher is supposed to keep polling — survives an in-flight tick. */
  private active = false
  /** Guards against overlapping ticks (a slow tick + a focus tick). */
  private ticking = false
  /**
   * Resolves when the in-flight tick has finished, so a manual refresh can queue
   * behind it instead of being turned away by the guard above. Null when idle.
   */
  private inFlight: Promise<void> | null = null
  private pollIntervalMs: number = DEFAULT_POLL_INTERVAL_MS
  private lastTickAt: number | null = null
  private watchingCount: number = 0
  /**
   * Per PR URL: when the last notification went out, and which event it was. The
   * event id is what stops two cards sharing one PR from announcing it twice.
   */
  private lastNotified = new Map<string, { at: number; eventId: string }>()
  private lastKnownStatus = new Map<string, LastKnown>()
  /** Attempt count + earliest next read, per failing PR. Always written and cleared together. */
  private retries = new Map<string, RetryState>()
  private getMainWindow: () => BrowserWindow | null
  private showNotification: (title: string, body: string) => void

  constructor(
    getMainWindow: () => BrowserWindow | null,
    showNotification: (title: string, body: string) => void,
  ) {
    this.getMainWindow = getMainWindow
    this.showNotification = showNotification

    // Same clamping as `setInterval()`: one rule for "what cadence is allowed",
    // wherever the value comes from.
    this.pollIntervalMs = clampPollInterval(readConfig().prReviews?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS)
  }

  start(): void {
    if (this.active) return
    this.active = true
    void this.tick()
  }

  stop(): void {
    this.active = false
    if (this.timeoutId) {
      clearTimeout(this.timeoutId)
      this.timeoutId = null
    }
  }

  setEnabled(enabled: boolean): void {
    if (enabled) this.start()
    else this.stop()
  }

  setInterval(ms: number): void {
    // Clamped here as well as at the IPC boundary: this method is also reached
    // from the remote-sync mirror, and a row carrying a bad value must not be
    // able to drive the timer.
    this.pollIntervalMs = clampPollInterval(ms)
    if (this.active) {
      this.stop()
      this.start()
    }
  }

  getStatus() {
    const config = readConfig()
    return {
      // Absent means ON — the same reading as tick(), and as pr-review-handlers.ts.
      enabled: config.prReviews?.enabled !== false,
      pollIntervalMs: this.pollIntervalMs,
      watchingCount: this.watchingCount,
      lastTickAt: this.lastTickAt,
    }
  }

  onResume(): void {
    void this.tick()
  }

  /**
   * `/magic:pr` just attached a PR URL to a repository (via the `/metadata` hook).
   * Nothing used to wake the watcher on that, so a freshly created PR showed an
   * empty card for up to a full poll interval. Scoped to the announced URL: one
   * new PR is one query, not a sweep of every PR on the machine, and a single-PR
   * tick deliberately leaves the shared timer alone.
   */
  onPRUrlAnnounced(prUrl: string): void {
    void this.tick({ prUrl })
  }

  /**
   * The window came to the front. Throttled, because alt-tabbing through the app
   * a dozen times is not a dozen requests for fresh data.
   */
  onFocus(): void {
    if (this.isFocusThrottled()) return
    void this.tick()
  }

  /**
   * Explicit user refresh, from the card's button. Always reads — no staleness
   * throttle: the user asking is the whole point, and one scoped read is one
   * GraphQL query.
   *
   * Spam is bounded by serialisation rather than by a clock: a click landing while
   * a tick is in flight waits for it instead of being refused, so a double-click
   * costs one read plus one read, never two overlapping sweeps, and the card's
   * spinner stays honest until real data has landed.
   */
  async refresh(prUrl?: string): Promise<{ refreshed: boolean }> {
    // Captured before awaiting: `tick`'s `finally` clears the field, and we need
    // the promise that was in flight when the click arrived.
    const inFlight = this.inFlight
    if (inFlight) await inFlight
    // Report what `tick` actually did, not what we asked it to do: it still bails
    // on the concurrency guard if yet another tick slipped in, and claiming
    // success there stops the card's spinner with no fresh data.
    const refreshed = await this.tick({ force: true, prUrl })
    return { refreshed }
  }

  private isFocusThrottled(): boolean {
    return this.lastTickAt !== null && Date.now() - this.lastTickAt < FOCUS_TICK_THROTTLE_MS
  }

  /** Arms the next tick, unless the watcher has been switched off meanwhile. */
  private scheduleNext(delayMs: number): void {
    if (!this.active) return
    if (this.timeoutId) clearTimeout(this.timeoutId)
    this.timeoutId = setTimeout(() => {
      this.timeoutId = null
      void this.tick()
    }, clampPollInterval(delayMs))
  }

  /** Resolves to whether this call actually performed a read pass. */
  async tick(options: TickOptions = {}): Promise<boolean> {
    if (this.ticking) return false
    this.ticking = true
    let tickDone: () => void = () => {}
    this.inFlight = new Promise<void>((resolve) => { tickDone = resolve })
    this.lastTickAt = Date.now()

    // A single-PR refresh must not re-arm the shared timer: the cadence it would
    // compute describes one PR, and applying it would delay all the others.
    const reschedule = !options.prUrl
    // Seed with the configured cadence so a tick that finds nothing to poll still
    // comes back to discover newly created PRs.
    const candidateDelays: number[] = [this.pollIntervalMs]
    // Overrides the min above: a low GraphQL budget is a reason to slow EVERYTHING
    // down, and a min() over per-PR cadences could never express that.
    let budgetLow = false

    try {
      const config = readConfig()
      // Absent means ENABLED. An explicit refresh bypasses the setting entirely.
      if (!options.force && config.prReviews?.enabled === false) return false

      const terminals = getAllTerminals()
      const targets: Target[] = []

      for (const terminal of terminals) {
        const repoMap = terminal.metadata?.repositoryMetadata || {}
        for (const [repoPath, repoMeta] of Object.entries(repoMap)) {
          const prUrl = repoMeta?.prUrl
          if (!prUrl) continue
          if (options.prUrl && prUrl !== options.prUrl) continue
          // Merged or closed is terminal: the status cannot change again, the
          // `merged` activity event has already been emitted (prMerged is written
          // with it), and polling on would only burn GraphQL budget. Same
          // predicate as the post-read cadence decision below.
          if (isTerminalPR({
            state: repoMeta.prState,
            merged: repoMeta.prMerged === true,
            closed: repoMeta.prClosed === true,
          })) continue
          targets.push({ terminalId: terminal.id, repoPath, prUrl, existing: repoMeta })
        }
      }

      this.watchingCount = targets.length

      // The SAME PR can be attached to several targets — two agents on one repo,
      // or one agent with the repo mounted twice. Reading it once per target would
      // spend N queries where one suffices, and would let the first target's
      // change-detection entry make the others look unchanged. Group first, read
      // once, then fan the single result out to every target that shares the URL.
      const byUrl = new Map<string, Target[]>()
      for (const target of targets) {
        const group = byUrl.get(target.prUrl)
        if (group) group.push(target)
        else byUrl.set(target.prUrl, [target])
      }

      for (const [prUrl, group] of byUrl) {
        const now = Date.now()
        const notBefore = this.retries.get(prUrl)?.notBefore ?? 0
        if (!options.force && notBefore > now) {
          // Still in backoff. Keep the timer aware of when it becomes readable again.
          candidateDelays.push(notBefore - now)
          continue
        }

        try {
          const result: PRStatusSnapshot | PRStatusError | null = await fetchPRStatus(prUrl)
          // null means the URL never parsed as a PR — nothing to report, nothing to retry.
          if (result === null) continue

          if (isPRStatusError(result)) {
            candidateDelays.push(this.noteFailure(group, result.error, result.retryAtMs))
            continue
          }

          this.retries.delete(prUrl)
          for (const target of afterRead(group)) {
            // `force` is only ever set by the card's refresh button, and a click is
            // the one case where an unchanged PR still has something to report:
            // the freshness stamp. See `applySnapshot`.
            this.applySnapshot(target.terminalId, target.repoPath, prUrl, target.existing, result, terminals, {
              stampFreshness: options.force === true,
            })
          }

          if (result.rateLimitRemaining < RATE_LIMIT_SAFETY_FLOOR) {
            // `continue`, not `return`: bailing out of the whole tick always
            // starved the SAME PRs, since the loop order follows the terminal
            // list. The snapshot in hand is applied regardless — its points are
            // already spent — and the budget is protected by stretching the
            // cadence to the ceiling instead of by dropping PRs.
            console.warn(`[PRReviewWatcher] GraphQL budget low (${result.rateLimitRemaining} points), backing off`)
            budgetLow = true
            continue
          }

          const interval = nextInterval({
            hasRunningChecks: result.checksSummary.running > 0,
            isTerminal: isTerminalPR({ state: result.state, merged: result.merged, closed: result.closed }),
            configuredMs: this.pollIntervalMs,
          })
          if (interval !== null) candidateDelays.push(interval)
        } catch (err) {
          console.error(`[PRReviewWatcher] Failed to refresh ${prUrl}:`, err)
          candidateDelays.push(this.noteFailure(group, 'network'))
        }
      }
      return true
    } finally {
      this.ticking = false
      this.inFlight = null
      tickDone()
      if (reschedule) {
        this.scheduleNext(budgetLow ? MAX_POLL_INTERVAL_MS : Math.min(...candidateDelays))
      } else if (this.active && this.timeoutId === null) {
        // A single-PR tick must not re-arm the shared cadence with a delay computed
        // from one PR — but it must not leave the watcher unarmed either. That is
        // exactly what happened when the periodic timer fired mid-refresh: it nulled
        // `timeoutId`, its own `tick()` bailed on the `ticking` guard, and this
        // `finally` skipped rescheduling, so polling stopped until the next focus
        // event or restart. Re-arm at the configured cadence instead.
        this.scheduleNext(this.pollIntervalMs)
      }
    }
  }

  /**
   * Records a failed read: advances the backoff ladder and persists the error so
   * the card can name it. Returns the backoff delay, for the tick's cadence maths.
   *
   * The persist is gated on the error VALUE moving, and `prLastCheckedAt` is
   * deliberately OUTSIDE that comparison: it changes on every single tick, so
   * letting it decide would make the gate meaningless and put a Supabase agent
   * write on the queue every 60 s per agent for as long as `gh` stays logged out.
   * It rides along with the writes that happen for another reason instead, which
   * is why the card's freshness stamp freezes during a sustained outage — the
   * error message beside it is the live signal.
   *
   * Written BEFORE any change-detection guard: routing failures through the same
   * `continue` as an unchanged snapshot is what kept them mute.
   */
  private noteFailure(group: Target[], error: PRWatchError, retryAtMs?: number): number {
    const prUrl = group[0].prUrl
    const attempt = (this.retries.get(prUrl)?.attempt ?? 0) + 1
    const now = Date.now()
    // `retryAtMs` is an absolute deadline, not a duration — `nextBackoff`
    // converts it against the same `now` used to arm `notBefore` below.
    const backoff = nextBackoff(attempt, retryAtMs, now)
    this.retries.set(prUrl, { attempt, notBefore: now + backoff })

    // Every card showing this PR must name the failure, not just the first one:
    // the backoff is per URL, but the error is rendered per target.
    for (const target of afterRead(group)) {
      // `existing` is re-read from the terminal metadata, so it is the authoritative
      // record of what was last persisted.
      if (target.existing.prWatchError === error) continue
      updateTerminalMetadataFromHook(target.terminalId, {
        repositoryMetadata: {
          [target.repoPath]: { ...target.existing, prWatchError: error, prLastCheckedAt: now },
        },
      })
    }

    return backoff
  }

  private applySnapshot(
    terminalId: string,
    repoPath: string,
    prUrl: string,
    existing: RepositoryMetadata,
    snapshot: PRStatusSnapshot,
    terminals: ReturnType<typeof getAllTerminals>,
    /**
     * Persist the read even when the snapshot is byte-for-byte the one already on
     * the card. Set only for a user-triggered refresh: the click's only visible
     * outcome on an unchanged PR IS the freshness stamp moving, and a button that
     * leaves the UI exactly as it was reads as broken. Deliberately NOT set for
     * the periodic tick, where the same write would queue a Supabase agent write
     * per agent per poll interval forever — see `noteFailure`.
     */
    { stampFreshness }: { stampFreshness: boolean },
  ): void {
    const now = Date.now()
    // `terminal` is the live object (`updateTerminalMetadataFromHook` replaces its metadata
    // in place), not a copy from the start of the tick: two repos of one agent can each move
    // its status within a single tick.
    const terminal = terminals.find(t => t.id === terminalId)
    // A reviewer session looks at somebody else's PR. Its card stays fresh, and that is all:
    // what happens on GitHub is the AUTHOR's news. Their own session records the verdicts
    // and the merge, and is told about them; here the status belongs to /magic:review alone.
    // One exception, the author pushing since the review (#406): see `reviewerPushState`.
    const reviewing = terminal?.metadata?.type === 'reviewer'
    const pushState = reviewing ? reviewerPushState(existing.review, snapshot) : undefined
    const key = snapshotKey(
      snapshot.headSha,
      snapshot.updatedAt,
      snapshot.rollupState,
      snapshot.checksSummary,
      snapshot.commentCounts,
      {
        status: snapshot.status,
        state: snapshot.state,
        mergeable: snapshot.mergeable,
        reviewers: snapshot.reviewers,
        // The card lists the checks by name now, so their individual outcomes are
        // part of what a "changed" snapshot means: see `snapshotKey`.
        checkStates: snapshot.checks.map(
          (check) => `${check.name}:${check.state}${check.queued ? ':queued' : ''}:${check.startedAt ?? ''}`,
        ),
        latestFeedbackAt: snapshot.latestFeedback?.at,
        reviewerVerdicts: snapshot.reviewerList.map((reviewer) => `${reviewer.login}:${reviewer.verdict}${reviewer.isViewer ? ':me' : ''}`),
        title: snapshot.title,
        author: snapshot.author,
        authoredByViewer: snapshot.authoredByViewer,
        headBranch: snapshot.headBranch,
        baseBranch: snapshot.baseBranch,
        diff: snapshot.diff,
        preview: snapshot.preview,
        unresolvedThreads: snapshot.unresolvedThreads.map((thread) => `${thread.path}:${thread.line ?? ''}`),
        unresolvedThreadCount: snapshot.unresolvedThreadCount,
        unresolvedThreadCountIncomplete: snapshot.unresolvedThreadCountIncomplete === true,
        // A reply alone moves nothing else the key holds, yet changes the reviewer's badges.
        repliedThreadUrls: snapshot.repliedThreadUrls,
        // What the reviewer's state is derived from on the session's side: a review finished
        // or posted since the last read must be measured against the PR, even if it did not move.
        reviewBasis: pushState
          ? `${existing.review?.result?.headSha ?? ''}:${pushState.prPushSinceReview?.count ?? ''}:${(pushState.prRepliedUrls ?? []).join(',')}:${(pushState.prReplyUnknownUrls ?? []).join(',')}`
          : undefined,
      },
    )
    // Keyed by TARGET, not by URL: one PR can feed several cards, and a URL-wide
    // entry would let the first card mark the snapshot "seen" and leave every
    // other card empty. History entries and the merge event are per agent too, so
    // per-target state is the correct scope for all three.
    const targetKey = `${terminalId}|${repoPath}|${prUrl}`
    const previous = this.lastKnownStatus.get(targetKey)
    // A stale error must be cleared even when nothing else moved, otherwise a
    // transient failure stays on the card forever. Falling through on
    // `stampFreshness` is safe rather than a special write path: the transition
    // effects below (history entry, merge event, notification) all compare against
    // `previous`, and an unchanged key means every one of them is a no-op.
    //
    // Nor when the session's status has fallen behind a PR that did not move: a skill
    // writing `Review addressed` just after a review landed leaves nothing new to read.

    const statusBehind =
      !reviewing && planStatusWrite(existing, snapshot, terminal?.metadata?.status).status !== undefined
    // Nor can a card that holds no read at all be skipped: a repository moved to another PR and back
    // starts from its URL alone, on a PR this map has already seen.
    const cardEmpty = existing.prLastSuccessAt === undefined
    if (previous && previous.key === key && existing.prWatchError === undefined && !stampFreshness && !statusBehind && !cardEmpty) return

    // Name, state and timing only, worst first. The run URLs are dropped on purpose:
    // this object is copied into the `agents` jsonb on every write, and a dozen GitHub
    // URLs would cost more than the whole rest of the snapshot for a link the card
    // does not offer. The timestamps stay — they are what the card's durations are
    // computed from, against its own clock, so they cost one write per transition
    // rather than one per second. `sort` is stable, so GitHub's own order survives
    // inside each bucket, and the cut keeps the checks somebody has to act on.
    const checkList: PRCheck[] = [...snapshot.checks]
      .sort((a, b) => CHECK_STATE_ORDER[a.state] - CHECK_STATE_ORDER[b.state])
      .slice(0, CHECK_LIST_CAP)
      .map(({ name, state, queued, startedAt, completedAt }) => ({
        name,
        state,
        ...(queued ? { queued } : {}),
        ...(startedAt ? { startedAt } : {}),
        ...(completedAt ? { completedAt } : {}),
      }))

    // A read GitHub refused the review requests of knows nothing about who is
    // awaited: keep the previous pending entries rather than drop them — see
    // `carryPendingReviewers`.
    const reviewerList = snapshot.reviewRequestsUnavailable
      ? carryPendingReviewers(existing.prReviewerList, snapshot.reviewerList)
      : snapshot.reviewerList

    const repoMeta: RepositoryMetadata = {
      ...existing,
      // Legacy fields, still read by RepositoryCard and by the Team page.
      prReviewStatus: snapshot.status,
      prReviewCommentCount: snapshot.commentCount,
      prReviewers: snapshot.reviewers,
      prReviewUpdatedAt: snapshot.updatedAt,
      prMerged: snapshot.merged,
      prClosed: snapshot.closed,
      prState: snapshot.state,
      prChecks: snapshot.checksSummary,
      // Supersedes `prRunningChecks`/`prFailedChecks`, which are no longer written:
      // this carries both, plus the checks that passed. Whatever an older version
      // left in those two keys stays in the jsonb and is simply ignored — the card
      // only falls back to them when `prCheckList` is absent altogether.
      prCheckList: checkList,
      prCommentCounts: snapshot.commentCounts,
      // Already deduped and capped by `mapPullRequestToSnapshot`.
      prCommentAuthors: snapshot.commentAuthors,
      prLastCheckedAt: now,
      // Success only: `noteFailure` never writes it, so the card can date its data.
      prLastSuccessAt: now,
      // 0, not absent, when nobody else has spoken: absent means "never recorded"
      // and would keep the next first comment from being announced.
      prLastFeedbackAt: snapshot.latestFeedback?.at ?? 0,
      prReviewerList: reviewerList,
      prUnresolvedThreads: snapshot.unresolvedThreads.slice(0, MAX_UNRESOLVED_THREADS),
      prUnresolvedThreadCount: snapshot.unresolvedThreadCount,
    }
    // Absent, not `undefined`: GitHub reporting UNKNOWN must render as "unknown",
    // and the metadata merge only strips undefined at the top level.
    if (snapshot.mergeable === undefined) delete repoMeta.prMergeable
    else repoMeta.prMergeable = snapshot.mergeable
    // Same rule for the parts a read may not carry: a preview torn down, a diff
    // GitHub did not compute. What is gone from GitHub is gone from the card.
    if (snapshot.title === undefined) delete repoMeta.prTitle
    else repoMeta.prTitle = snapshot.title
    if (snapshot.author === undefined) delete repoMeta.prAuthor
    else repoMeta.prAuthor = snapshot.author
    if (snapshot.authoredByViewer === undefined) delete repoMeta.prAuthoredByViewer
    else repoMeta.prAuthoredByViewer = snapshot.authoredByViewer
    if (snapshot.headBranch === undefined) delete repoMeta.prHeadBranch
    else repoMeta.prHeadBranch = snapshot.headBranch
    if (snapshot.baseBranch === undefined) delete repoMeta.prBaseBranch
    else repoMeta.prBaseBranch = snapshot.baseBranch
    if (snapshot.diff === undefined) delete repoMeta.prDiff
    else repoMeta.prDiff = snapshot.diff
    if (snapshot.preview === undefined) delete repoMeta.prPreview
    else repoMeta.prPreview = snapshot.preview
    if (snapshot.unresolvedThreadCountIncomplete) repoMeta.prUnresolvedThreadCountIncomplete = true
    else delete repoMeta.prUnresolvedThreadCountIncomplete
    // A successful read clears any previous failure.
    delete repoMeta.prWatchError
    // The reviewer's side (#406), never the oids it is derived from: what is gone is gone.
    if (pushState) {
      for (const field of ['prHeadSha', 'prPushSinceReview', 'prRepliedUrls', 'prReplyUnknownUrls'] as const) {
        if (pushState[field] === undefined) delete repoMeta[field]
      }
      Object.assign(repoMeta, pushState)
    }

    // The session's own status, moved forward by what this read saw happen — see
    // `status-advance.ts` for what counts as fresh and why it never goes backwards.
    const plan = reviewing
      ? { suppressHistory: { changesRequested: true, merged: true } }
      : planStatusWrite(existing, snapshot, terminal?.metadata?.status)

    // ONE write for both: the status change's history entry is emitted by the
    // metadata listener (`onMetadataChange` in ipc/terminal-handlers.ts, through
    // STATUS_TO_ACTION) on this very call, so splitting it in two would only open a
    // window where the card and the status disagree.
    updateTerminalMetadataFromHook(terminalId, {
      repositoryMetadata: { [repoPath]: repoMeta },
      ...(plan.status ? { status: plan.status } : {}),
    })

    // History entry on transition. The persisted status is the baseline when the
    // in-memory map is empty, otherwise every launch re-logged the verdict of every
    // PR already approved.
    //
    // A `changes requested` written to the session just above has ALREADY logged
    // `review_changes_requested` through the metadata listener; logging it here too
    // would count one request twice. When the status was held instead (already past
    // it, or `done`), nothing was logged and this entry is the only record — see
    // `planStatusWrite`.
    const prevStatus = previous?.status ?? existing.prReviewStatus
    if (!reviewing && prevStatus !== snapshot.status) {
      if (
        (snapshot.status === 'approved' || snapshot.status === 'changes-requested') &&
        !plan.suppressHistory.changesRequested
      ) {
        addHistoryEntry({
          agentId: terminalId,
          agentName: terminal?.metadata?.title || terminal?.name || terminalId,
          action: snapshot.status === 'approved' ? 'review_approved' : 'review_changes_requested',
          ticketId: terminal?.metadata?.ticketId,
          description: terminal?.metadata?.description,
          repositories: terminal?.repositories || [],
        })
      }
    }

    // Merge is GitHub-sourced, so the flow metrics get a reliable cycle end
    // even when nobody runs /magic:done. Deliberately OUTSIDE the status
    // transition above: merging an approved PR leaves `status` at 'approved',
    // so gating on a status change would drop this event.
    //
    // Same suppression as above: a `PR merged` written to the session has already
    // logged `merged` through STATUS_TO_ACTION.
    if (shouldEmitMerged(previous, snapshot, existing) && !plan.suppressHistory.merged) {
      addHistoryEntry({
        agentId: terminalId,
        agentName: terminal?.metadata?.title || terminal?.name || terminalId,
        action: 'merged',
        ticketId: terminal?.metadata?.ticketId,
        description: terminal?.metadata?.description,
        repositories: terminal?.repositories || [],
      })
    }

    // Notify only if the window is not focused, on something new since the last
    // PERSISTED read — see `reviewNotificationEvent` for why not the in-memory map.
    //
    // A verdict change always goes out. New feedback alone respects a cooldown, so
    // a reviewer leaving five comments one by one is one notification, not five.
    // The event id makes a second card on the same PR a no-op either way.
    //
    // Opting out is per kind and read here rather than at the sink: the master
    // switch in main/index.ts silences everything, this one silences only the
    // watcher — see Settings → Notifications → Pull requests. Absent means never
    // chosen, which is ON.
    const mainWindow = this.getMainWindow()
    const windowFocused = mainWindow?.isFocused() ?? false
    const event = reviewNotificationEvent(existing, snapshot)
    const notifyAllowed = readConfig().notifications?.prReview !== false
    // A URL is not a message: the agent's ticket (or its title) plus the PR number is how the
    // person thinks about the same object.
    const subject = {
      label: terminal?.metadata?.ticketId || terminal?.metadata?.title || terminal?.name,
      prNumber: parsePRUrl(prUrl)?.number,
    }
    if (event && !reviewing && notifyAllowed && !windowFocused) {
      const eventId = event.kind === 'status' ? `status:${event.status}` : `feedback:${event.at}`
      const last = this.lastNotified.get(prUrl)
      const cooling = event.kind === 'feedback' && last !== undefined && now - last.at < NOTIFICATION_COOLDOWN_MS
      if (last?.eventId !== eventId && !cooling) {
        this.lastNotified.set(prUrl, { at: now, eventId })
        const { title, body } = prReviewNotification(t, {
          ...(event.kind === 'status'
            ? { status: event.status, reviewers: snapshot.reviewers }
            // New feedback under an unchanged verdict reads as a comment, credited
            // to whoever wrote it — the one login that is certain here.
            : { status: 'commented' as const, reviewers: [event.author] }),
          ...subject,
        })
        this.showNotification(title, body)
      }
    }

    // The author pushed to a PR this reviewer session has reviewed (#406): its own block, the
    // one above stays the author's. Once per push (the new head is the event's id, and the
    // persisted head the baseline), same window and setting gates, no cooldown.
    const push = reviewing
      ? reviewerPushEvent(existing, snapshot, terminal?.metadata?.status, pushState?.prPushSinceReview)
      : null
    if (push && notifyAllowed && !windowFocused) {
      const eventId = `push:${push.sha}`
      if (this.lastNotified.get(prUrl)?.eventId !== eventId) {
        this.lastNotified.set(prUrl, { at: now, eventId })
        const { title, body } = prPushNotification(t, {
          author: push.author,
          count: push.count,
          ...subject,
        })
        this.showNotification(title, body)
      }
    }

    this.lastKnownStatus.set(targetKey, {
      status: snapshot.status,
      merged: snapshot.merged,
      key,
    })

    // A nudge, not the data source: the authoritative copy of the whole snapshot
    // reaches the renderer through `terminal:metadata` (repositoryMetadata), so
    // this payload deliberately stays at what it has always carried.
    if (mainWindow) {
      mainWindow.webContents.send('prWatcher:updated', {
        terminalId,
        repoPath,
        prUrl,
        status: snapshot.status,
        commentCount: snapshot.commentCount,
        reviewers: snapshot.reviewers,
        merged: snapshot.merged,
        closed: snapshot.closed,
      })
    }
  }
}
