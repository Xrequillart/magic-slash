import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { PageOutlineEntry } from '@ds/desktop'

/**
 * The plan page's "On this page" column: which sections it lists, which one is being
 * read, and how a click gets there.
 *
 * THE PAGE'S OWN SECTIONS are given (the idea, the spec, the tickets, the links, the
 * history) and each is found by its `data-outline` attribute under `rootRef`. The SPEC'S
 * HEADINGS are read off the rendered document rather than parsed out of the markdown: what
 * the outline names is then exactly what is on screen, inline formatting resolved, and a
 * heading typed into the editor joins the outline as soon as it is drawn.
 *
 * Only ONE LEVEL of the spec's headings is listed, under the spec's own entry: the
 * shallowest level that has at least two of them. A spec usually opens on a lone `#`
 * title and is divided by `##`; listing the title would be naming the plan a second time,
 * and listing every `###` would turn a summary into a copy.
 */

export interface PlanOutlineSection extends Omit<PageOutlineEntry, 'depth'> {
  /** Where the spec's headings are listed: right after the section that sets this. */
  holdsSpec?: boolean
}

/** A heading's level, from its tag. */
const LEVEL: Record<string, number> = { H1: 1, H2: 2, H3: 3, H4: 4 }

function readHeadings(spec: HTMLElement | null): HTMLElement[] {
  if (!spec) return []
  const all = Array.from(spec.querySelectorAll<HTMLElement>('h1, h2, h3, h4'))
    .filter((el) => (el.textContent ?? '').trim() !== '')
  const counts = new Map<number, number>()
  for (const el of all) counts.set(LEVEL[el.tagName], (counts.get(LEVEL[el.tagName]) ?? 0) + 1)
  const levels = [...counts.keys()].sort((a, b) => a - b)
  const level = levels.find((l) => (counts.get(l) ?? 0) >= 2) ?? levels[0]
  return all.filter((el) => LEVEL[el.tagName] === level)
}

export function usePlanOutline({
  sections,
  rootRef,
  specRef,
  paneRef,
  top,
  ready,
}: {
  sections: PlanOutlineSection[]
  rootRef: RefObject<HTMLElement>
  specRef: RefObject<HTMLElement>
  /** The one scrolling element the page lives in. */
  paneRef: RefObject<HTMLElement>
  /** The height pinned above the content: a section counts as reached once it passes under it. */
  top: number
  /** False until the plan's read is in and the sections exist to be measured. */
  ready: boolean
}) {
  /** The spec's headings as drawn, and their text: the text is what decides a re-render. */
  const headingEls = useRef<HTMLElement[]>([])
  const [headings, setHeadings] = useState<string[]>([])

  useEffect(() => {
    const spec = specRef.current
    if (!ready || !spec) return
    let frame = 0
    const read = () => {
      frame = 0
      const els = readHeadings(spec)
      headingEls.current = els
      const labels = els.map((el) => (el.textContent ?? '').trim())
      // Compared before set: a keystroke in a paragraph re-renders nothing here.
      setHeadings((prev) => (prev.length === labels.length && prev.every((l, i) => l === labels[i]) ? prev : labels))
    }
    read()
    // The document re-renders as it is edited and as its comments arrive. One read per frame.
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(read)
    })
    observer.observe(spec, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ready, specRef])

  const entries = useMemo<PageOutlineEntry[]>(() => {
    const list: PageOutlineEntry[] = []
    for (const { holdsSpec, ...section } of sections) {
      list.push(section)
      if (holdsSpec) headings.forEach((label, i) => list.push({ id: `spec:${i}`, label, depth: 1 }))
    }
    return list
  }, [sections, headings])

  /** The element an entry stands for. */
  const target = useCallback(
    (id: string): HTMLElement | null => {
      if (!id.startsWith('spec:')) return rootRef.current?.querySelector<HTMLElement>(`[data-outline="${id}"]`) ?? null
      // The document redraws its blocks as it is edited, so a heading held from the last
      // read may have left the page: a detached element measures at 0 and would light
      // itself from anywhere. Read again rather than trust it.
      if (headingEls.current.some((el) => !el.isConnected)) headingEls.current = readHeadings(specRef.current)
      return headingEls.current[Number(id.slice(5))] ?? null
    },
    [rootRef, specRef],
  )

  const [activeId, setActiveId] = useState<string | undefined>(undefined)
  /**
   * The entry just clicked, held lit while the pane travels to it. A section near the end
   * of the page may never reach the line under the bar (there is not enough page left below
   * it to scroll it that far), and the spy alone would then light whatever section is still
   * above the line: the click would land and the outline would name another section.
   */
  const picked = useRef<{ id: string } | null>(null)

  /**
   * The section being read: the last one whose top has passed under the pinned bar, and
   * the last of all once the pane is scrolled to its end, where a short final section
   * could otherwise never reach the line and never be lit.
   */
  useEffect(() => {
    const pane = paneRef.current
    if (!ready || !pane) return
    let frame = 0
    const measure = () => {
      frame = 0
      // A pick holds until the reader scrolls on their own: see `release`.
      if (picked.current) return
      const line = pane.getBoundingClientRect().top + top + 32
      let current = entries[0]?.id
      for (const entry of entries) {
        const el = target(entry.id)
        if (el && el.getBoundingClientRect().top <= line) current = entry.id
      }
      if (pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 4 && entries.length) {
        current = entries[entries.length - 1].id
      }
      setActiveId(current)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    /** The reader taking the scroll back (wheel, trackpad, keys) ends the pick. */
    const release = () => {
      if (!picked.current) return
      picked.current = null
      onScroll()
    }
    measure()
    // The page grows under the reader (comments, the history, a ticket tree arriving):
    // what is under the line changes without a scroll, so a resize measures again too.
    const resized = new ResizeObserver(onScroll)
    if (rootRef.current) resized.observe(rootRef.current)
    pane.addEventListener('scroll', onScroll, { passive: true })
    pane.addEventListener('wheel', release, { passive: true })
    pane.addEventListener('keydown', release)
    return () => {
      resized.disconnect()
      pane.removeEventListener('scroll', onScroll)
      pane.removeEventListener('wheel', release)
      pane.removeEventListener('keydown', release)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ready, paneRef, rootRef, entries, target, top])

  /** Bring a section up under the pinned bar, with a little air above its heading. */
  const go = useCallback(
    (id: string) => {
      const pane = paneRef.current
      const el = target(id)
      if (!pane || !el) return
      const offset = el.getBoundingClientRect().top - pane.getBoundingClientRect().top
      picked.current = { id }
      setActiveId(id)
      pane.scrollTo({ top: pane.scrollTop + offset - top - 16, behavior: 'smooth' })
    },
    [paneRef, target, top],
  )

  return { entries, activeId, go }
}
