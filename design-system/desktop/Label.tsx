import { Avatar } from './Avatar'
import type { AvatarSize } from './avatarSizes'
import type { ComponentSize } from './componentSizes'
import { Icon, type IconSize } from './Icon'
import { CLAUDE_CORAL, ClaudeCode, Github, Jira, MagicSlash } from './icons'
import { RAISED_PLATE } from './plate'
import { Text, type TextSize } from './Text'
import type { IconComponent } from './types'

/**
 * A mark and a word on a tinted plate — the app's one badge.
 *
 * It was eight things: `TrackerBadge` for a ticket id, `PlanIdBadge` for a plan's
 * number, `RepoNameBadge` for a repository, `ClaudeCodeBadge` in the agent card, the
 * account chip in the usage card, and three hand-built `LABEL_CHIP` spans in the
 * plans list. All of them `h-6 gap-1.5 px-2 rounded-lg text-xs font-medium`, and
 * every one of them respelling it — along with its own idea of which mark colour
 * went with which ground.
 *
 * WHAT IT IS NOT: a `Banner` addresses the reader, a `Status` reports a state
 * that changes on its own. A label NAMES a thing — a ticket, a repository, a
 * product — and the thing does not change while you look at it.
 *
 * It draws an `Icon` or an `Avatar`, and a `Text`. Nothing else: no layout of its own
 * beyond the row, no second line, and above all no slot — a label with a `ReactNode`
 * inside is a label that will grow a button, and then it is a card. `avatar` is data
 * and not a node, which is the difference.
 */

/**
 * The grounds a label can sit on.
 *
 * FOUR OF THE FIVE ARE SOMEBODY ELSE'S, and that is why the tone exists at all: a
 * ticket from Jira wears Atlassian's blue, a Claude Code chip wears Anthropic's
 * coral, and neither colour may become a token in this app's palette — it would be
 * the app claiming a brand, and it would drift the day the palette is retuned. The
 * tone is where they are allowed to live, spelled once.
 *
 * GITHUB AND MAGIC SLASH ARE GREY on purpose, even though both own a colour. Grey
 * IS ours (`bg-ink/5`, the text colour at 5%), and a list mixing plan numbers,
 * GitHub issues and Jira tickets can afford exactly one loud row — spending Magic
 * Slash's brand here would make our own plans the loudest thing in it.
 */
export type LabelTone = 'neutral' | 'github' | 'jira' | 'claude-code' | 'magic-slash'

export const LABEL_TONES: readonly LabelTone[] = [
  'neutral',
  'github',
  'jira',
  'claude-code',
  'magic-slash',
]

interface ToneSpec {
  /** The plate. A class where the colour is ours, a hex where it is a brand's. */
  ground?: string
  groundStyle?: string
  /** The mark the tone brings with it. `neutral` brings none — the caller supplies one. */
  icon?: IconComponent
  /** A brand's own hue for the mark, where the mark is monochrome and the brand is not. */
  iconColor?: string
  /**
   * Whether the mark is a full-contrast one or the quiet grey. Monochrome brand marks
   * take the label's ink so they read as part of the word; a Lucide glyph on a neutral
   * plate is a decoration beside the word and stays muted.
   */
  iconTone: 'inherit' | 'muted'
}

const TONES: Record<LabelTone, ToneSpec> = {
  neutral: { ground: 'bg-ink/5', iconTone: 'muted' },
  github: { ground: 'bg-ink/5', icon: Github, iconTone: 'inherit' },
  // Atlassian's blue at 14%, and the mark keeps its own two blues inside its SVG.
  // ONE COLOURED THING PER LABEL: a brand hue at full saturation on its own 14% tint
  // is not a legible pair on every theme, and the ground already says whose chip it is.
  jira: { groundStyle: 'rgba(38, 132, 255, 0.14)', icon: Jira, iconTone: 'inherit' },
  'claude-code': {
    groundStyle: 'rgba(217, 119, 87, 0.14)',
    icon: ClaudeCode,
    iconColor: CLAUDE_CORAL,
    iconTone: 'inherit',
  },
  'magic-slash': { ground: 'bg-ink/5', icon: MagicSlash, iconTone: 'inherit' },
}

/**
 * Seven — `ComponentSize`, the folder's one ladder — standing on the CONTROL
 * geometry: 16, 20, 24, 28, 32, 36, 40, which is the same ladder `ButtonIcon`,
 * `Status` and `Switch` measure themselves on. A label beside a button of the same
 * rung is the same height by construction rather than by eye.
 *
 * THE MIDDLE THREE ARE THE TICKET BADGE'S OWN and are what this always drew.
 *
 * `sm` is a list row and a pinned bar — rows of 12px type where the label is the
 * tallest thing on the line. `lg` stands beside a `text-2xl` page heading, where the
 * small one read as a caption that had come adrift from a title twice its size. `md`
 * is the rung that was missing between them: a row of 14px type, where `sm` reads as
 * a footnote and `lg` as a heading of its own.
 *
 * `lg` USED TO BE CALLED `md`, and the rename is the whole cost of adding a middle.
 * The alternative was a scale whose names no longer ran in order, which is worse than
 * a mechanical rename of one prop value in one place. `sm` is untouched and is the
 * default, so nothing on screen moved that was not asked to.
 *
 * EVERYTHING AT 14px ON THE MIDDLE RUNG — the word, the glyph and the face. `lg` has
 * the room to make a photograph a rung louder than the glyph beside it; a 28px plate
 * does not, and a face SMALLER than the glyph it stands next to is the one arrangement
 * that reads as a mistake rather than as a scale.
 *
 * A fixed HEIGHT and not padding alone: the label sets the height of the row it sits
 * in, so it is pinned rather than left to follow the line-height of whatever type the
 * theme resolves.
 *
 * THE LADDER IS NOW EVERY COMPONENT'S — see `ComponentSize`. The name `LabelSize`
 * stays for the call sites that import it, and because a `size` prop typed
 * `LabelSize` says which component it belongs to.
 */
export type LabelSize = ComponentSize

const SIZES: Record<LabelSize, { box: string; text: TextSize; icon: IconSize; avatar: AvatarSize }> = {
  // 16px — a chip inside a chip. The word is at the type scale's floor and the plate
  // has 3px of air above and below it; there is no room for a photograph, so the
  // avatar rung is the dot rather than a face.
  '2xs': { box: 'h-4 gap-1 px-1.5 rounded-md', text: '2xs', icon: '2xs', avatar: '2xs' },
  // 20px — a chip under a row rather than in one: a tag on a card's second line.
  xs: { box: 'h-5 gap-1 px-2 rounded-lg', text: 'xs', icon: 'xs', avatar: '2xs' },
  sm: { box: 'h-6 gap-1.5 px-2 rounded-lg', text: 'xs', icon: 'sm', avatar: 'xs' },
  md: { box: 'h-7 gap-1.5 px-2.5 rounded-lg', text: 'sm', icon: 'sm', avatar: 'xs' },
  // The face is a rung LOUDER than the glyph beside it — 20px against the icon's 16 —
  // and that is not an oversight. A line-drawn glyph reads at any size; a photograph
  // has to be big enough to be a face, and an `lg` label is 32px tall with the room
  // for it. At `sm` the two agree at 14px, which is what the plans list already drew.
  lg: { box: 'h-8 gap-2 px-2.5 rounded-xl', text: 'sm', icon: 'md', avatar: 'sm' },
  // 36px — beside a page heading rather than under one. The face keeps its rung
  // above the glyph, which is the arrangement `lg` established and the reason a
  // photograph still reads as a face at this size. 14px type, like `Select` and `Input`
  // at their own `xl`: a chip in a `lg` filter bar stands between the two.
  xl: { box: 'h-9 gap-2 px-3 rounded-xl', text: 'sm', icon: 'md', avatar: 'sm' },
  // 40px — the label IS the heading: one repository named at the top of its own page.
  '2xl': { box: 'h-10 gap-2.5 px-3.5 rounded-2xl', text: 'lg', icon: 'lg', avatar: 'md' },
}

export interface LabelProps {
  /** The word. A ticket id, a repository, a product — see `Text` for why it is a string. */
  children: string
  tone?: LabelTone
  /**
   * Replaces the tone's own mark, and the only way to give a `neutral` label one.
   * A Lucide glyph or a brand mark — both come from `@ds/desktop/icons`.
   */
  icon?: IconComponent
  /**
   * A PERSON in front of the word instead of a glyph — the plans list names an
   * author this way. Wins over `icon` and over the tone's own mark.
   *
   * An object and not a node, which is the whole reason it can exist here: `{ src,
   * alt }` is data the label hands to `Avatar`, where a `ReactNode` would be a slot
   * and the end of this component being simple. The shape mirrors `Avatar`'s own two
   * required props, `alt` included — a label cannot invent alternative text any more
   * than an avatar can.
   *
   * Always the BARE fallback when there is no photo: a badge pill inside a label is a
   * plate inside a plate, and the glyph then takes the label's own mark colour so an
   * author with no photo draws like the glyphs either side of them.
   */
  avatar?: { src: string | null; alt: string }
  /**
   * A hue the design system does not own: a repository's colour, picked from the
   * sixteen the app assigns. The plate takes it at 12% and the mark at full strength,
   * which is the one place a label paints its mark in the ground's own colour — a
   * repository has no brand mark to be recognised by, so the colour has to do that job.
   *
   * Wins over the tone's ground. A VALUE rather than a class because it is chosen at
   * runtime, and Tailwind cannot emit a class it never saw in the source.
   *
   * ANY CSS COLOUR, not only a hex, and the difference matters: a repository's hue is
   * a fixed `#4f46e5` the app picked once, but a palette colour is
   * `rgb(var(--c-green))` — a value that has to keep moving when the theme does. The
   * plate is mixed rather than spelled with an alpha suffix so both kinds work; `1f`
   * appended to a hex is 12%, and that is the mix this replaced.
   */
  color?: string
  size?: LabelSize
  /**
   * THE OPAQUE PLATE instead of the tone's own — `RAISED_PLATE`, `Card`'s `raised`
   * ground.
   *
   * For a label drawn as a tooltip over whatever is behind it (`AvatarStack`'s), and
   * above all over FROST, where the whole window behind it is blurred.
   * `neutral`'s `bg-ink/5` there is a plate at whatever the blur happens to be — the
   * product owner's word for it was "full transparent, barely visible" — and no
   * `backdrop-filter` can rescue it: measured, this window renders one so slight the
   * text under it stays legible at any radius, which is why the sheet's blur is a plain
   * `filter` on the app's body in the first place. An opaque plate stands ON the frost,
   * and it is the plate the tiles either side of the tooltip already wear.
   *
   * A PROP AND NOT A `className`, for `color`'s reason and `Card`'s: two background
   * classes on one element are settled by Tailwind's emit order, not by the order they
   * were written in. `color` still wins — a hue the caller picked is more specific than
   * a ground the component offers.
   */
  raised?: boolean
  /**
   * The label names something that is NOT THERE YET — an empty ticket slot, and the
   * invitation to fill it.
   *
   * The plate and the geometry are unchanged; the WORD drops to secondary ink and
   * comes back to full on hover. That difference is the whole point: "Add a ticket"
   * sitting in ink beside a status pill reads as a ticket called "Add a ticket". It
   * was a naked 40%-opacity line once, which read as something that had failed to
   * load — the chip is right, the weight was not.
   */
  quiet?: boolean
  /**
   * Makes it a BUTTON. Absent, it renders a `<span>` with no hover, no pointer and
   * nothing in the tab order — which is the whole point of the prop: a label that
   * lit up under the cursor and did nothing was the thing every one of these chips
   * got wrong in one direction or the other.
   */
  onClick?: () => void
  /** The tooltip. Without one, a truncated label has no way to say what it truncated. */
  title?: string
  /**
   * Lets the word shrink and ellipsise instead of holding the label's full width.
   * OFF by default: a ticket id truncated to `PER-12…` is not an id. On for the
   * things that are names — a repository, an account — which have no maximum length.
   */
  truncate?: boolean
  /** Margins and layout. Not the ground, the height or the radius. */
  className?: string
}

export function Label({
  children,
  tone = 'neutral',
  icon,
  avatar,
  color,
  raised = false,
  size = 'sm',
  quiet = false,
  onClick,
  title,
  truncate = false,
  className = '',
}: LabelProps) {
  const spec = TONES[tone]
  const shape = SIZES[size]
  const Mark = icon ?? spec.icon

  const ground = color ? undefined : raised ? RAISED_PLATE : spec.ground
  const style = color
    ? { backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)` }
    : spec.groundStyle
      ? { backgroundColor: spec.groundStyle }
      : undefined

  // `flex-shrink-0` unless it truncates, and then `min-w-0` instead: a flex child
  // cannot shrink below its content without it, so a truncating label that kept
  // `flex-shrink-0` would simply push its row wider and never ellipsise.
  const fit = truncate ? 'min-w-0' : 'flex-shrink-0'
  const hover = onClick ? 'cursor-pointer transition-opacity hover:opacity-80' : ''

  // One resolution for both kinds of mark, so a face and a glyph are never two
  // different colours in the same row.
  const markTone = color || spec.iconTone !== 'muted' ? 'inherit' : 'muted'
  const markStyle = color ? { color } : spec.iconColor ? { color: spec.iconColor } : undefined

  const inner = (
    <>
      {avatar ? (
        // Wrapped rather than given a class of its own: `Avatar`'s bare glyph carries
        // no colour deliberately — it inherits — so the wrapper is where the label's
        // mark colour has to be stated for it to reach the fallback.
        <span
          className={`flex shrink-0 ${markTone === 'muted' ? 'text-icon-muted' : ''}`}
          style={markStyle}
        >
          <Avatar src={avatar.src} alt={avatar.alt} size={shape.avatar} fallback="glyph" />
        </span>
      ) : (
        Mark && (
          <Icon
            glyph={Mark}
            size={shape.icon}
            tone={markTone}
            className="flex-shrink-0"
            style={markStyle}
          />
        )
      )}
      <Text size={shape.text} className={truncate ? 'truncate' : ''}>
        {children}
      </Text>
    </>
  )

  // The ink is the label's, and `quiet` is the one thing allowed to change it — spelled
  // as whole classes rather than composed, because two colour utilities on one element
  // are settled by the order Tailwind emitted them in.
  const ink = quiet ? 'text-text-secondary hover:text-ink transition-colors' : 'text-ink'
  const shared = `${shape.box} ${ground ?? ''} ${fit} inline-flex items-center ${ink} ${className}`

  return onClick ? (
    <button onClick={onClick} title={title} style={style} className={`${shared} ${hover} border-none`}>
      {inner}
    </button>
  ) : (
    <span title={title} style={style} className={shared}>
      {inner}
    </span>
  )
}
