/**
 * How long a CI check ran — or has been waiting — as the clock a CI page prints.
 *
 * A MODULE THAT IMPORTS NOTHING, for `prTones.ts`'s and `avatarSizes.ts`'s reason: the
 * root Vitest suite runs on the ROOT `node_modules`, where React does not exist, so
 * anything reaching a `.tsx` is unreachable from it. The arithmetic is the part worth
 * asserting, so it lives where a test can reach it.
 *
 * `m:ss` AND NOT "1 min 12 s". It sits in an 11px mono column at the right of each
 * `CheckList` row, and a clock reads at a glance where a sentence has to be read — it
 * also needs no catalogue, which is why the design system can own it. Past an hour it
 * grows a field, `h:mm:ss`, rather than letting the minutes run to three digits.
 */

/**
 * `startMs` to `endMs`, as `m:ss` — or `h:mm:ss` from an hour up.
 *
 * Whole seconds, rounded DOWN: a check that has run 59.9 s has not run a minute, and a
 * live counter that rounded up would show the next second before it happened.
 *
 * A negative span draws `0:00` rather than `-0:03`. Clocks disagree by a second or two
 * between GitHub and this machine, and a check that "started in the future" has simply
 * just started. A caller that wants to tell that apart from a real zero uses
 * `checkDurationLabel`, which answers nothing for a span that runs backwards.
 */
export function formatCheckDuration(startMs: number, endMs: number): string {
  const span = endMs - startMs
  const total = Number.isFinite(span) && span > 0 ? Math.floor(span / 1000) : 0
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const ss = String(seconds).padStart(2, '0')
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`
  return `${minutes}:${ss}`
}

/**
 * The label for one check, from the ISO stamps a watcher stores — or nothing.
 *
 * `completedAt` absent means the check is still going (or still queued), so the span
 * runs to `now`, which the caller ticks. NOTHING rather than a guess when the start is
 * missing or unreadable, or when the end comes before the start: a row with no duration
 * is quieter than it could be, a row with a wrong one is a lie the reader acts on.
 */
export function checkDurationLabel(
  startedAt: string | undefined,
  completedAt: string | undefined,
  now: number,
): string | undefined {
  if (!startedAt) return undefined
  const start = Date.parse(startedAt)
  const end = completedAt ? Date.parse(completedAt) : now
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return undefined
  return formatCheckDuration(start, end)
}
