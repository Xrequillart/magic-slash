import { useInsertionEffect, useRef, type ReactNode } from 'react'
import { Card } from './Card'
import { CopyButton } from './CopyButton'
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
 * keyboard gets Space for free. The native box is only visually hidden: what shows is a
 * round one drawn here, which fills green and draws its tick when checked, and lights a
 * ring when the keyboard focuses the input underneath.
 *
 * ── A CHECK THAT TAKES A COMMAND SHOWS IT ───────────────────────────────────────────
 *
 * When the agent gave the command to run (a shell line, a SQL query, a curl), it sits
 * under the row in a code block with a copy button, so the check is one paste away. The
 * block is OUTSIDE the `<label>`: selecting its text must not tick the box.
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
  /** What to run for this check, when it takes one. Drawn as a copyable code block. */
  command?: string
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
  /** The copy button's tooltip, at rest and for the two seconds after. Already translated. */
  copyLabels?: { copy: string; copied: string }
  /**
   * The list without its card: no plate, no heading. For `FoldedFooter`'s row, which is
   * already the plate and already says the title and the count.
   */
  folded?: boolean
  className?: string
}

export function ToVerifyCard({
  title,
  helper,
  items,
  onToggle,
  copyLabels = { copy: 'Copy', copied: 'Copied' },
  folded = false,
  className = '',
}: ToVerifyCardProps) {
  useCheckStyles()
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
          <li key={index} className="flex flex-col gap-1 px-2 py-1.5 rounded-lg bg-ink/5">
            {/* `relative`: the hidden input is `sr-only`, so absolute, and a click focuses it.
                With no positioned box near, it sat wherever the column's first positioned
                ancestor put it, and the browser scrolled the column's `overflow-hidden`
                boxes to reach it: every card slid out of view and the column read as
                empty. Anchored to its own row, the focus has nothing to scroll. */}
            <label className={`relative flex gap-2.5 ${onToggle ? 'cursor-pointer' : 'cursor-default'}`}>
              <input
                type="checkbox"
                className="peer sr-only"
                checked={item.checked}
                disabled={!onToggle}
                readOnly={!onToggle}
                onChange={(event) => onToggle?.(index, event.target.checked)}
              />
              <RoundCheck checked={item.checked} />
              <span className="flex flex-col gap-0.5 min-w-0">
                <span className={`transition-colors duration-200 ${item.checked ? 'text-text-secondary/60 line-through' : 'text-ink/85'}`}>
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
            {item.command && <CommandBlock command={item.command} labels={copyLabels} />}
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

const STYLE_ID = 'ds-to-verify-check-styles'

/**
 * The tick's two movements, put in the document once (`ClaudeCodeMascot`'s arrangement):
 * the disc pops a little past its size and settles, and the tick draws itself from its
 * short arm to its long one, starting as the pop lands. Unchecking simply fades back.
 */
const CHECK_CSS = `
@keyframes ds-tvc-pop {
  0% { transform: scale(.8) }
  55% { transform: scale(1.18) }
  100% { transform: none }
}
@keyframes ds-tvc-draw {
  from { stroke-dashoffset: 12 }
  to { stroke-dashoffset: 0 }
}
.ds-tvc-tick { stroke-dasharray: 12; stroke-dashoffset: 12 }
.ds-tvc-disc[data-checked] .ds-tvc-tick { stroke-dashoffset: 0 }
.ds-tvc-disc[data-checked][data-animate] { animation: ds-tvc-pop .32s cubic-bezier(.3, 0, .2, 1) }
.ds-tvc-disc[data-checked][data-animate] .ds-tvc-tick { animation: ds-tvc-draw .24s ease-out .1s both }
@media (prefers-reduced-motion: reduce) {
  .ds-tvc-disc, .ds-tvc-disc .ds-tvc-tick { animation: none !important }
}
`

function useCheckStyles() {
  useInsertionEffect(() => {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CHECK_CSS
    document.head.appendChild(style)
  }, [])
}

/**
 * The round box: an outlined circle at rest, a green disc with a white tick once checked.
 * It follows the hidden input right before it (`peer`), so the keyboard focus ring lands
 * here, where the eye is.
 */
function RoundCheck({ checked }: { checked: boolean }) {
  // Animated only once the box has been ticked HERE: a list that opens with ticks
  // already in it (a restart, a second Mac) shows them settled, not popping all at once.
  const initial = useRef(checked)
  const animate = checked && !initial.current
  if (!checked) initial.current = false
  return (
    <span
      aria-hidden="true"
      data-checked={checked ? '' : undefined}
      data-animate={animate ? '' : undefined}
      className={`ds-tvc-disc mt-[1px] w-4 h-4 shrink-0 flex items-center justify-center rounded-full border transition-colors duration-200
        peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50
        ${checked ? 'bg-green border-green' : 'border-ink/30 bg-transparent peer-hover:border-ink/50'}`}
    >
      <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" fill="none">
        <path
          className="ds-tvc-tick"
          d="M2.5 6.2 L5 8.6 L9.5 3.6"
          stroke="white"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

/**
 * The command a check takes, as the agent wrote it, in monospace on the sunken ground,
 * with the copy button in its corner. Indented to the row's text, so it reads as part of
 * the item and not as a row of its own. Long lines wrap rather than scroll: a query cut
 * at the column's edge would hide the part that matters.
 */
function CommandBlock({ command, labels }: { command: string; labels: { copy: string; copied: string } }) {
  return (
    <div className="relative ml-[26px] rounded-md bg-surface-sunken border border-line-subtle">
      <pre className="m-0 py-1.5 pl-2 pr-8 font-mono text-[11px] leading-[1.5] text-ink/85 whitespace-pre-wrap break-all select-text">
        {command}
      </pre>
      <CopyButton value={command} label={labels.copy} copiedLabel={labels.copied} size="sm" className="absolute top-0.5 right-0.5" />
    </div>
  )
}
