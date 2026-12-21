/**
 * THE ONE OPAQUE PLATE — what a control stands on when the ground under it is frost.
 *
 * `ControlCenter`'s sheet is a thin tint over the blurred app, and on it every translucent
 * plate in this folder fails the same way: `bg-surface` (6% ink) and `bg-ink/10` are a
 * plate at whatever the frost happens to be, so a tile reads as a hole and the card beside
 * it as a different, lighter hole. The product owner put it in one line — the tiles and
 * the card were not the same colour, and both were transparent.
 *
 * `bg-bg-tertiary` alone, the raised-menu token, is OPAQUE but too close to the floor: in
 * the dark theme it is 28 over a floor of 10, and on a 60% tint of that floor a tile at 28
 * is a tile you have to look for. So the plate is the tertiary token lifted a step towards
 * the ink — `color-mix` in the stylesheet, which is theme-aware for free: in a light theme
 * the ink is dark and the lift goes the other way.
 *
 * HOW FAR it is lifted is the theme's (`--c-plate-lift`, 9% in most): midnight's blue
 * ground took half that, or the sidebar cards stood out of a much darker sidebar.
 *
 * SPELLED AS ONE ARBITRARY CLASS and shared by name, because several components draw it —
 * `Stepper`'s pill, `SelectIcon`'s `solid` tone, `Label`'s `raised` plate and `Card`'s
 * `raised` ground — and "the same colour" is a promise only one spelling can keep. The
 * `color:` hint is what tells Tailwind this is a colour and not an image; the underscores
 * are its spelling of spaces. `theme()` is NOT used inside it, deliberately: Tailwind's
 * arbitrary-value parser drops a `color-mix` of two `theme()` calls silently (see `Switch`),
 * where the raw variables it does emit.
 */
export const RAISED_PLATE =
  'bg-[color:color-mix(in_srgb,rgb(var(--c-bg-tertiary)),rgb(var(--c-ink))_var(--c-plate-lift,9%))]'

/** The hover for anything on `RAISED_PLATE`: a brightness step, never a second colour. */
export const RAISED_PLATE_HOVER = 'hover:brightness-125'

/**
 * THE SAME PLATE, HALF AS LIFTED: the theme's own lift (`--c-plate-lift`) halved, so it
 * stays a step off the ground in every theme but sits closer to it, darker in a dark
 * theme and lighter in a light one, since the lift is ink and ink flips with the theme.
 *
 * For the cards that frame the agent's header (the ticket it works on, the repository it
 * works in): they are always on screen, and at the full lift they drew the eye before the
 * work did.
 */
export const SOFT_PLATE =
  'bg-[color:color-mix(in_srgb,rgb(var(--c-bg-tertiary)),rgb(var(--c-ink))_calc(var(--c-plate-lift,9%)*0.5))]'

/**
 * THE INFO COLUMN'S GROUND: halfway between the window's floor and its secondary ground, one
 * step up from the chat beside it (`surface-sunken`), so the column reads as its own panel
 * and the conversation stays the quietest thing on screen. OPAQUE, so the toolbar pinned in
 * the column wears the same class while the cards slide under it.
 *
 * In high contrast the two grounds are the same black: the column's edge line separates them.
 */
export const COLUMN_GROUND =
  'bg-[color:color-mix(in_srgb,rgb(var(--c-bg)),rgb(var(--c-bg-secondary)))]'

/**
 * THE BARS AT THE TOP OF THE TWO PANELS, the discussion's header and the info column's pinned
 * toolbar: one height, hairline included, so their bottom edges make a single line across the
 * window. 32px controls with 10px above and below.
 */
export const PANEL_BAR_HEIGHT = 53
