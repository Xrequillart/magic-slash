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

export type ToVerifyEntry = Pick<ToVerifyItem, 'text' | 'kind'>

/**
 * The entries of `<repoPath>/.magic/to-verify.json`, or null when there is no usable list
 * there: missing, unreadable, oversize, not JSON, not an array, or a path that resolves
 * anywhere but that file (a symlinked `.magic` or file pointing elsewhere is refused).
 *
 * An entry without a non-empty `text` string is dropped; `kind` is optional (default '').
 * Both are trimmed and truncated. An empty array is a real answer: the agent verified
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
      const { text, kind } = raw as { text?: unknown; kind?: unknown }
      if (typeof text !== 'string') continue
      const trimmed = text.trim()
      if (!trimmed) continue
      entries.push({
        text: trimmed.slice(0, MAX_TO_VERIFY_TEXT),
        kind: typeof kind === 'string' ? kind.trim().slice(0, MAX_TO_VERIFY_KIND) : '',
      })
      if (entries.length >= MAX_TO_VERIFY_ITEMS) break
    }
    return entries
  } catch {
    return null
  }
}

/**
 * The incoming list, with the user's ticks carried over: an item whose text equals one
 * already shown keeps its `checked`, anything new starts unticked. Items no longer sent
 * are dropped — the list is replaced whole, like every array in the metadata.
 */
export function mergeToVerify(previous: ToVerifyItem[] | undefined, incoming: ToVerifyEntry[]): ToVerifyItem[] {
  const ticked = new Set((previous ?? []).filter((item) => item.checked).map((item) => item.text))
  return incoming.map((entry) => ({ ...entry, checked: ticked.has(entry.text) }))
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
  const lists = (repositories ?? []).map(readToVerifyFile).filter((l): l is ToVerifyEntry[] => l !== null)
  if (lists.length === 0) return null
  return mergeToVerify(previous, lists.flat().slice(0, MAX_TO_VERIFY_ITEMS))
}
