'use client'

import { useState } from 'react'
import { ToVerifyCard, type ToVerifyCardItem } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  {
    name: 'title · helper',
    type: 'string · string',
    required: true,
    description:
      'The heading, and the one line under the list saying where the points came from and where they go. Both translated by the caller: the design system has no translator.',
  },
  { name: 'progress', type: 'string', description: 'How many are ticked, at the far end of the heading: “1 of 4”. Absent, “1 / 4”.' },
  {
    name: 'items',
    type: '{ text: string; kind: string; checked: boolean }[]',
    required: true,
    description:
      'The points to test, as the agent wrote them, each with the kind of check it takes. Empty, the card renders nothing at all: a card saying “nothing to test” would be a claim the agent never made.',
  },
  {
    name: 'onToggle',
    type: '(index: number, checked: boolean) => void',
    description:
      'Called with the row and its new state. The card holds no state of its own: the desktop writes the tick into the agent’s metadata, so it survives a restart. Absent, the boxes are read-only.',
  },
  { name: 'collapse', type: '{ open, label, onToggle }', description: 'Folds the list under its heading, with a chevron at the far end. Controlled: the desktop remembers it per agent, and folds the list when its last point is ticked. Absent, no chevron.' },
  {
    name: 'folded',
    type: 'boolean',
    fallback: 'false',
    description:
      'The list without its card: no plate, no heading, only the helper line and the rows. For FoldedFooter’s “To test” row, which is already the plate and already says the title and the count.',
  },
  {
    name: 'className',
    type: 'string',
    fallback: "''",
    description: 'Margins and width. Not the ground, the radius or the padding.',
  },
]

const ITEMS: ToVerifyCardItem[] = [
  { text: 'The checklist shows in the column at the end of a /magic:start', kind: 'Visual rendering', checked: false },
  { text: 'Tick a point, quit the app, reopen it: the point is still ticked', kind: 'Cloud sync', checked: false },
  { text: 'The same agent opened on a second Mac shows the same ticks', kind: 'Real account, 2 machines', checked: false },
  { text: 'Readable in the light “Daylight” theme', kind: 'Visual rendering', checked: false },
]

/** A specimen that ticks for real, the way the app does: the state lives outside the card. */
function Live({ ticked, folded = false }: { ticked: number[]; folded?: boolean }) {
  const [open, setOpen] = useState(ticked.length < ITEMS.length)
  const [items, setItems] = useState(() => ITEMS.map((item, index) => ({ ...item, checked: ticked.includes(index) })))

  return (
    <ToVerifyCard
      title="To test by you"
      helper="The agent could not verify these points. They will be carried into the PR for the reviewer."
      items={items}
      folded={folded}
      collapse={{ open, label: open ? 'Fold' : 'Unfold', onToggle: () => setOpen(!open) }}
      onToggle={(index, checked) => {
        const next = items.map((item, i) => (i === index ? { ...item, checked } : item))
        setItems(next)
        if (next.every((item) => item.checked)) setOpen(false)
      }}
    />
  )
}

export function ToVerifyCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="ToVerifyCard" uses={usesOf('toverifycard')} onOpen={onOpen}>
        What the agent could not check itself, handed to the person who can: a short list
        of points to test by hand, each with the kind of check it takes, each tickable.
      </EntryHeader>

      <EntrySection
        title="The person is the one checking"
        note="ChecklistCard is a verdict the app computes, and nobody ticks its rows. Here every row is a control: a native checkbox inside its label, so the whole row is the hit area and the keyboard gets Space for free. A ticked point is struck through, dimmed, and folds how to check it away; the counter in the header follows."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-sm">
          <Specimen label="nothing ticked yet, 0 / 4">
            <Live ticked={[]} />
          </Specimen>
          <Specimen label="partly ticked, 1 / 4">
            <Live ticked={[0]} />
          </Specimen>
          <Specimen label="all ticked, 4 / 4">
            <Live ticked={[0, 1, 2, 3]} />
          </Specimen>
        </Stage>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          The plate is <code>Card ground=&quot;raised&quot;</code>, the one{' '}
          <code>TitleAgentCard</code> and <code>ContextAgentCard</code> stand on, because it
          sits between them in the coder’s column. With no items there is no card at all.
        </p>
      </EntrySection>

      <EntrySection
        title="Folded into a row"
        note="Opened from FoldedFooter’s “To test” row, the list loses its plate and its heading: the row above is already the plate, and already says the title and the tally. The helper line and the tickable rows stay as they are."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-sm">
          <Specimen label="folded, 1 / 4">
            <Live ticked={[0]} folded />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { ToVerifyCard } from '@ds/desktop'

<ToVerifyCard
  title={t('agentInfo.toVerify.title')}
  helper={t('agentInfo.toVerify.helper')}
  items={metadata.toVerify ?? []}
  onToggle={(index, checked) =>
    updateTerminalMetadata(terminalId, { toVerify: toggleToVerify(latestItems(), index, checked) })
  }
/>`}</Snippet>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          In the app it arrives through <code>SidebarAgentCoderInfo</code>’s{' '}
          <code>toVerify</code> prop, built by <code>useToVerifyCard</code>.
        </p>
      </EntrySection>
    </article>
  )
}
