import { Icon } from './Icon'
import { PR_MARK, type PRTone } from './prTones'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * One fact about a pull request, on one line: a mark in its tone, then the sentence in
 * the card's secondary grey — `CI green, 5 checks`, `No conflicts`, `Preview deploying`.
 *
 * BOARD 8'S ROW IS MADE OF THESE. Several sit side by side on a wrapping line, so each
 * one keeps its mark from shrinking and lets its words truncate instead.
 *
 * THE MARK CARRIES THE VERDICT, THE WORDS DO NOT. Green, red or blue on the glyph, and
 * the sentence always in the same grey: four coloured sentences on one line would read
 * as four alarms. The words are the caller's, already translated.
 */
export interface PRFactProps {
  /** The mark before the sentence. */
  icon: IconComponent
  /** The mark's colour, from the pull request tones. */
  tone: PRTone
  /** The mark turns — a run still going, a deployment under way. */
  spin?: boolean
  /** The sentence, already translated. Truncates. */
  label: string
  /** Margins and placement. Not the gap, the sizes or the colours. */
  className?: string
}

export function PRFact({ icon, tone, spin = false, label, className = '' }: PRFactProps) {
  return (
    <span className={`flex items-center gap-1.5 min-w-0 ${className}`.trim()}>
      <Icon
        glyph={icon}
        size="sm"
        tone="inherit"
        className={`flex-shrink-0 ${PR_MARK[tone]} ${spin ? 'animate-spin' : ''}`.trim()}
      />
      <Text tone="secondary" className="truncate" title={label}>
        {label}
      </Text>
    </span>
  )
}
