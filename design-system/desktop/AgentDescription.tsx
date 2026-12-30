import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EditableText, type EditableTextContent } from './EditableText'
import { Icon } from './Icon'
import { ChevronDown } from './icons'

/**
 * What an agent is for, under its title, in a box that is ALWAYS TWO LINES TALL: with one
 * line, with two, with none. What is under it (the ticket, the toolbar, the step) then stands
 * at the same place from one session to the next.
 *
 * Longer, it is cut at the second line and a button under it slides the rest open, then shut.
 * The cut (its ellipsis) is taken off for the length of the slide, so the words are uncovered
 * rather than swapped.
 *
 * WHILE THE FIELD IS EDITED it takes the height of its text, as `EditableText` does anywhere.
 *
 * KEY IT ON ITS VALUE: another session's description starts folded, without sliding there.
 */

/** `EditableText`'s `body` leading, its `py-1.5`, and the lines kept when folded. */
const LINE = 20
const PADDING = 12
const LINES = 2
const FOLDED = LINES * LINE + PADDING

/** The slide's length, in ms: `duration-300` below. */
const SLIDE = 300

export type AgentDescriptionContent = EditableTextContent & {
  /**
   * The button's two readings, "Show more" then "Show less". Translated. Absent, a longer text
   * is never cut: it could not be read to its end.
   */
  foldLabels?: { more: string; less: string }
}

export interface AgentDescriptionProps {
  /** Absent, the box is empty and keeps its two lines. */
  content?: AgentDescriptionContent
}

export function AgentDescription({ content }: AgentDescriptionProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  /** The height of the whole text, its padding included. */
  const [full, setFull] = useState(0)
  const [open, setOpen] = useState(false)
  const [folding, setFolding] = useState(false)

  const value = content?.value ?? ''
  const editing = content !== undefined && !content.readOnly && content.editing

  // `scrollHeight` is the whole text's height, cut or not. Read again when the column is
  // resized: another width, another number of lines.
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || editing) return
    const measure = () => {
      const text = box.querySelector('[data-editable-value]')
      setFull(text ? text.scrollHeight + PADDING : 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [value, editing])

  // A timer and not `transitionend`, which never comes under reduced motion.
  useEffect(() => {
    if (!folding) return
    const timer = setTimeout(() => setFolding(false), SLIDE)
    return () => clearTimeout(timer)
  }, [folding])

  const labels = content?.foldLabels
  const long = full > FOLDED
  const folded = labels !== undefined && !open
  const toggle = () => {
    setFolding(open)
    setOpen(!open)
  }

  return (
    <div>
      <div
        ref={boxRef}
        className="overflow-hidden transition-[height] duration-300 ease-out motion-reduce:transition-none"
        style={editing ? { minHeight: FOLDED } : { height: long && !folded ? full : FOLDED }}
      >
        {content && (
          <EditableText multiline clamp={folded && !folding} {...content} className="min-h-[52px]" />
        )}
      </div>
      {labels && long && !editing && (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="ml-2 mt-0.5 h-5 flex items-center gap-1 p-0 border-none bg-transparent cursor-pointer rounded text-xs font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          {open ? labels.less : labels.more}
          <Icon
            glyph={ChevronDown}
            size="xs"
            tone="inherit"
            className={`transition-transform duration-300 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </div>
  )
}
