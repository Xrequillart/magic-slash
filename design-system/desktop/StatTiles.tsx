import { Card } from './Card'
import { Text } from './Text'

/**
 * NUMBERS READ SIDE BY SIDE, each on a tile of its own: how big an organization is, how
 * often each skill ran. A row of tiles rather than a sentence, because the question is
 * which one is out of line with the others.
 *
 * A zero stays in its place and goes quiet: a tile that disappeared would move the rest.
 */
export interface StatTile {
  id: string
  /** What is counted, translated. */
  label: string
  value: number
  /** A quieter line under the number. */
  hint?: string
}

export interface StatTilesProps {
  tiles: StatTile[]
  className?: string
}

export function StatTiles({ tiles, className = '' }: StatTilesProps) {
  return (
    <div className={`grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-3 ${className}`.trim()}>
      {tiles.map((tile) => (
        <Card key={tile.id} className="flex min-w-0 flex-col gap-1">
          <Text size="xs" tone="secondary" className="truncate" title={tile.label}>{tile.label}</Text>
          <Text size="2xl" weight="bold" className={`tabular-nums ${tile.value === 0 ? 'opacity-30' : ''}`}>{String(tile.value)}</Text>
          {tile.hint && <Text size="xs" tone="secondary" className="truncate opacity-60" title={tile.hint}>{tile.hint}</Text>}
        </Card>
      ))}
    </div>
  )
}
