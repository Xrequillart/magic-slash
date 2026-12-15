import type { ReactNode } from 'react'
import { Card } from './Card'
import { Icon } from './Icon'
import { ListChecks } from './icons'
import { Text } from './Text'

/**
 * WHAT THE AGENT COULD NOT CHECK ITSELF, handed to the person who can — a short list of
 * points to test by hand, each with what KIND of check it takes, each tickable.
 *
 * It sits in the coder's column, under the ticket, on the same raised plate as
 * `TitleAgentCard` and `ContextAgentCard`: it is one more fact about this agent's work,
 * not a panel of its own.
 *
 * ── WHY NOT `ChecklistCard` ─────────────────────────────────────────────────────────
 *
 * `ChecklistCard` is a VERDICT computed by the app — the rows are steps the app checks,
 * and nobody ticks them. Here the person is the one checking, so every row is a control:
 * a native checkbox inside its `<label>`, so the whole row is the hit area and the
 * keyboard gets Space for free. A custom drawn box would have to rebuild both.
 *
 * ── THE TICK IS NOT STATE HERE ──────────────────────────────────────────────────────
 *
 * The checkbox is controlled: `checked` comes in, `onToggle` goes out, and the caller
 * persists it (the desktop writes it to the agent's metadata, so a tick survives a
 * restart). Without `onToggle` the boxes are read-only — a showcase or a past agent.
 *
 * NOTHING WHEN EMPTY. A card saying "nothing to test" would be a claim the agent never
 * made; no list means the card is not there at all.
 */

export interface ToVerifyCardItem {
  /** The point to test, as the agent wrote it. */
  text: string
  /** What the check takes — « Visual rendering », « Real account, 2 machines »… */
  kind: string
  checked: boolean
}

export interface ToVerifyCardProps {
  /** The card's heading — « To test by you ». */
  title: string
  /** One line under the heading saying where these points came from and where they go. */
  helper: string
  items: ToVerifyCardItem[]
  /** Called with the row's index and its new state. Absent, the boxes are read-only. */
  onToggle?: (index: number, checked: boolean) => void
  /**
   * The list without its card: no plate, no heading. For `FoldedFooter`'s row, which is
   * already the plate and already says the title and the count.
   */
  folded?: boolean
  className?: string
}

export function ToVerifyCard({ title, helper, items, onToggle, folded = false, className = '' }: ToVerifyCardProps) {
  if (items.length === 0) return null

  const checkedCount = items.filter((item) => item.checked).length

  return (
    <Shell folded={folded} className={`flex flex-col gap-[10px] ${className}`.trim()}>
      {!folded && (
        <div className="flex items-center justify-between h-5">
          <div className="flex items-center gap-2 text-text-secondary">
            <Icon glyph={ListChecks} size="md" tone="inherit" className="flex-shrink-0" />
            <Text size="sm" tone="inherit">
              {title}
            </Text>
            <Text size="sm" tone="inherit" className="opacity-40">
              {`${checkedCount} / ${items.length}`}
            </Text>
          </div>
        </div>
      )}
      <p className="m-0 text-ink/60">
        {/* The leading on the Text itself: `text-xs` carries a line-height of its own,
            which would beat one inherited from the paragraph. */}
        <Text size="xs" tone="inherit" className="leading-relaxed">
          {helper}
        </Text>
      </p>
      <ul className="list-none m-0 p-0 flex flex-col gap-1">
        {items.map((item, index) => (
          <li key={index}>
            <label
              className={`flex gap-2.5 px-2 py-1.5 rounded-lg bg-ink/5 ${onToggle ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <input
                type="checkbox"
                className="w-3.5 h-3.5 mt-[2px] accent-green shrink-0"
                checked={item.checked}
                disabled={!onToggle}
                readOnly={!onToggle}
                onChange={(event) => onToggle?.(index, event.target.checked)}
              />
              <span className="flex flex-col gap-0.5 min-w-0">
                <span className={item.checked ? 'text-text-secondary/60 line-through' : 'text-ink/85'}>
                  <Text size="xs" tone="inherit" className="leading-[1.45]">
                    {item.text}
                  </Text>
                </span>
                {item.kind && (
                  <span className="text-text-secondary/50">
                    <Text size="2xs" tone="inherit">
                      {item.kind}
                    </Text>
                  </span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Shell>
  )
}

/** The card's plate, or none when it is drawn folded into a row that already has one. */
function Shell({ folded, className, children }: { folded: boolean; className: string; children: ReactNode }) {
  return folded ? (
    <div className={className}>{children}</div>
  ) : (
    <Card ground="raised" className={className}>
      {children}
    </Card>
  )
}
