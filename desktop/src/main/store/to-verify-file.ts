import type { ToVerifyItem } from '../../types'
import { listText, readMagicList, rowKeys } from './magic-list-file'

/**
 * The "to verify" list /magic:start leaves at the end of its run: what the agent could not
 * check on its own (a visual rendering, a cloud sync, a real account…).
 *
 * The skill writes `<worktree>/.magic/to-verify.json` and pings `GET /start/to-verify`; the
 * app reads the file here, through `readMagicList`.
 */

/** Where the skill writes the list, relative to a worktree. */
export const TO_VERIFY_FILE = '.magic/to-verify.json'
/** The most items kept, across every worktree of the agent. */
export const MAX_TO_VERIFY_ITEMS = 20
export const MAX_TO_VERIFY_TEXT = 300
export const MAX_TO_VERIFY_KIND = 60
export const MAX_TO_VERIFY_HOW = 500
/** A command or a query, a few lines at most; past this it is not one to paste. */
export const MAX_TO_VERIFY_COMMAND = 2000

export type ToVerifyEntry = Pick<ToVerifyItem, 'text' | 'kind' | 'how' | 'command'>

/**
 * The entries of `<repoPath>/.magic/to-verify.json`, or null when there is no usable list
 * there: missing, unreadable, oversize, not JSON, not an array, or a path that resolves
 * anywhere but that file (a symlinked `.magic` or file pointing elsewhere is refused).
 *
 * An entry without a non-empty `text` string is dropped; `kind` is optional (default '').
 * Both are trimmed and truncated, as is `how`, kept only when it says something. `command` is optional too: kept only when it is a
 * non-empty string, trimmed at its ends (its own lines and indentation are the command's)
 * and truncated. An empty array is a real answer: the agent verified
 * everything. Never throws.
 */
export function readToVerifyFile(repoPath: string): ToVerifyEntry[] | null {
  const list = readMagicList(repoPath, TO_VERIFY_FILE)
  if (!list) return null
  const entries: ToVerifyEntry[] = []
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const fields = raw as Record<string, unknown>
    const text = listText(fields.text, MAX_TO_VERIFY_TEXT)
    if (!text) continue
    const entry: ToVerifyEntry = { text, kind: listText(fields.kind, MAX_TO_VERIFY_KIND) }
    const how = listText(fields.how, MAX_TO_VERIFY_HOW)
    if (how) entry.how = how
    const command = listText(fields.command, MAX_TO_VERIFY_COMMAND)
    if (command) entry.command = command
    entries.push(entry)
    if (entries.length >= MAX_TO_VERIFY_ITEMS) break
  }
  return entries
}

type SourcedEntry = ToVerifyEntry & Pick<ToVerifyItem, 'source'>

/**
 * The incoming list, with the user's answers carried over: a row whose worktree and text match
 * one already shown keeps its `checked` and its `problem`, anything new starts unticked. Items no longer sent
 * are dropped — the list is replaced whole, like every array in the metadata.
 */
export function mergeToVerify(previous: ToVerifyItem[] | undefined, incoming: SourcedEntry[]): ToVerifyItem[] {
  const before = previous ?? []
  const previousKeys = rowKeys(before)
  const answered = new Map(previousKeys.map((key, i) => [key, before[i]]))
  return rowKeys(incoming).map((key, i) => {
    const { checked = false, problem } = answered.get(key) ?? {}
    return { ...incoming[i], checked, ...(problem ? { problem } : {}) }
  })
}

/**
 * The agent's new `toVerify`, read from every worktree it holds (a fullstack agent has
 * several), or null when there is nothing to apply: no worktree, or no worktree with a
 * usable file. Lists are concatenated in worktree order and capped to
 * `MAX_TO_VERIFY_ITEMS` in total.
 */
export function collectToVerify(
  repositories: string[] | undefined,
  previous: ToVerifyItem[] | undefined,
): ToVerifyItem[] | null {
  const lists = (repositories ?? [])
    .map((source): SourcedEntry[] | null => readToVerifyFile(source)?.map((entry) => ({ ...entry, source })) ?? null)
    .filter((l): l is SourcedEntry[] => l !== null)
  if (lists.length === 0) return null
  return mergeToVerify(previous, lists.flat().slice(0, MAX_TO_VERIFY_ITEMS))
}

/**
 * THE LIST AS IT STANDS ON DISK, or `null` when that changes nothing. Read at the end of each
 * of the agent's turns: an agent asked to edit `.magic/to-verify.json` outside /magic:start
 * does not ping the app, and the card must follow all the same. The ticks carry over as in
 * `collectToVerify`; a list equal to the one held is no write, so an idle turn costs a read.
 *
 * THE END OF A TURN IS ALSO WHEN A REPORTED PROBLEM COMES BACK to the user: the agent was
 * asked to fix it and has answered, so it is theirs to test again, file or no file.
 */
export function refreshedToVerify(
  repositories: string[] | undefined,
  previous: ToVerifyItem[] | undefined,
): ToVerifyItem[] | null {
  const next = (collectToVerify(repositories, previous) ?? previous)?.map((item): ToVerifyItem =>
    item.problem?.state === 'fixing' ? { ...item, problem: { ...item.problem, state: 'retest' } } : item)
  if (!next) return null
  return JSON.stringify(next) === JSON.stringify(previous ?? []) ? null : next
}
