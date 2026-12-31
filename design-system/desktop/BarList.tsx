import { Card } from './Card'
import { EmptyLine } from './EmptyLine'
import { ProgressBar, type ProgressTone } from './ProgressBar'
import { Text } from './Text'

/**
 * HOW A WHOLE IS SHARED OUT: one line per part, its name, its bar and its count. The bar
 * is the part of the TOTAL, not of the longest line, so half a bar is half of everything.
 */
export interface BarListRow {
  id: string
  label: string
  count: number
  /** `accent` unless this part is worth telling from the others. */
  tone?: ProgressTone
  /** The label is an identifier: a version, an architecture. */
  mono?: boolean
}

export interface BarListProps {
  rows: BarListRow[]
  /** Said when there is nothing to share out. */
  empty: string
  className?: string
}

export function BarList({ rows, empty, className = '' }: BarListProps) {
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  return (
    <Card className={`flex flex-col gap-3 ${className}`.trim()}>
      {rows.length === 0 && <EmptyLine>{empty}</EmptyLine>}
      {rows.map((row) => {
        const share = total === 0 ? 0 : (row.count / total) * 100
        return (
          <div key={row.id} className="grid grid-cols-[96px_minmax(0,1fr)_84px] items-center gap-4">
            <span className={`truncate text-sm font-medium text-ink ${row.mono ? 'font-mono' : ''}`} title={row.label}>{row.label}</span>
            <ProgressBar value={share} tone={row.tone ?? 'accent'} size="md" track="strong" label={row.label} />
            <Text size="sm" tone="secondary" className="text-right tabular-nums">{`${row.count} · ${Math.round(share)}%`}</Text>
          </div>
        )
      })}
    </Card>
  )
}
