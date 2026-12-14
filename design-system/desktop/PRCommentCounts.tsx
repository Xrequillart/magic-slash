import { Text } from './Text'

/**
 * The comments line's two counts, side by side: how many were written, quiet, and how
 * many threads are still open, in blue — the one that asks for work.
 *
 * Both ALREADY COUNTED AND ALREADY PLURALISED by the caller ("12 comments", "3
 * unresolved", "50+ unresolved"): the catalogue interpolates but does not pluralise, and
 * whether a count is capped is the app's to know. Either may be absent; with neither, the
 * line draws nothing.
 */
export interface PRCommentCountsProps {
  /** "12 comments". */
  total?: string
  /** "3 unresolved". */
  unresolved?: string
  /** Margins and placement. Not the gap or the tones. */
  className?: string
}

export function PRCommentCounts({ total, unresolved, className = '' }: PRCommentCountsProps) {
  if (!total && !unresolved) return null
  return (
    <span className={`flex items-center gap-1.5 ${className}`.trim()}>
      {total && (
        <Text size="2xs" tone="inherit" className="text-text-secondary/60 tabular-nums">
          {total}
        </Text>
      )}
      {unresolved && (
        <Text size="2xs" tone="inherit" className="text-blue tabular-nums">
          {unresolved}
        </Text>
      )}
    </span>
  )
}
