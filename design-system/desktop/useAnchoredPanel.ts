import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { scrollMoves } from './scrollMoves'

const VIEWPORT_MARGIN = 8

/**
 * Anchors a portalled panel to its trigger and keeps the two together.
 *
 * A dropdown panel here is portalled to <body> and positioned `fixed`, because inline
 * it gets clipped: the settings pane scrolls, every Card has `overflow-hidden` for its
 * rounded corners, and Modal is `max-h-[90vh] overflow-y-auto`. The cost of leaving
 * the DOM is that the panel is no longer a descendant of anything — so it has to be
 * placed by hand, and it has to notice on its own everything that would detach it from
 * the trigger it is supposed to belong to.
 *
 * That is all this hook is: the measuring, and the listeners that close. The trigger
 * and the panel markup stay with the caller, because they are what differs between one
 * panel and the next — `Select` draws a list of options under a control, the review
 * button draws a column of comment threads.
 *
 * IT LIVES HERE NOW, where it was `renderer/components/useAnchoredPanel.ts`. Every
 * picker in the app was built on it, and the picker itself is `Select` in this folder
 * now — a component cannot stand on a hook the app owns, and two copies of this
 * measuring would be the drift the move is undoing. The app's own remaining caller
 * imports it from `@ds/desktop` like everything else.
 *
 * Same shape as `useAnchoredPanel` in `webapp/components/Dropdown.tsx`, deliberately:
 * two builds with no shared module, and a panel that behaves differently on the two
 * surfaces would be a bug on one of them.
 */
export function useAnchoredPanel(
  open: boolean,
  close: () => void,
  width?: number,
  /** The trigger's edge the panel lines up with: its right by default, `start` for its left. */
  align: 'start' | 'end' = 'end',
) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  /**
   * The panel's width when the caller names none: the TRIGGER's, measured.
   *
   * A number was the only option while every caller was a picker pinned to a `w-52` or
   * a table column. A settings row's control fills the row instead — the width is a
   * fraction of a panel nobody can read off a class — and a panel narrower or wider
   * than the control it drops from reads as a menu that landed near it by accident.
   *
   * Measured rather than watched: it is read in the same layout pass that places the
   * panel, so a window resized while the panel is open is handled the way it already
   * was — by closing it.
   */
  const [triggerWidth, setTriggerWidth] = useState(0)
  const panelWidth = width ?? triggerWidth

  // Layout effect, so the panel is placed in the same frame it is painted in. Cleared
  // on close, so the next opening measures again instead of flashing at the old spot.
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }
    const trigger = triggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const panelHeight = panelRef.current?.offsetHeight ?? 0
    const spaceBelow = window.innerHeight - rect.bottom
    const box = width ?? rect.width
    setTriggerWidth(rect.width)

    setPosition({
      // Flips above when it would run off the bottom. `panelHeight > 0` guards the
      // first pass, before the panel has been measured at all: without it a tall panel
      // opens downwards, is measured, and jumps.
      top: panelHeight > 0 && spaceBelow < panelHeight + VIEWPORT_MARGIN
        ? rect.top - panelHeight - 4
        : rect.bottom + 4,
      // Aligned on the trigger's edge, then pulled back inside the window.
      left: Math.max(
        VIEWPORT_MARGIN,
        Math.min(align === 'start' ? rect.left : rect.right - box, window.innerWidth - box - VIEWPORT_MARGIN),
      ),
    })
  }, [open, width, align])

  useEffect(() => {
    if (!open) return

    // The panel is not a DOM descendant of the trigger, so "did the click land inside"
    // has to be asked of both.
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      close()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    /**
     * A scroll closes it only when it carries the trigger away (`scrollMoves`): the panel's
     * own list, or a chat writing elsewhere on the page, moves nothing.
     *
     * A panel that scrolls must also carry `overscroll-contain`, or a wheel at either end of
     * it chains outwards into a scroll of the trigger's own page, and dismisses the panel at
     * the moment the reader reaches the bottom of the list.
     */
    const onScroll = (e: Event) => {
      if (scrollMoves(e, triggerRef.current)) close()
    }

    // CAPTURED, not bubbled: a press on a canvas's ground never bubbles up here (xyflow's
    // pan handler stops it), and the panel stayed open over a board clicked all around it.
    document.addEventListener('mousedown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', close)
    // capture: a scroll on ANY ancestor moves the trigger and leaves the panel behind,
    // and scroll does not bubble.
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, close])

  /** `visibility` rather than a mount guard: the panel has to be in the DOM to be measured. */
  const style = useCallback(
    (): React.CSSProperties => ({
      position: 'fixed',
      top: position?.top ?? -9999,
      left: position?.left ?? -9999,
      width: panelWidth,
      visibility: position ? 'visible' : 'hidden',
    }),
    [position, panelWidth],
  )

  return { triggerRef, panelRef, style }
}
