import * as fs from 'fs'
import * as path from 'path'
import type { ToVerifyItem } from '../../types'

/**
 * The "to verify" list /magic:start leaves at the end of its run: what the agent could not
 * check on its own (a visual rendering, a cloud sync, a real account…).
 *
 * The skill writes `<worktree>/.magic/to-verify.json` and pings `GET /start/to-verify`; the
 * app reads the file here. Same discipline as `spec-file.ts`: the ping arrives on a
 * loopback server whose port sits in a world-readable file, so what is read must be the
 * file this app expects and nothing a symlink points it at, it is size-capped before a
 * byte is read, and nothing here throws — a hook ping has nowhere to put an exception.
 */

/** Where the skill writes the list, relative to a worktree. */
export const TO_VERIFY_FILE = '.magic/to-verify.json'
/** A list is a handful of short lines; past this the file is not one. */
export const MAX_TO_VERIFY_BYTES = 64 * 1024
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
  try {
    const realRepo = fs.realpathSync(repoPath)
    const real = fs.realpathSync(path.join(repoPath, TO_VERIFY_FILE))
    // Every link resolved, the file must still be THIS worktree's list.
    if (real !== path.join(realRepo, TO_VERIFY_FILE)) return null
    const stat = fs.statSync(real)
    if (!stat.isFile() || stat.size > MAX_TO_VERIFY_BYTES) return null
    const parsed: unknown = JSON.parse(fs.readFileSync(real, 'utf-8'))
    if (!Array.isArray(parsed)) return null
    const entries: ToVerifyEntry[] = []
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue
      const { text, kind, how, command } = raw as { text?: unknown; kind?: unknown; how?: unknown; command?: unknown }
      if (typeof text !== 'string') continue
      const trimmed = text.trim()
      if (!trimmed) continue
      const entry: ToVerifyEntry = {
        text: trimmed.slice(0, MAX_TO_VERIFY_TEXT),
        kind: typeof kind === 'string' ? kind.trim().slice(0, MAX_TO_VERIFY_KIND) : '',
      }
      const steps = typeof how === 'string' ? how.trim() : ''
      if (steps) entry.how = steps.slice(0, MAX_TO_VERIFY_HOW)
      const code = typeof command === 'string' ? command.trim() : ''
      if (code) entry.command = code.slice(0, MAX_TO_VERIFY_COMMAND)
      entries.push(entry)
      if (entries.length >= MAX_TO_VERIFY_ITEMS) break
    }
    return entries
  } catch {
    return null
  }
}

type SourcedEntry = ToVerifyEntry & Pick<ToVerifyItem, 'source'>

/**
 * One key per row: its worktree, its text, and which occurrence of that pair it is. The
 * occurrence keeps two identical sentences of the same worktree apart, so a tick lands on
 * the row the user clicked and never spreads to its twin.
 */
function rowKeys(items: SourcedEntry[]): string[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const base = `${item.source ?? ''}\u0000${item.text}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return `${base}\u0000${n}`
  })
}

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
