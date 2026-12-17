import type { ReviewCommentExcerptLine, ReviewCommentsTab, StageId } from '@ds/desktop'
// From its own file, not the barrel: this model is plain data and its tests run without React.
import { reviewBodyToMarkdown } from '@ds/desktop/reviewBodyMarkdown'
import { commentedRange, isCommentedLine, parseDiffHunk, type HunkLine } from '../../utils/diffHunk'
import { REVIEW_THREAD_ID, type PRReviewThread } from '../../../types'

/**
 * THE DECISIONS BEHIND THE REVIEW STEP'S COMMENTS SECTION (#396), as plain functions: which
 * tab a thread belongs to, whether the section is drawn at all, which lines of the hunk the
 * card shows, what its location says, when it carries a "Blocking" badge, and the one
 * command a click may type into the agent.
 *
 * NO REACT, NO STORE, NO CATALOGUE: `useReviewComments` does the wording and the state, and
 * this file is what a test can import (the suite runs on plain Node).
 */

/** The three lists, in the order the tabs are drawn. */
export const REVIEW_TABS: readonly ReviewCommentsTab[] = ['toHandle', 'resolved', 'general']

/**
 * Which tab a thread is listed under, or null when it belongs to none.
 *
 * An inline thread is "to handle" until GitHub has it resolved, outdated included: a thread
 * whose diff moved under it is still open on GitHub, and only Resolve settles it. A
 * conversation comment or a review summary is "general", but only with something to read:
 * a review submitted with no body is a verdict, and the pull request card already says it.
 * Nor is a body that is only a bot's markup (a `<!-- … -->` approval tag): read as the card
 * reads it, it is empty.
 */
export function threadTab(thread: PRReviewThread): ReviewCommentsTab | null {
  if (thread.kind === 'inline') return thread.state === 'resolved' ? 'resolved' : 'toHandle'
  return reviewBodyToMarkdown(thread.root.body).trim() !== '' ? 'general' : null
}

type SplitThreads = Record<ReviewCommentsTab, PRReviewThread[]>

/** The threads, sorted into the three tabs, each list keeping the order it arrived in. */
export function splitThreads(threads: readonly PRReviewThread[]): SplitThreads {
  const split: SplitThreads = { toHandle: [], resolved: [], general: [] }
  for (const thread of threads) {
    const tab = threadTab(thread)
    if (tab) split[tab].push(thread)
  }
  // THE GENERAL TAB READS NEWEST FIRST, as a feed: what was said last is what is read first.
  // The inline tabs keep GitHub's order, the order of the code. A date that does not parse
  // sorts last; `sort` is stable, so equal dates keep their order.
  const at = (thread: PRReviewThread) => Date.parse(thread.root.createdAt) || 0
  split.general.sort((a, b) => at(b) - at(a))
  return split
}

/**
 * Whether the section is drawn: on every step that shows the pull request (PR and Review), so
 * a PR's comments are always listed here and never in the card's fold, and only once there is
 * at least one thread in one of the tabs. A PR waiting for its first review has nothing to list, and the
 * pull request card keeps its usual look then. `null` (not read yet, or the read failed) is
 * not a reason to draw it either: an empty frame would read as "no comments".
 */
export function shouldShowSection(stage: StageId, threads: readonly PRReviewThread[] | null): boolean {
  return (stage === 'pr' || stage === 'review') && !!threads && threads.some((thread) => threadTab(thread) !== null)
}

/** The card's excerpt is a glance, not the diff: a handful of lines. */
const EXCERPT_MAX_LINES = 5

const EXCERPT_KIND: Record<HunkLine['kind'], ReviewCommentExcerptLine['kind']> = {
  add: 'add',
  remove: 'del',
  context: 'context',
}

/**
 * The lines the card draws: at most `max`, ENDING on the last commented line, the commented
 * ones marked.
 *
 * GitHub cuts a `diffHunk` at the line the comment was left on, so the code the comment is
 * about is the hunk's tail; the window ends on the last commented row found (the hunk's last
 * row when the range cannot be placed) and keeps the run-up above it. Numbered in the file
 * AFTER the change, the one the reader is fixing: a removed line has no number there and
 * draws an empty gutter.
 *
 * Undefined when there is nothing to draw: no hunk (a conversation comment, a thread
 * GitHub anchored to a file), or one that does not parse.
 */
export function excerptLines(
  thread: Pick<PRReviewThread, 'diffHunk' | 'originalLine' | 'originalStartLine' | 'diffSide'>,
  max: number = EXCERPT_MAX_LINES,
): ReviewCommentExcerptLine[] | undefined {
  const lines = parseDiffHunk(thread.diffHunk ?? '')
  if (lines.length === 0 || max <= 0) return undefined
  const range = commentedRange(thread)
  let end = lines.length - 1
  for (let i = lines.length - 1; i >= 0; i--) {
    if (isCommentedLine(lines[i], range)) {
      end = i
      break
    }
  }
  const start = Math.max(0, end - max + 1)
  return lines.slice(start, end + 1).map((line) => {
    const row: ReviewCommentExcerptLine = { text: line.text, kind: EXCERPT_KIND[line.kind] }
    if (line.newLine !== null) row.number = line.newLine
    if (isCommentedLine(line, range)) row.commented = true
    return row
  })
}

/**
 * "TestChecklist.tsx:42": the basename and the line, as the sidebar can hold it, with the
 * full path for the tooltip. Undefined on a thread with no path.
 */
export function threadLocation(thread: Pick<PRReviewThread, 'path' | 'line'>): { label: string; title: string } | undefined {
  if (!thread.path) return undefined
  const base = thread.path.split('/').pop() || thread.path
  const label = typeof thread.line === 'number' ? `${base}:${thread.line}` : base
  return { label, title: thread.path }
}

/**
 * Whether the card says "Blocking": only when the data says so, which is the thread's own
 * comment having been submitted with a review asking for changes. Nothing is guessed from
 * the wording of the comment.
 */
export function isBlocking(thread: PRReviewThread): boolean {
  return (thread.root.reviewState ?? '').toUpperCase() === 'CHANGES_REQUESTED'
}

/**
 * What "Fix with the agent" types into the agent's terminal: `/magic:resolve PRRT_…`, the
 * skill and the one thread it is to handle. Null for anything that is not a review thread
 * id, so a malformed id never reaches a terminal. Built from the id ALONE: a comment's body
 * is written by anyone who can comment on the PR, and none of it is ever typed for them.
 */
export function buildFixCommand(threadId: string): string | null {
  return REVIEW_THREAD_ID.test(threadId) ? `/magic:resolve ${threadId}` : null
}
