import type { TerminalUsage } from '../../../types'

/**
 * THE CLAUDE PLAN QUOTA AS THE APP KNOWS IT — the last statusLine an agent reported that
 * carried the 5h or the 7d limit.
 *
 * ── WHY ANY AGENT WILL DO ────────────────────────────────────────────────────────
 *
 * The plan limits are the ACCOUNT's, not the session's: every agent running on this
 * machine reports the same two numbers, a few seconds apart. So the freshest report wins,
 * whichever agent it came from. A report that carries neither percentage is skipped:
 * an API or Console session has no plan limits, and a fresh session reports none until
 * its first answer, so "most recent" alone would blank the gauges each time one started.
 *
 * ── WHY A FILE ───────────────────────────────────────────────────────────────────
 *
 * Three surfaces read it: the sidebar usage card, the Claude Code settings tab and the
 * status panel (#381). It was written out twice inline, and a third copy is how two of
 * them come to disagree on a screen that shows both. Pure, so the root suite holds it.
 *
 * ── IT RETURNS THE STORED OBJECT ITSELF ──────────────────────────────────────────
 *
 * Never a copy: a zustand selector built on this (`useStore((s) => latestUsage(s.terminals))`)
 * compares its answer by reference, and a fresh object on every store change would
 * re-render its component on each keystroke any agent makes.
 */
export function latestUsage(
  terminals: readonly { metadata?: { usage?: TerminalUsage } }[],
): TerminalUsage | undefined {
  let latest: TerminalUsage | undefined
  for (const terminal of terminals) {
    const usage = terminal.metadata?.usage
    if (!usage) continue
    if (typeof usage.fiveHourPercent !== 'number' && typeof usage.sevenDayPercent !== 'number') continue
    if (!latest || (usage.updatedAt ?? 0) > (latest.updatedAt ?? 0)) latest = usage
  }
  return latest
}
