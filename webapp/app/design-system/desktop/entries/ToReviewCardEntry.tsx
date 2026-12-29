'use client'

import { useState } from 'react'
import { ToReviewCard } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { TO_REVIEW_ITEMS, TO_REVIEW_LABELS } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'title · progress', type: 'string · string', required: true, description: 'The heading, and at its far end how many points there are, or how many have been seen. Translated by the caller.' },
  { name: 'items', type: 'ToReviewCardItem[]', required: true, description: 'The points in the order to read them, the riskiest first: the text, its kind, why, the file and the lines concerned, and whether it has been seen. Empty, the card renders nothing.' },
  { name: 'labels', type: 'ToReviewLabels', required: true, description: 'The two kinds, the three buttons and the field. Translated by the caller.' },
  { name: 'openIndex · onOpen', type: 'number · (index: number) => void', description: 'The one row that is open, and the press on a row.' },
  { name: 'actions', type: 'ToReviewActions', description: 'What each button does, and the message being written to the agent. Absent, the rows are read-only.' },
  { name: 'collapse', type: '{ open, label, onToggle }', description: 'Folds the list under its heading. Absent, no chevron.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins and width.' },
]

/** A specimen that answers for real: the state lives outside the card, as in the app. */
function Live({ seen = 0, talking: talkingAt = false }: { seen?: number; talking?: boolean }) {
  const [items, setItems] = useState(() => TO_REVIEW_ITEMS.map((item, index) => ({ ...item, seen: index < seen })))
  const [openIndex, setOpenIndex] = useState(seen < TO_REVIEW_ITEMS.length ? seen : -1)
  const [talking, setTalking] = useState(talkingAt)
  const [draft, setDraft] = useState('')
  const count = items.filter((item) => item.seen).length
  return (
    <ToReviewCard
      title="To read before the PR"
      progress={count > 0 ? `${count} of ${items.length}` : String(items.length)}
      items={items}
      labels={TO_REVIEW_LABELS}
      openIndex={openIndex}
      onOpen={(index) => { setOpenIndex(index === openIndex ? -1 : index); setTalking(false) }}
      actions={{
        talking,
        draft,
        onTalking: setTalking,
        onDraft: setDraft,
        onSend: () => { setTalking(false); setDraft('') },
        onViewCode: () => undefined,
        onSeen: (index, value) => {
          const next = items.map((item, i) => (i === index ? { ...item, seen: value } : item))
          setItems(next)
          setOpenIndex(value ? next.findIndex((item) => !item.seen) : index)
        },
      }}
    />
  )
}

export function ToReviewCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col gap-14">
      <EntryHeader title="ToReviewCard" uses={usesOf('toreviewcard')} onOpen={onOpen}>
        What deserves a second look before the pull request: the choices the agent made without asking, and the
        points it knows to be fragile. One list, the riskiest first.
      </EntryHeader>

      <EntrySection
        title="Read, talk, or move on"
        note="A row opens on why and on the lines concerned. “Seen” steps it back and opens the next one. “Talk to Claude about it” swaps the buttons for the field ToVerifyCard uses."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-lg">
          <Specimen label="the riskiest point, open">
            <Live />
          </Specimen>
          <Specimen label="writing to the agent">
            <Live talking />
          </Specimen>
          <Specimen label="one seen">
            <Live seen={1} />
          </Specimen>
          <Specimen label="all seen">
            <Live seen={3} />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { ToReviewCard } from '@ds/desktop'

<ToReviewCard
  title={t('agentInfo.toReview.title')}
  progress={progress}
  items={items}
  labels={labels}
  openIndex={openIndex}
  onOpen={open}
  actions={{ talking, draft, onTalking, onDraft, onSend, onViewCode, onSeen }}
/>`}</Snippet>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          In the app it arrives through <code>SidebarAgentCoderInfo</code>’s <code>toReview</code> prop, built by{' '}
          <code>useToReviewCard</code>.
        </p>
      </EntrySection>
    </article>
  )
}
