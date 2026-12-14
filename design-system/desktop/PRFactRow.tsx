import { DiffStat } from './DiffStat'
import { PRFact, type PRFactProps } from './PRFact'
import { PRPreview, type PRPreviewProps } from './PRPreview'

/**
 * Board 8's line of facts about a pull request: the CI verdict, the conflict verdict, the
 * diff with its five squares, and the preview pushed to the right edge.
 *
 * ONE WRAPPING LINE, in the board's order. Every part is optional and simply absent when
 * the caller has nothing to say about it; a line with nothing at all draws nothing, so
 * the card never rules a hairline over an empty band.
 *
 * DATA IN, NOT NODES: the facts are `PRFact`s, the diff a `DiffStat` and the preview a
 * `PRPreview`, all drawn from here, so the row cannot be handed a piece that is not one
 * of its own.
 */
export interface PRFactRowProps {
  /** The sentences, in order — CI first, then mergeability. Already translated. */
  facts?: readonly PRFactProps[]
  /** The diff, drawn mono with a five-square gauge as the board does. */
  diff?: { additions: number; deletions: number }
  /** The preview, at the right edge of the line. */
  preview?: PRPreviewProps
  /** Margins and placement. Not the gaps or the order. */
  className?: string
}

export function PRFactRow({ facts = [], diff, preview, className = '' }: PRFactRowProps) {
  const hasDiff = diff !== undefined && (diff.additions > 0 || diff.deletions > 0)
  if (facts.length === 0 && !hasDiff && !preview) return null

  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${className}`.trim()}>
      {facts.map((fact) => (
        <PRFact key={fact.label} {...fact} />
      ))}
      {diff && <DiffStat additions={diff.additions} deletions={diff.deletions} gauge steps={5} mono />}
      {/* `margin-left: auto`, as the board places it: the one control on the line sits
          where a row's action always sits, whatever the facts before it measure. */}
      {preview && (
        <span className="ml-auto flex">
          <PRPreview {...preview} />
        </span>
      )}
    </div>
  )
}
