import { DiffStat } from '@ds/desktop'
import { useT } from '../../i18n'
import type { MarkerCounts } from '../../utils/diffMarkers'

interface Props {
  counts: MarkerCounts
}

/**
 * `+N −M`, or nothing at all.
 *
 * Zero for both draws NOTHING rather than "+0 −0". That is not only about the spec
 * preview and the not-yet-measured card: an UNTRACKED file genuinely arrives as 0/0,
 * because git has nothing to diff it against — and a brand new file labelled "+0 −0"
 * states something false about it.
 *
 * U+2212 for the minus, not a hyphen: it is drawn at the `+`'s width and height, and
 * these two sit side by side.
 */
export default function ChangeCountChip({ counts }: Props) {
  const t = useT()

  if (counts.added + counts.removed <= 0) return null

  const label = `${t('filePreview.linesAdded', { count: counts.added })}, ${t('filePreview.linesRemoved', { count: counts.removed })}`

  return (
    <span title={label} aria-label={label} className="shrink-0 select-none">
      <DiffStat additions={counts.added} deletions={counts.removed} mono />
    </span>
  )
}
