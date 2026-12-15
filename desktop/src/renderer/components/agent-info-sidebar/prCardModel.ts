/**
 * The decisions behind the pull request card, with no React in sight.
 *
 * WHY A MODULE OF ITS OWN. The root Vitest suite runs on the root `node_modules`, where
 * React does not exist, so `usePRWatchCard.ts` cannot be imported by a test. What is worth
 * asserting is not the markup but the choices: which variant, how many checks are done,
 * what the tiles say, when the clock has to tick every second. Those live here, as plain
 * functions over the watcher's snapshot, and the card only translates and draws.
 *
 * Type imports, the design system's import-free `checkDuration` and one constant from
 * `types.ts` only, so the test resolves this file without pulling a single component.
 */
import { checkDurationLabel } from '@ds/desktop/checkDuration'
import type {
  PRState,
  PRCheck,
  PRChecksSummary,
  PRDiffSize,
  PRPreview,
  PRReviewer,
  RepositoryMetadata,
} from '../../../types'
import { THREADS_READ_CAP } from '../../../types'

/**
 * Board 7 (`full`) until someone has reviewed, board 8 (`compact`) from then on.
 *
 * "Reviewed" is a reviewer whose verdict is not `pending`: a requested review that was
 * never posted is still the waiting stage, where the checks are what the author watches.
 * Rows written before `prReviewerList` existed fall back on the aggregated verdict, which
 * only ever says `approved`, `changes-requested` or `commented` once a review exists.
 */
export type PRCardVariant = 'full' | 'compact'

export function prCardVariant(
  metadata: Pick<RepositoryMetadata, 'prReviewerList' | 'prReviewStatus'> | undefined,
): PRCardVariant {
  const reviewers = metadata?.prReviewerList
  if (reviewers) return reviewers.some((reviewer) => reviewer.verdict !== 'pending') ? 'compact' : 'full'
  const status = metadata?.prReviewStatus
  return status && status !== 'pending' ? 'compact' : 'full'
}

/**
 * How far the run is: finished checks over all of them.
 *
 * The summary is the authority when there is one — the list is capped at 20, the counts
 * are not. Without it (a row older than both), the list is all there is.
 */
export interface ChecksProgress {
  done: number
  total: number
  running: number
  failed: number
}

export function checksProgress(summary: PRChecksSummary | undefined, list: readonly PRCheck[]): ChecksProgress {
  if (summary) {
    return {
      done: summary.passed + summary.failed + summary.skipped,
      total: summary.total,
      running: summary.running,
      failed: summary.failed,
    }
  }
  const running = list.filter((check) => check.state === 'running').length
  const failed = list.filter((check) => check.state === 'failed').length
  return { done: list.length - running, total: list.length, running, failed }
}

/**
 * The one-line CI verdict of the compact card — "CI green, 5 checks".
 *
 * Worst first: one failure makes the run red whatever is still going, because nothing
 * still running can turn it green again.
 */
export type CISummary = 'none' | 'failing' | 'running' | 'passing'

export function ciSummary(progress: ChecksProgress): CISummary {
  if (progress.total === 0) return 'none'
  if (progress.failed > 0) return 'failing'
  if (progress.running > 0) return 'running'
  return 'passing'
}

/**
 * Whether the card lists every check with its duration, or folds the run to one sentence.
 *
 * The full card always lists them. The compact one folds them only when there is nothing
 * left to watch — every check passed (or skipped), or there are none: then "CI green, 5
 * checks" is the whole story. While a check still runs, waits in the queue or has failed,
 * which one and for how long is what the author needs, review or not.
 */
export function showsChecksDetail(variant: PRCardVariant, ci: CISummary): boolean {
  return variant === 'full' || ci === 'running' || ci === 'failing'
}

/**
 * What the header pill says, as boards 7 and 8 draw it.
 *
 * On an OPEN PR, the state ("Open", board 7) until a reviewer has actually spoken, then
 * the verdict ("Changes requested", board 8): a pending request is not a verdict, and
 * "Pending" in that slot would hide that the PR is open. Draft, merged and closed always
 * keep the slot — those say something a verdict cannot. With no state known at all, a
 * posted verdict is still worth showing; nothing is guessed otherwise.
 */
export type HeaderPill = 'state' | 'verdict' | 'none'

export function headerPill(
  state: PRState | undefined,
  reviewStatus: RepositoryMetadata['prReviewStatus'],
): HeaderPill {
  const verdict = reviewStatus !== undefined && reviewStatus !== 'pending'
  if (state === 'open') return verdict ? 'verdict' : 'state'
  if (state) return 'state'
  return verdict ? 'verdict' : 'none'
}

/**
 * Whether the card has a clock to move every second: some check is running or queued,
 * and its duration is counted up to `now`. Otherwise the 30 s tick that keeps the
 * "checked … ago" stamp honest is enough.
 */
export function hasLiveCheck(list: readonly PRCheck[]): boolean {
  return list.some((check) => check.state === 'running')
}

/**
 * What the right of a check row says, before translation.
 *
 * A queued check counts its WAITING time (its `startedAt` is when it was queued) and
 * says so; everything else counts its run, finished or not. `time` is absent when there
 * is no honest number to give — the row is then quieter, never wrong.
 */
export interface CheckTiming {
  queued: boolean
  time?: string
}

export function checkTiming(check: PRCheck, now: number): CheckTiming {
  const queued = check.queued === true && check.state === 'running'
  return { queued, time: checkDurationLabel(check.startedAt, check.completedAt, now) }
}

/** The diff tile's figure, `+214 -51`. Both halves always: a `-0` is still an answer. */
export function diffFigure(diff: PRDiffSize): string {
  return `+${diff.additions} -${diff.deletions}`
}

/**
 * The reviews tile: approvals over everyone with a say, pending requests included —
 * `0 / 2` before anyone has spoken.
 */
export function reviewTally(reviewers: readonly PRReviewer[]): { approved: number; total: number } {
  return {
    approved: reviewers.filter((reviewer) => reviewer.verdict === 'approved').length,
    total: reviewers.length,
  }
}

/**
 * Mergeability as the card draws it. `undefined` is GitHub still computing — never a
 * conflict, and never a tick either.
 */
export type ConflictState = 'none' | 'conflict' | 'unknown'

export function conflictState(mergeable: boolean | undefined): ConflictState {
  if (mergeable === true) return 'none'
  if (mergeable === false) return 'conflict'
  return 'unknown'
}

/**
 * The preview link, or nothing to link to.
 *
 * `ready` needs a URL — a ready deployment that published none has nothing to open.
 * `deploying` is said with or without one. `failed` is said, quietly, and never links:
 * the URL of a failed deployment is the previous build or nothing at all.
 */
export type PreviewLink =
  | { state: 'ready'; url: string }
  | { state: 'deploying'; url?: string }
  | { state: 'failed' }

export function previewLink(preview: PRPreview | undefined): PreviewLink | undefined {
  if (!preview) return undefined
  if (preview.state === 'ready') return preview.url ? { state: 'ready', url: preview.url } : undefined
  if (preview.state === 'deploying') return preview.url ? { state: 'deploying', url: preview.url } : { state: 'deploying' }
  return { state: 'failed' }
}

/**
 * An unresolved thread's place, split for a 500 px row: the file and line up front, the
 * folder after it in the quiet mono slot. `full` is the whole path, for the tooltip.
 */
export function threadPlace(path: string, line: number | undefined): { file: string; dir?: string; full: string } {
  const slash = path.lastIndexOf('/')
  const base = slash >= 0 ? path.slice(slash + 1) : path
  const dir = slash > 0 ? path.slice(0, slash) : undefined
  return {
    file: typeof line === 'number' ? `${base}:${line}` : base,
    dir,
    full: typeof line === 'number' ? `${path}:${line}` : path,
  }
}

/**
 * The fields only the watcher ever writes.
 *
 * `/magic:pr` posts `prUrl` and nothing else (`status-server.ts`), so a single one
 * of these being present is the proof that a read actually landed. Their total
 * absence means the card has never been anything but a link — and rows that state
 * a fact ("mergeability unknown") must stay out of that state rather than
 * describe a snapshot nobody ever took.
 */
export const WATCHER_WRITTEN_FIELDS = [
  'prState',
  'prMerged',
  'prClosed',
  'prChecks',
  'prCheckList',
  'prMergeable',
  'prReviewStatus',
  'prReviewCommentCount',
  'prCommentCounts',
  'prReviewers',
  'prCommentAuthors',
  'prReviewUpdatedAt',
  'prWatchError',
  'prLastCheckedAt',
  'prLastSuccessAt',
  'prReviewerList',
  'prTitle',
  'prAuthor',
  'prAuthoredByViewer',
  'prDiff',
  'prPreview',
  'prUnresolvedThreads',
  'prUnresolvedThreadCount',
  'prUnresolvedThreadCountIncomplete',
] as const satisfies readonly Exclude<keyof RepositoryMetadata, 'prUrl'>[]

/** Whether a read has ever landed on this PR. A card built from `prUrl` alone knows nothing. */
export function hasWatcherSnapshot(metadata: RepositoryMetadata | undefined): boolean {
  return metadata !== undefined && WATCHER_WRITTEN_FIELDS.some((field) => metadata[field] !== undefined)
}

/**
 * Whether the card shows the "Last known data" note under the error band.
 *
 * Only when the last read FAILED (`prWatchError`) and there is something on screen to
 * vouch for — a failed read writes `prWatchError` and `prLastCheckedAt` alone, and a
 * card holding only those has no "last known data".
 */
export function showsStaleNote(metadata: RepositoryMetadata | undefined): boolean {
  if (!metadata?.prWatchError) return false
  return WATCHER_WRITTEN_FIELDS.some(
    (field) =>
      field !== 'prWatchError' &&
      field !== 'prLastCheckedAt' &&
      field !== 'prLastSuccessAt' &&
      metadata[field] !== undefined,
  )
}

/**
 * When the data under the stale note was read: the last SUCCESSFUL read. Never
 * `prLastCheckedAt`, which every failed read stamps too and would make old data look
 * freshly read. Absent on a row that never recorded it; the note then goes undated.
 */
export function staleNoteReadAt(metadata: RepositoryMetadata | undefined): number | undefined {
  return typeof metadata?.prLastSuccessAt === 'number' ? metadata.prLastSuccessAt : undefined
}

/**
 * The header's quiet line, per board, as parts the card joins with middle dots.
 *
 *  - `full` (board 7): "#418 · magic-slash · by you" — or "by alice" when someone else
 *    opened it. The repository is its NAME, not `owner/repo`: the owner is the same on
 *    every card of a workspace and the column is 500 px.
 *  - `compact` (board 8): "#418 · 9 files" — the review is in, so what is left to know
 *    is the size of what is being read.
 *
 * A part whose data is unknown is dropped, never guessed: a row from an older version
 * has no author, a PR whose diff GitHub did not compute has no file count. "By you" needs
 * the watcher to have said so (`authoredByViewer === true`); without that, the author's
 * login when there is one, and nothing otherwise.
 *
 * The words come from the caller, already translated, so this stays free of the catalogue.
 */
export interface PRMetaInput {
  prNumber?: string
  /** `owner/repo`, as parsed from the URL. Only the repository's name is drawn. */
  repoSlug?: string
  author?: string
  authoredByViewer?: boolean
  changedFiles?: number
}

export interface PRMetaWords {
  byYou: string
  byAuthor: (author: string) => string
  files: (count: number) => string
}

export function prMetaParts(variant: PRCardVariant, input: PRMetaInput, words: PRMetaWords): string[] {
  const parts: string[] = []
  if (input.prNumber) parts.push(`#${input.prNumber}`)
  if (variant === 'full') {
    const name = input.repoSlug?.split('/').pop()
    if (name) parts.push(name)
    if (input.authoredByViewer === true) parts.push(words.byYou)
    else if (input.author) parts.push(words.byAuthor(input.author))
  } else if (typeof input.changedFiles === 'number') {
    parts.push(words.files(input.changedFiles))
  }
  return parts
}

/**
 * The unresolved count as the card prints it.
 *
 * The watcher reads the newest `THREADS_READ_CAP` threads and counts the unresolved
 * among them, so when GitHub has older ones (`incomplete`, from
 * `prUnresolvedThreadCountIncomplete`) the count is a floor: it reads "N+" then, "0+"
 * included. A row from an older version carries no flag, and a count that REACHES the
 * cap is the only sign there: it reads "50+". What the listed rows leave out stays a plain number — "+30+ more" reads as
 * a typo, and the "50+" beside it already says the total is open-ended. `one` picks the
 * singular key; a capped count is never one.
 */
export interface UnresolvedFigures {
  /** "3", or "N+" when the count is a floor. */
  total: string
  one: boolean
  /** How many the listed rows leave out; absent when none. */
  hidden?: number
}

export function unresolvedFigures(
  count: number,
  listed: number,
  incomplete = false,
  cap: number = THREADS_READ_CAP,
): UnresolvedFigures {
  const capped = incomplete || count >= cap
  const hidden = Math.max(0, count - listed)
  return {
    total: capped ? `${count}+` : String(count),
    one: count === 1 && !capped,
    ...(hidden > 0 ? { hidden } : {}),
  }
}
