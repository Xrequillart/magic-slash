/**
 * WHETHER A SCROLL CARRIES AN ANCHOR AWAY FROM THE PANEL IT OPENED: a portalled panel is
 * `fixed`, so it closes when its trigger scrolls out from under it.
 *
 * ONLY A SCROLL OF SOMETHING THE TRIGGER IS IN does that. The listeners are on the window, in
 * the capture phase, and hear every scroll on the page: the chat following Claude as it
 * writes, a terminal printing. Closing on any of them shut every open menu while an agent
 * worked. The panel's own list is outside the trigger too, so it needs no case of its own.
 */
export function scrollMoves(event: Event, anchor: Node | null): boolean {
  const scrolled = event.target as (EventTarget & { contains?: Node['contains'] }) | null
  // The window itself: everything moves with it.
  if (!scrolled || typeof scrolled.contains !== 'function') return true
  return anchor !== null && scrolled.contains(anchor)
}
