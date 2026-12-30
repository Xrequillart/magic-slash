import * as fs from 'fs'
import * as path from 'path'

/**
 * The lists a skill leaves in a worktree's `.magic/` for the app to read: what to test
 * (`to-verify-file.ts`), what to read again (`to-review-file.ts`).
 *
 * Same discipline as `spec-file.ts`: the ping that asks for them arrives on a loopback server
 * whose port sits in a world-readable file, so what is read must be the file this app expects
 * and nothing a symlink points it at, it is size-capped before a byte is read, and nothing
 * here throws: a hook ping has nowhere to put an exception.
 */

/** A list is a handful of short lines; past this the file is not one. */
export const MAX_MAGIC_LIST_BYTES = 64 * 1024

/**
 * The array in `<repoPath>/<file>`, unchecked, or null when there is none: missing, unreadable,
 * oversize, not JSON, not an array, or a path that resolves anywhere but that file (a symlinked
 * `.magic` or file pointing elsewhere is refused). Never throws.
 */
export function readMagicList(repoPath: string, file: string): unknown[] | null {
  try {
    const realRepo = fs.realpathSync(repoPath)
    const real = fs.realpathSync(path.join(repoPath, file))
    // Every link resolved, the file must still be THIS worktree's list.
    if (real !== path.join(realRepo, file)) return null
    const stat = fs.statSync(real)
    if (!stat.isFile() || stat.size > MAX_MAGIC_LIST_BYTES) return null
    const parsed: unknown = JSON.parse(fs.readFileSync(real, 'utf-8'))
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** A string field, trimmed at its ends and cut to `max`; '' for anything else. */
export function listText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/**
 * One key per row: its worktree, its text, and which occurrence of that pair it is. The
 * occurrence keeps two identical sentences of the same worktree apart, so an answer lands on
 * the row the user clicked and never spreads to its twin.
 */
export function rowKeys(items: readonly { source?: string; text: string }[]): string[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const base = `${item.source ?? ''}\u0000${item.text}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return `${base}\u0000${n}`
  })
}
