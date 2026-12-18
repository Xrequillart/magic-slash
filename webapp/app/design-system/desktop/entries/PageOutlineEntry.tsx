'use client'

import { useState } from 'react'
import { PageOutline, type PageOutlineEntry as Entry } from '@ds/desktop'
import { FileText, History, Lightbulb, Link2, Ticket } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const ENTRIES: Entry[] = [
  { id: 'idea', label: 'Idea', icon: Lightbulb },
  { id: 'spec', label: 'Spec', icon: FileText },
  { id: 'spec:0', label: 'Context', depth: 1 },
  { id: 'spec:1', label: 'What we want', depth: 1 },
  { id: 'spec:2', label: 'Out of scope', depth: 1 },
  { id: 'tickets', label: 'Created tickets', icon: Ticket, count: 6 },
  { id: 'links', label: 'External links', icon: Link2 },
  { id: 'history', label: 'History', icon: History },
]

const PROPS: PropRow[] = [
  { name: 'label', type: 'string', required: true, description: 'The caption over the list, translated: “On this page”. Also the nav’s accessible name.' },
  {
    name: 'entries',
    type: 'PageOutlineEntry[]',
    required: true,
    description:
      'The page’s sections, with their glyph and an optional count, and the headings of a document inside it at depth 1, drawn indented and a step smaller. Two levels and no more: an outline that mirrors every heading stops being a summary.',
  },
  { name: 'activeId', type: 'string', description: 'The entry being read, lit. Which one that is is the page’s call: only the page knows its scroller.' },
  { name: 'onSelect', type: '(id: string) => void', required: true, description: 'Hands back an id. The outline scrolls nothing itself.' },
  { name: 'top', type: 'number', fallback: '0', description: 'Where the column pins, in pixels: the height of the bar the page pins above its content.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Width and placement. The column takes no width of its own.' },
]

export function PageOutlineEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  const [active, setActive] = useState('spec:1')
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PageOutline" uses={usesOf('pageoutline')} onOpen={onOpen}>
        “On this page”: the table of contents a long document keeps beside itself, pinned while the
        document scrolls, with the section being read lit. A plan’s page was three tabs; it is one
        page now, and this column is what keeps it navigable.
      </EntryHeader>

      <EntrySection
        title="Sections, and the document’s headings under one of them"
        note="The page’s own sections wear a glyph; the headings of the spec inside it wear none and sit one step in. Click an entry: the page decides how to get there."
      >
        <Stage theme={theme}>
          <PageOutline label="On this page" entries={ENTRIES} activeId={active} onSelect={setActive} className="w-52" />
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { PageOutline } from '@ds/desktop'

<PageOutline
  label={t('plans.detail.outline')}
  entries={outline.entries}
  activeId={outline.activeId}
  onSelect={outline.go}
  top={TOP_BAR_H}
  className="hidden lg:flex w-52 flex-shrink-0"
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
