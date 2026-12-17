import { Button } from './Button'
import { Icon } from './Icon'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * WHAT THE THING UNDER IT IS — a mark, a name, optionally how many, and what you can do
 * to the lot.
 *
 * ONE HEADING FOR THE WHOLE APP, which is the reason this left the app at all. The same
 * fourteen pixels of secondary text beside a sixteen-pixel glyph were being drawn from
 * `pages/Config/SectionHeader.tsx` by twelve settings surfaces, AND spelled out by hand
 * in the Plans page, the Tasks board and four places in Skills. Three of those copies
 * had already drifted: the repository list wore an 11px uppercase variant nobody else
 * used, and the counts beside two of them disagreed about their own opacity. A heading
 * repeated in eighteen places is a heading nobody can keep correct.
 *
 * THE TITLE ROW IS PINNED TO `h-5` — the natural height of the bare title — so a
 * section carrying a taller control lines up with one that does not. Without it a button
 * stretches the row and pushes that tab's content about ten pixels lower than its
 * neighbours. The control simply overflows the line, centred.
 *
 * THAT OVERFLOW IS THE ONE THING A CALLER HAS TO KNOW ABOUT. A `sm` button is 28px in a
 * 20px row, so it hangs 4px below the heading's own box — which is invisible until
 * something OPAQUE is laid directly under it. The Tasks board's filter bar did exactly
 * that for one commit, with a negative margin that swallowed its column's gap: it began
 * flush with the heading and repainted the bottom of the reload button in the page's own
 * colour. A heading whose next sibling is an opaque band needs real space between them,
 * and this component cannot know it has one.
 *
 * A `hint` HANGS BELOW THAT PIN rather than growing it, which is the only arrangement
 * that keeps the promise above: the 20px row is still the 20px row, and a section that
 * explains itself still starts its title on the same y as one that does not.
 *
 * ── THE COUNT RIDES WITH THE TITLE, THE ACTIONS DO NOT ────────────────────────────
 *
 * Both are extras on one row, and they answer to different sides. An action is a CONTROL
 * and belongs at the far edge, where the hand goes. A count is part of what the heading
 * SAYS — "Personal, three of them" is one phrase — and putting the figure at the other
 * end of the row makes the eye travel the width of the page to finish reading a label.
 *
 * Zero is drawn like any other number: an empty section is a fact, and whatever sits
 * under the heading is already saying so in words.
 *
 * ── THE ACTIONS ARRIVE AS DATA ────────────────────────────────────────────────────
 *
 * `Banner` made this move first and `AccountCard` followed; the argument has not changed.
 * This component's predecessor took `action: ReactNode`, and the two call sites that used
 * it passed hand-built buttons with two different spellings of the same control: one was
 * `text-xs text-text-secondary/60` with no plate at all, the other `px-3 py-1.5 bg-surface
 * border border-line-strong rounded-lg`. Neither was wrong on its own, and together they
 * were two answers to "what does a button beside a heading look like".
 *
 * A list of `{ label, icon, onClick }` lets this draw every one of them at one rung, in
 * one tone. `sm` — 28px — because the heading is a label and not a section of its own.
 */

/** One control at the far edge of the row. */
export interface SectionHeaderAction {
  /** Stable across renders — 'create-org', 'recheck'. Not an index. */
  id: string
  /** The word on it, already translated. */
  label: string
  onClick: () => void
  /** A mark before the word. Optional. */
  icon?: IconComponent
  /** The action is in flight. Spins the mark and blocks a second press. */
  busy?: boolean
  disabled?: boolean
}

export interface SectionHeaderProps {
  /**
   * The mark in the gutter.
   *
   * A GLYPH, AND ONLY A GLYPH. It briefly took a `dot` — any CSS colour, drawn as a
   * disc — for a heading over a repository, which has no mark to be recognised by and
   * does have a hue the app assigned it. `Label` already IS that object: a name on a
   * plate in its own colour. A repository group now wears one, and a heading with two
   * ways to spell its mark was a heading with a second answer to what it is.
   */
  icon: IconComponent
  /** What the section is. Already translated. */
  title: string
  /**
   * How many things are under it, drawn quiet beside the title. Omit where the section
   * is not a list — a count of one setting is noise.
   *
   * A STRING TOO, for `BoardColumn.count`'s reason and no other: whether a count is
   * EXACT is a fact about the read, not about the heading. A tracker paginated by cursor
   * returns no total, so "showing the first 50" is the honest form and there is no second
   * number to make it out of — and a heading printing a bare 50 over a backlog of four
   * hundred is not a count, it is a cap wearing a count's clothes. The caller words it;
   * this still owns where it sits and how quiet it is.
   */
  count?: string | number
  /**
   * ONE QUIET LINE UNDER THE TITLE, saying what the section is FOR where the name alone
   * does not — "the eight that ship with Magic Slash", "skills found in your repos".
   *
   * IT WAS SPELLED AT THE CALL SITE FOUR TIMES on the skills page alone, as `text-xs
   * text-text-secondary/30 mt-0.5`, and a fifth time with a different bottom margin —
   * the exact drift this component was extracted to end. It belongs here because it is
   * part of the heading: it wraps under the title, never beside it, and it must not
   * disturb the row the title is pinned to.
   *
   * A STRING, translated. It is one sentence; anything with structure is the section's
   * content rather than its heading.
   */
  hint?: string
  /**
   * WHAT THE SECTION IS, EXPLAINED: a paragraph under the title, before the content, for
   * a section whose purpose the name cannot carry ("Profile" says nothing about who
   * reads it or what it changes).
   *
   * NOT A LONGER `hint`. The hint is a quiet second line at 40%, sized to be skipped; a
   * paragraph drawn at that weight would be unreadable, and it is meant to be read once.
   * This is the secondary tone at 70%, a step quieter than the title, with relaxed
   * leading, across the full width of the card under it. Translated, plain text.
   */
  description?: string
  /** At the far edge. Empty draws nothing. */
  actions?: SectionHeaderAction[]
  /**
   * `none` drops the bottom margin, for a parent that already spaces its children with a
   * flex `gap` — which is the arrangement the Plans page and the repository list use, and
   * the better one: a heading that spaces itself from its list with a margin only one of
   * the two knows about is a heading you have to remember to adjust twice.
   */
  spacing?: 'default' | 'none'
  /** Margins and width. Not the height, the gutter or the type. */
  className?: string
}

export function SectionHeader({
  icon,
  title,
  count,
  hint,
  description,
  actions = [],
  spacing = 'default',
  className = '',
}: SectionHeaderProps) {
  return (
    // `items-start` once there is a hint: the actions belong beside the TITLE, at the
    // top, not centred against a block the hint made taller. Without a hint the two
    // spellings are identical, so the row keeps `items-center` and nothing moves.
    <div
      // The settings search's second target: a section found by its heading outlines the
      // block the heading opens — the heading's parent — rather than the heading alone.
      data-section-header=""
      className={`flex justify-between ${hint || description ? 'items-start' : 'h-6 items-center'} ${
        spacing === 'none' ? '' : 'mb-4'
      } ${className}`.trim()}
    >
      {/* THE COLOUR IS ON THE GROUP AND `inherit` ON BOTH CHILDREN, which is how every
          copy of this heading already drew it and the only spelling that keeps the mark
          and the word at one weight. `Icon` has no `secondary` tone of its own — it
          offers `default`, `muted` and `inherit` — so a mark that took its own colour
          here would be a bright glyph beside a quiet label. */}
      {/* `flex-1` under a description: the paragraph spans the whole width the card
          below it does, instead of the width its words happened to push the column to. */}
      <div className={`min-w-0 ${description ? 'flex-1' : ''}`.trim()}>
        {/* THE RIGHT COLUMN'S HEADING (`CardHeading`): a 20px mark in a 24px gutter and a
            16px bold title, so a settings page and the session's column read alike. */}
        <div className="flex h-6 min-w-0 items-center gap-3 text-ink">
          {/* `md` — 16px, the size every copy already used. */}
          <span className="flex w-6 flex-shrink-0 justify-center text-text-secondary">
            <Icon glyph={icon} size="lg" tone="inherit" />
          </span>
          <Text size="md" weight="bold" tone="inherit" className="truncate">
            {title}
          </Text>
          {count !== undefined && (
            <Text size="sm" tone="secondary" className="flex-shrink-0">
              {String(count)}
            </Text>
          )}
        </div>
        {hint && (
          // NOT INDENTED TO THE GUTTER. The hint is the title's own second line, and
          // clearing the mark made it read as a level deeper than it is — the same call
          // `CollapsibleLine` makes about what unfolds under a header.
          <Text size="sm" tone="secondary" className="mt-1 block pl-9">
            {hint}
          </Text>
        )}
        {description && (
          // One step quieter than the title it explains (the secondary tone at 70%), and
          // still well above the hint's 40%: it is meant to be read, once.
          <Text size="sm" tone="secondary" className="mt-2 block pl-9 leading-relaxed">
            {description}
          </Text>
        )}
      </div>

      {actions.length > 0 && (
        <div className="flex flex-shrink-0 items-center gap-2">
          {actions.map((action) => (
            <Button
              key={action.id}
              size="md"
              pill
              tone="neutral"
              icon={action.icon}
              busy={action.busy}
              disabled={action.disabled}
              onClick={action.onClick}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
