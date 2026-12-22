import { Button } from './Button'
import type { IconComponent } from './types'

/**
 * THE CARD THAT FLOATS OVER A SELECTION: the one thing to do with the words picked, written
 * out. The action is about the selection, so it appears at it and nowhere else on the page.
 *
 * DRAWN, NOT PLACED. The caller owns the selection, works out where it is and positions the
 * box around this; this file owns what the card looks like.
 *
 * IT NEVER TAKES THE FOCUS. The press is swallowed on mousedown, so the selection the action
 * is about is still there when the click lands.
 */
export interface SelectionToolbarProps {
  icon: IconComponent
  /** Already translated: "Comment". */
  label: string
  onSelect: () => void
}

export function SelectionToolbar({ icon, label, onSelect }: SelectionToolbarProps) {
  return (
    <div
      role="toolbar"
      data-selection-toolbar
      onMouseDown={(e) => e.preventDefault()}
      className="flex items-center rounded-xl bg-bg-tertiary p-1 shadow-xl"
    >
      <Button size="sm" tone="ghost" icon={icon} onClick={onSelect}>{label}</Button>
    </div>
  )
}
