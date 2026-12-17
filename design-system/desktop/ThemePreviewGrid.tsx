import { Check } from './icons'
import { Text } from './Text'
import type { ThemeSwatchColors } from './ThemeGrid'

/**
 * EVERY THEME AS A LITTLE WINDOW — four to a line, each with its name and what it is
 * for, the one in force washed in the accent.
 *
 * ── IT IS NOT `ThemeGrid`, AND THE DIFFERENCE IS THE ROOM ─────────────────────────
 *
 * `ThemeGrid` is the quick-settings sheet's picker: eight swatches of 40 by 32, four
 * colours each, in a sheet 256px wide. That file says why it draws a swatch and not a
 * window — "the Appearance page's miniature draws a whole window, and shrunk to this
 * size it was a smear of six-pixel rectangles". This is the other half of that sentence.
 * On a settings page there is room for the miniature, and a theme picked by looking
 * should be shown at the size where looking works.
 *
 * So there are two, deliberately, and neither is a variant of the other: one is a
 * colour, one is a drawing of the app. What they share is the rule below.
 *
 * ── IT KNOWS NO THEME ─────────────────────────────────────────────────────────────
 *
 * `ThemeGrid`'s rule, and for its reason: the registry lives in the app's main process
 * as well as its renderer and cannot move into this folder. Each theme arrives as the
 * colours a miniature is made of, already resolved to CSS values, and this draws them.
 *
 * ── NO EDGE ON THE TILE, AND THE MINIATURE KEEPS ITS OWN ──────────────────────────
 *
 * The tiles had a hairline each and the chosen one swapped it for an accent one, which
 * put two rectangles around every theme: the tile's, and the little window's inside it.
 * The inner one is the only one that MEANS something — it is the edge of the window
 * being drawn, in that theme's own line colour — so it stays and the outer one goes.
 *
 * WHAT MARKS THE CHOSEN ONE IS THE WASH AND THE TICK, which were already there under the
 * border doing the same job. A ring would have been the border again by another name.
 * The ground is what the tiles are told apart by at rest, and the hover lifts it a step:
 * with no edge, that step is the whole of the affordance.
 *
 * ── THE MINIATURE IS A DRAWING, NOT A SCREENSHOT ──────────────────────────────────
 *
 * A title bar with its three lights, a sidebar, two lines of text and a block of
 * accent. It is the fewest parts that still read as this app rather than as a gradient:
 * drop the lights and it is a rectangle, drop the accent and every theme looks alike.
 * Private to this file for `ThemeGrid`'s swatch's reason — it has no life outside the
 * grid it is laid in.
 */

/**
 * What a miniature is painted with: the swatch's five, plus the three a window has and
 * a colour patch has not.
 *
 * EXTENDING `ThemeSwatchColors` RATHER THAN RESTATING IT, so a caller that already
 * builds swatches for the sheet adds three fields instead of writing a second mapping —
 * and so the two pickers of one registry cannot end up disagreeing about which token is
 * "the panel".
 */
export interface ThemePreviewColors extends ThemeSwatchColors {
  /**
   * The band across the top of the window.
   *
   * A FIELD OF ITS OWN rather than a second reading of `panel`, which the swatch already
   * defines as the SIDEBAR's surface: a caller reusing its sheet mapping would otherwise
   * paint the title bar in the sidebar's colour and the drawing would lose a step.
   */
  bar: string
  /** The quieter line of text under the first. */
  textSecondary: string
  /** The three window lights, in their order — close, minimise, zoom. */
  lights: readonly [string, string, string]
}

export interface ThemePreviewOption {
  /** What `onSelect` hands back — 'dark', 'mist'. */
  id: string
  /** The theme's name. Translated. */
  label: string
  /** One line saying what it is for, under the name. Translated. */
  description?: string
  colors: ThemePreviewColors
}

export interface ThemePreviewGridProps {
  themes: readonly ThemePreviewOption[]
  /** The `id` in force: washed in the accent and ticked. */
  value: string
  /** Pressing the one in force does nothing; this fires for the others. */
  onSelect: (id: string) => void
  /** Margins and placement. Not the columns or the gap. */
  className?: string
}

/** One theme as a window, painted in its own colours rather than the one in use. */
function Miniature({ colors }: { colors: ThemePreviewColors }) {
  const line = (width: string, color: string, opacity = 1) => (
    <span className="block h-1 rounded-full" style={{ width, backgroundColor: color, opacity }} />
  )
  return (
    // THE APP IN SMALL: the chat (a prompt, the tool pill, a reply) and
    // the session's column on the right with its cards.
    <div
      className="flex aspect-[16/10] w-full overflow-hidden rounded-lg border"
      style={{ backgroundColor: colors.floor, borderColor: colors.line }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-2">
        <div className="flex gap-0.5">
          {colors.lights.map((light, index) => (
            <span key={index} className="h-1 w-1 rounded-full" style={{ backgroundColor: light }} />
          ))}
        </div>
        <span className="h-2.5 w-[45%] self-end rounded-full" style={{ backgroundColor: colors.accent }} />
        <span className="h-2 w-[40%] rounded-full" style={{ backgroundColor: colors.panel }} />
        <div className="flex w-[85%] flex-col gap-1 rounded-md p-1.5" style={{ backgroundColor: colors.panel }}>
          {line('100%', colors.ink, 0.8)}
          {line('80%', colors.textSecondary, 0.7)}
          {line('60%', colors.textSecondary, 0.7)}
        </div>
      </div>

      <div className="flex w-[34%] flex-col gap-1.5 p-1.5" style={{ backgroundColor: colors.bar }}>
        {[0, 1].map((card) => (
          <div key={card} className="flex flex-col gap-1 rounded p-1" style={{ backgroundColor: colors.panel }}>
            {line('60%', colors.ink, 0.8)}
            {line('85%', colors.textSecondary, 0.5)}
            {line('70%', colors.textSecondary, 0.5)}
          </div>
        ))}
      </div>
    </div>
  )
}

export function ThemePreviewGrid({ themes, value, onSelect, className = '' }: ThemePreviewGridProps) {
  return (
    <div role="radiogroup" className={`grid grid-cols-4 gap-3 ${className}`.trim()}>
      {themes.map((theme) => {
        const active = theme.id === value
        return (
          <button
            key={theme.id}
            type="button"
            // A choice the settings search can land on by name — see `settingSpotlight`.
            data-setting-choice=""
            role="radio"
            aria-checked={active}
            onClick={() => { if (!active) onSelect(theme.id) }}
            // The tile IS the card — a `Card` inside a button would be a plate inside a
            // plate, and the state belongs to the thing you press. A ground and no edge:
            // see the header.
            className={`rounded-xl p-2 text-left ring-2 transition-all ${
              active ? 'bg-accent/10 ring-accent' : 'bg-ink/5 ring-transparent hover:bg-ink/10'
            }`}
          >
            <Miniature colors={theme.colors} />
            <div className="mt-2.5 flex items-center gap-1.5 px-1">
              {/* `min-w-0` and `truncate`: a longer theme name must not widen its column
                  and unbalance the row. */}
              <Text size="sm" weight="bold" className="min-w-0 truncate">
                {theme.label}
              </Text>
              {active && <Check className="ml-auto h-4 w-4 shrink-0 text-accent" />}
            </div>
            {theme.description && (
              <Text size="xs" tone="secondary" className="mt-0.5 block px-1 pb-1 leading-snug">
                {theme.description}
              </Text>
            )}
          </button>
        )
      })}
    </div>
  )
}
