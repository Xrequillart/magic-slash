import { Text } from './Text'

/**
 * A pull request's three numbers, side by side: how big, whether it merges, how far
 * through review — `+214 -51 / 9 files`, `None / conflicts`, `0 / 2 / reviews`.
 *
 * THE BOARD'S GRID, AS DRAWN. Three equal columns, each a figure over the word that
 * says what it counts. A figure first, because the figure is what changes between two
 * glances; the word is the legend and never moves.
 *
 * IT KNOWS NO PULL REQUEST. It takes strings and a colour per tile, which is the whole
 * contract: which three facts, how they are counted and what they are called in the
 * reader's language are the app's — the app reads the watcher, this draws a grid.
 *
 * TILES AND NOT `Card`S. A tile is the ground of the card it sits in stepped up once —
 * `bg-ink/5` on a block that is already `bg-ink/5` — which is what makes three facts
 * read as one row of the same card rather than as three things stacked on it.
 */

/**
 * The colour of a tile's figure, and only three: the figure as is, and the two that
 * carry a verdict — `None` conflicts is good news, `Conflict` is not.
 *
 * NOT `PRTone`. A tile has no badge and no mark, and a yellow or purple figure here would
 * be a fact the board never drew. The day one is needed it is added here, by name.
 */
export type PRStatTileTone = 'ink' | 'green' | 'red'

const TONES: Record<PRStatTileTone, string> = {
  ink: 'text-ink',
  green: 'text-green',
  red: 'text-red',
}

/**
 * The grid's columns, spelled in full — Tailwind reads source as text, so a
 * `grid-cols-${n}` would compile to a class no stylesheet has. One to four: a fifth tile
 * at the sidebar's width is a figure with no room to be read.
 */
const COLUMNS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
}

export interface PRStatTile {
  /** The figure — "+214 -51", "None", "0 / 2". Already composed and translated. */
  value: string
  /** What it counts — "9 files", "conflicts", "reviews". Already translated. */
  label: string
  /** The figure's colour. `ink` unless the figure is itself a verdict. */
  tone?: PRStatTileTone
  /**
   * Draw the figure in mono — for counts that line up against code, the diff size
   * above all. A word like "None" stays in the app's face.
   */
  mono?: boolean
  /** A native tooltip on the tile, for the figure that needs a sentence. */
  title?: string
}

export interface PRStatTilesProps {
  /**
   * The tiles, in reading order. Three on the board; one to four draw, as that many
   * equal columns.
   */
  tiles: PRStatTile[]
  /** Margins and placement. Not the gap, the grounds or the type. */
  className?: string
}

export function PRStatTiles({ tiles, className = '' }: PRStatTilesProps) {
  if (tiles.length === 0) return null
  const columns = COLUMNS[Math.min(tiles.length, 4)]

  return (
    <div className={`grid ${columns} gap-1.5 ${className}`.trim()}>
      {tiles.map((tile, index) => {
        const tone = TONES[tile.tone ?? 'ink']
        return (
          <div
            // Index-keyed: the tiles are a fixed row whose ORDER is the identity — the
            // labels are translated and two of them can legitimately read the same.
            key={index}
            title={tile.title}
            className="min-w-0 flex flex-col gap-0.5 rounded-lg bg-ink/5 px-2.5 py-2"
          >
            {/* The mono figure is a plain span: `Text` names the sans face outright,
                and a `font-mono` class beside it would win or lose by emission order. */}
            {tile.mono ? (
              <span className={`truncate font-mono tabular-nums text-sm font-semibold ${tone}`}>
                {tile.value}
              </span>
            ) : (
              <Text size="sm" weight="bold" tone="inherit" className={`truncate ${tone}`}>
                {tile.value}
              </Text>
            )}
            <Text size="2xs" tone="inherit" className="truncate text-text-secondary/70">
              {tile.label}
            </Text>
          </div>
        )
      })}
    </div>
  )
}
