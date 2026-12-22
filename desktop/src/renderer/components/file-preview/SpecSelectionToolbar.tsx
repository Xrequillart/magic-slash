import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { SelectionToolbar } from '@ds/desktop'
import { MessageSquarePlus } from '@ds/desktop/icons'
import { useT } from '../../i18n'

/**
 * THE CARD OVER A SELECTION IN THE SPEC: the way to comment on the passage, and the only
 * one. It formats nothing: a plan's text is Claude's to write, and a reader answers it with
 * a comment.
 *
 * WHERE IT IS. Above the selection, centred on it, below it when the selection is too close
 * to the top of the window for the card to fit. Fixed, and portalled to the body: the page
 * scrolls under it and a panel's own `overflow` would otherwise clip it.
 *
 * WHEN IT IS. While words are selected inside the spec and the pointer is up: a drag still
 * in progress is not a selection yet, and a card chasing the pointer across the page is
 * noise. Gone when the selection collapses or leaves the spec.
 */
export function SpecSelectionToolbar({
  rootRef,
  onComment,
}: {
  rootRef: RefObject<HTMLElement>
  /** Comment on the selected passage. */
  onComment: () => void
}) {
  const t = useT()
  const [at, setAt] = useState<{ top: number; left: number; below: boolean } | null>(null)
  const pointerDown = useRef(false)

  const update = useCallback(() => {
    const root = rootRef.current
    const selection = window.getSelection()
    if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed || pointerDown.current) {
      setAt(null)
      return
    }
    const range = selection.getRangeAt(0)
    if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
      setAt(null)
      return
    }
    const rect = range.getBoundingClientRect()
    const below = rect.top < 64
    setAt({
      top: below ? rect.bottom + 8 : rect.top - 8,
      left: Math.min(Math.max(rect.left + rect.width / 2, 200), window.innerWidth - 200),
      below,
    })
  }, [rootRef])

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-selection-toolbar]')) return
      pointerDown.current = true
      setAt(null)
    }
    const onUp = () => {
      pointerDown.current = false
      requestAnimationFrame(update)
    }
    document.addEventListener('selectionchange', update)
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('pointerup', onUp, true)
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      document.removeEventListener('selectionchange', update)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [update])

  if (!at) return null

  return createPortal(
    <div
      className="fixed z-[80]"
      style={{ top: at.top, left: at.left, transform: `translate(-50%, ${at.below ? '0' : '-100%'})` }}
    >
      <SelectionToolbar
        icon={MessageSquarePlus}
        label={t('plans.format.comment')}
        onSelect={() => { setAt(null); onComment() }}
      />
    </div>,
    document.body,
  )
}
