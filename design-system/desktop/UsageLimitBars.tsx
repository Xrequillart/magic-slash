import { ProgressBar, PROGRESS_TEXT, progressTone, type ProgressThresholds } from './ProgressBar'
import { Text } from './Text'

/**
 * A Claude Code account's rate limits, one under the other: each with its name, when it
 * resets, its percentage and a full-width bar. Shared by `UsageClaudeCodeCard` and by the
 * account's `Menu`, so the two cannot print the same limit two ways.
 */
export interface UsageLimit {
  id: string
  /** The full name, for the open card — "Session (5h)". Translated. */
  label: string
  /**
   * The short name for the collapsed line, where every limit shares one row —
   * "session". Translated, and separate from `label` rather than truncated out of it:
   * a name cut to fit is a name that stops naming.
   */
  shortLabel: string
  /** 0 to 100. `ProgressBar` clamps it. */
  percent: number
  /** When it resets, ALREADY FORMATTED — "2h14", "3d", "soon". Open card only. */
  reset?: string
}

export interface UsageLimitBarsProps {
  limits: UsageLimit[]
  /** Where the bars turn orange and then red. The caller's: see `ProgressBar`. */
  thresholds?: ProgressThresholds
  /** See `UsageClaudeCodeCard.transition`. */
  transition?: boolean
}

export function UsageLimitBars({ limits, thresholds, transition }: UsageLimitBarsProps) {
  return (
    <div className="space-y-2">
      {limits.map((limit) => (
        <FullBar key={limit.id} limit={limit} thresholds={thresholds} transition={transition} />
      ))}
    </div>
  )
}

/**
 * One limit: a name, when it resets, a percentage, and the bar.
 *
 * `text-xs` and not the 10px this was: this is the one thing there a person
 * READS a number off rather than glances at. The reset stamp keeps a step
 * below the two figures it qualifies, at 11px — it is context for the percentage, not
 * a third reading.
 */
function FullBar({ limit, thresholds, transition }: Omit<UsageLimitBarsProps, 'limits'> & { limit: UsageLimit }) {
  const pct = clampPercent(limit.percent)
  const tone = progressTone(pct, thresholds)
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        {/* `opacity` and not `text-text-secondary/60`: `Text` owns the colour, and a
            second colour class on one element is settled by the order Tailwind emitted
            the two rather than by the order they are written. */}
        <Text tone="secondary" className="opacity-60">
          {limit.label}
        </Text>
        <span className="flex items-center gap-1.5">
          {limit.reset && <span className="text-[11px] text-text-secondary/35">{limit.reset}</span>}
          <span className={`font-semibold ${PROGRESS_TEXT[tone]}`}>{Math.round(pct)}%</span>
        </span>
      </div>
      <ProgressBar value={pct} thresholds={thresholds} label={limit.label} transition={transition} />
    </div>
  )
}

/**
 * `ProgressBar` clamps the bar itself, but the PERCENTAGE and the tone are read here
 * — and a caller doing its own arithmetic must not be able to print "104%" beside a
 * bar that stopped at full.
 */
export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}
