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
  RepositoryMetadata,
} from '../../../types'
import { THREADS_READ_CAP } from '../../../types'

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
 * What the header pill says.
 *
 * Draft, merged and closed: those change what can be done with the PR. An open one needs no
 * pill, and each reviewer's line already says their verdict. The aggregated verdict is the
 * fallback of rows written before the reviewer list existed, which would otherwise say it
 * nowhere.
 */
export type HeaderPill = 'state' | 'verdict' | 'none'

export function headerPill(
  state: PRState | undefined,
  reviewStatus: RepositoryMetadata['prReviewStatus'],
  hasReviewers: boolean,
): HeaderPill {
  if (state && state !== 'open') return 'state'
  const verdict = reviewStatus !== undefined && reviewStatus !== 'pending'
  return verdict && !hasReviewers ? 'verdict' : 'none'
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
 * The header's quiet line, as parts the card joins with middle dots: "#418 · 9 files", with
 * "by alice" between the two when someone else opened it.
 *
 * A part whose data is unknown is dropped, never guessed: the author is only named when the
 * watcher has said it is not the viewer. The words come from the caller, already translated.
 */
export interface PRMetaInput {
  prNumber?: string
  author?: string
  authoredByViewer?: boolean
  changedFiles?: number
}

export interface PRMetaWords {
  byAuthor: (author: string) => string
  files: (count: number) => string
}

export function prMetaParts(input: PRMetaInput, words: PRMetaWords): string[] {
  const parts: string[] = []
  if (input.prNumber) parts.push(`#${input.prNumber}`)
  if (input.author && input.authoredByViewer === false) parts.push(words.byAuthor(input.author))
  if (typeof input.changedFiles === 'number') parts.push(words.files(input.changedFiles))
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
