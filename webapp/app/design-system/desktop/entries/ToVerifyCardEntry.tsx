'use client'

import { useState } from 'react'
import { ToVerifyCard, type ToVerifyCardItem } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { TO_VERIFY_LABELS } from './stageBoards'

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
    type: 'ToVerifyCardItem[]',
    required: true,
    description:
      'The points to test, as the agent wrote them: the text, the kind of check, how to do it, a command to copy, whether it works, and the problem reported on it. Empty, the card renders nothing at all: a card saying “nothing to test” would be a claim the agent never made.',
  },
  { name: 'labels', type: 'ToVerifyLabels', required: true, description: 'The two answers, the field, its two buttons and the two states of a reported problem. Translated by the caller.' },
  { name: 'openIndex · onOpen', type: 'number · (index: number) => void', description: 'The one point that is open, and the press on a row. Controlled: the desktop remembers it per agent.' },
  { name: 'answer', type: 'ToVerifyAnswer', description: 'The answer to the open point: whether the field is out, its text, and what each button does. The card holds none of it, so a draft survives a change of session. Absent, the points are read-only.' },
  { name: 'collapse', type: '{ open, label, onToggle }', description: 'Folds the list under its heading, with a chevron at the far end. Controlled: the desktop remembers it per agent, and folds the list when its last point is ticked. Absent, no chevron.' },
  {
    name: 'className',
    type: 'string',
    fallback: "''",
    description: 'Margins and width. Not the ground, the radius or the padding.',
  },
]

const ITEMS: ToVerifyCardItem[] = [
  { text: 'The checklist shows in the column at the end of a /magic:start', kind: 'Visual rendering', how: 'Start a ticket, let it run to its summary, then look under the step card.', checked: false },
  { text: 'Answer a point, quit the app, reopen it: the answer is still there', kind: 'Cloud sync', checked: false },
  { text: 'The list parser still passes its tests', kind: 'Terminal', command: 'npx vitest run desktop/src/main/store', checked: false },
  { text: 'Readable in the light “Daylight” theme', kind: 'Visual rendering', checked: false },
]

/** A specimen that answers for real, the way the app does: the state lives outside the card. */
function Live({ ticked = [], problem, open: openAt, reporting: reportingAt = false }: {
  ticked?: number[]
  problem?: { index: number; state: 'fixing' | 'retest' }
  open?: number
  reporting?: boolean
}) {
  const [items, setItems] = useState(() => ITEMS.map((item, index): ToVerifyCardItem => ({
    ...item,
    checked: ticked.includes(index),
    ...(problem?.index === index && { problem: { text: 'The answer is gone after a restart.', state: problem.state } }),
  })))
  const [open, setOpen] = useState(ticked.length < ITEMS.length)
  const [openIndex, setOpenIndex] = useState<number | undefined>(openAt)
  const [reporting, setReporting] = useState(reportingAt)
  const [draft, setDraft] = useState('')

  const settle = (index: number, change: Partial<ToVerifyCardItem>) => {
    setItems(items.map((item, i) => (i === index ? { ...item, problem: undefined, ...change } : item)))
    setReporting(false)
  }

  return (
    <ToVerifyCard
      title="To test by you"
      helper="The agent could not verify these points. They will be carried into the PR for the reviewer."
      items={items}
      labels={TO_VERIFY_LABELS}
      openIndex={openIndex}
      onOpen={(index) => { setOpenIndex(index === openIndex ? undefined : index); setReporting(false) }}
      answer={{
        reporting,
        draft,
        onReporting: setReporting,
        onDraft: setDraft,
        onToggle: (index, checked) => { settle(index, { checked }); if (checked) setOpenIndex(undefined) },
        onSend: (index) => { settle(index, { checked: false, problem: { text: draft, state: 'fixing' } }); setOpenIndex(undefined); setDraft('') },
      }}
      collapse={{ open, label: open ? 'Fold' : 'Unfold', onToggle: () => setOpen(!open) }}
    />
  )
}

export function ToVerifyCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="ToVerifyCard" uses={usesOf('toverifycard')} onOpen={onOpen}>
        What the agent could not check itself, handed to the person who can: a short list
        of points to test by hand, each with how to check it and two answers.
      </EntryHeader>

      <EntrySection
        title="The person is the one checking"
        note="ChecklistCard is a verdict the app computes, and nobody answers its rows. Here each point opens on how to test it and asks one question. “It works” ticks it. “It does not work” swaps the two buttons for a field, whose Cancel brings them back; sent, the problem goes to the agent and the point waits to be tested again."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-lg">
          <Specimen label="a point open, two answers">
            <Live open={0} />
          </Specimen>
          <Specimen label="saying what goes wrong">
            <Live open={0} reporting />
          </Specimen>
          <Specimen label="a problem with the agent, a point that works">
            <Live ticked={[0]} problem={{ index: 1, state: 'fixing' }} />
          </Specimen>
          <Specimen label="to test again">
            <Live ticked={[0]} problem={{ index: 1, state: 'retest' }} open={1} />
          </Specimen>
          <Specimen label="all of it works, folded">
            <Live ticked={[0, 1, 2, 3]} />
          </Specimen>
        </Stage>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          The plate is <code>Card ground=&quot;raised&quot;</code>, the one{' '}
          <code>TitleAgentCard</code> and <code>ContextAgentCard</code> stand on, because it
          sits between them in the coder’s column. With no items there is no card at all.
        </p>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { ToVerifyCard } from '@ds/desktop'

<ToVerifyCard
  title={t('agentInfo.toVerify.title')}
  helper={t('agentInfo.toVerify.helper')}
  items={metadata.toVerify ?? []}
  labels={labels}
  openIndex={openIndex}
  onOpen={open}
  answer={{ reporting, draft, onReporting, onDraft, onToggle, onSend }}
/>`}</Snippet>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          In the app it arrives through <code>SidebarAgentCoderInfo</code>’s{' '}
          <code>toVerify</code> prop, built by <code>useToVerifyCard</code>.
        </p>
      </EntrySection>
    </article>
  )
}
