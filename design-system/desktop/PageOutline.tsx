import { Icon } from './Icon'
import type { IconComponent } from './types'
import { Text } from './Text'

/**
 * "On this page": the table of contents a long document keeps beside itself, pinned while
 * the document scrolls, with the section being read lit.
 *
 * WHY IT EXISTS. A plan used to be three tabs (the idea, the spec with its tickets and
 * links, the history), and a tab hides everything but itself: the reader of the spec
 * could not see that the plan had twelve tickets without leaving it. One scrolling page
 * shows all of it, and this column is what keeps a long page navigable: every section
 * named once, one click away, and the current one marked.
 *
 * IT SCROLLS NOTHING ITSELF. `onSelect` hands back an id and the page decides how to get
 * there, because only the page knows which element is its scroller and how tall its pinned
 * bar is. Which entry is lit is the page's call too (`activeId`), for the same reason.
 *
 * Rows in `MenuSidebarItem`'s box (the radius, the hover ground, the lit ground) at the
 * settings rail's caption, so an outline reads as the same kind of thing as every other
 * column of places this app has.
 */

export interface PageOutlineEntry {
  id: string
  /** The section's name, translated, or the heading's own text for a section of a document. */
  label: string
  /** A section of the page wears its glyph; a heading inside a document wears none. */
  icon?: IconComponent
  /** How many things the section holds, when that is worth knowing before going: "6". */
  count?: number
  /**
   * 1 for a heading nested under another one, drawn indented and a step smaller. Two
   * levels and no more: an outline that mirrors every heading of a document stops being
   * a summary of it.
   */
  depth?: 0 | 1
}

export interface PageOutlineProps {
  /** The caption over the list, translated: "On this page". Also the nav's accessible name. */
  label: string
  entries: PageOutlineEntry[]
  /** The entry being read, lit. Undefined lights none. */
  activeId?: string
  onSelect: (id: string) => void
  /**
   * Where the column pins, in pixels from the top of the scroller: the height of whatever
   * bar the page pins above its content, so the outline stops under it rather than behind.
   */
  top?: number
  /** Width and placement. The column takes no width of its own. */
  className?: string
}

export function PageOutline({ label, entries, activeId, onSelect, top = 0, className = '' }: PageOutlineProps) {
  return (
    <nav
      aria-label={label}
      style={{ top, maxHeight: `calc(100vh - ${top}px)` }}
      className={`sticky flex flex-col gap-0.5 self-start overflow-y-auto py-4 ${className}`.trim()}
    >
      <div aria-hidden className="pl-2 pb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-text-secondary/60">
        {label}
      </div>
      {entries.map((entry) => {
        const active = entry.id === activeId
        return (
          <button
            key={entry.id}
            type="button"
            aria-current={active ? 'location' : undefined}
            onClick={() => onSelect(entry.id)}
            className={`flex w-full min-w-0 items-center gap-2.5 rounded-xl border-none text-left cursor-pointer transition-all ${
              entry.depth === 1 ? 'h-7 pl-8 pr-2' : 'h-8 px-2'
            } ${active ? 'bg-text-secondary/10 text-ink' : 'text-text-secondary hover:bg-text-secondary/5 hover:text-ink'}`}
          >
            {entry.icon && <Icon glyph={entry.icon} size="sm" tone="inherit" className="flex-shrink-0" />}
            <Text
              size={entry.depth === 1 ? 'xs' : 'sm'}
              tone="inherit"
              className={`min-w-0 flex-1 truncate ${active ? 'font-medium' : ''}`}
            >
              {entry.label}
            </Text>
            {typeof entry.count === 'number' && (
              <Text size="xs" tone="secondary" className="flex-shrink-0 tabular-nums opacity-60">
                {String(entry.count)}
              </Text>
            )}
          </button>
        )
      })}
    </nav>
  )
}
