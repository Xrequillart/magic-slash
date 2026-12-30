import * as path from 'path'
import type { ToReviewItem } from '../../types'
import { listText, readMagicList, rowKeys } from './magic-list-file'

/**
 * The "to read again" list /magic:start leaves beside the test list: the choices the agent made
 * on its own and the points it knows to be fragile. Written to `<worktree>/.magic/to-review.json`,
 * read on the same ping (`GET /start/to-verify`) and again at the end of each turn.
 */

/** Where the skill writes the list, relative to a worktree. */
export const TO_REVIEW_FILE = '.magic/to-review.json'
/** The most items kept, across every worktree of the agent. */
export const MAX_TO_REVIEW_ITEMS = 12
export const MAX_TO_REVIEW_TEXT = 200
export const MAX_TO_REVIEW_WHY = 500
export const MAX_TO_REVIEW_FILE = 400
/** An extract, a few lines: the file itself is one click away. */
export const MAX_TO_REVIEW_CODE = 600

export type ToReviewEntry = Omit<ToReviewItem, 'source' | 'seen'>

/** A path inside the worktree, or '' : absolute and climbing ones point somewhere else. */
function insidePath(value: unknown): string {
  if (typeof value !== 'string' || value.length > MAX_TO_REVIEW_FILE) return ''
  const file = path.posix.normalize(value.trim())
  return file === '.' || file.startsWith('/') || file === '..' || file.startsWith('../') ? '' : file
}

/**
 * The entries of one worktree's list, or null when there is no usable file. An entry without a
 * text is dropped; a kind that is not `fragile` is a choice; the rest is kept only when it says
 * something. An empty array is a real answer: nothing worth a second look.
 */
export function readToReviewFile(repoPath: string): ToReviewEntry[] | null {
  const list = readMagicList(repoPath, TO_REVIEW_FILE)
  if (!list) return null
  const entries: ToReviewEntry[] = []
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const fields = raw as Record<string, unknown>
    const text = listText(fields.text, MAX_TO_REVIEW_TEXT)
    if (!text) continue
    const entry: ToReviewEntry = { text, kind: fields.kind === 'fragile' ? 'fragile' : 'choice' }
    const why = listText(fields.why, MAX_TO_REVIEW_WHY)
    if (why) entry.why = why
    const code = listText(fields.code, MAX_TO_REVIEW_CODE)
    if (code) entry.code = code
    const file = insidePath(fields.file)
    if (file) {
      entry.file = file
      if (Number.isInteger(fields.line) && (fields.line as number) > 0) entry.line = fields.line as number
    }
    entries.push(entry)
  }
  return entries
}

/**
 * The agent's new list, or null when that changes nothing: no worktree with a usable file, or
 * the list already held. THE FRAGILE POINTS COME FIRST, each kind in the order the agent gave,
 * and a row still there keeps its `seen`.
 */
export function refreshedToReview(
  repositories: string[] | undefined,
  previous: ToReviewItem[] | undefined,
): ToReviewItem[] | null {
  const lists = (repositories ?? [])
    .map((source) => readToReviewFile(source)?.map((entry) => ({ ...entry, source })) ?? null)
    .filter((list): list is (ToReviewEntry & { source: string })[] => list !== null)
  if (lists.length === 0) return null
  const all = lists.flat()
  const incoming = [...all.filter((item) => item.kind === 'fragile'), ...all.filter((item) => item.kind !== 'fragile')]
    .slice(0, MAX_TO_REVIEW_ITEMS)
  const before = previous ?? []
  const beforeKeys = rowKeys(before)
  const seen = new Set(beforeKeys.filter((_, i) => before[i].seen))
  const next = rowKeys(incoming).map((key, i): ToReviewItem => ({ ...incoming[i], seen: seen.has(key) }))
  return JSON.stringify(next) === JSON.stringify(before) ? null : next
}
