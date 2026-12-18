'use client'

import { ReviewResultCard } from '@ds/desktop'
import { useState } from 'react'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { REVIEW_APPROVED, REVIEW_DRAFT, REVIEW_NO_SCORE, REVIEW_NOT_POSTED, REVIEW_POSTED, REVIEW_PUSHED } from './reviewerBoards'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The heading, translated: “Claude’s review”.' },
  {
    name: 'value',
    type: 'string',
    required: true,
    description: 'At the far end of the heading: “4 comments” for a draft or nothing posted, “3 of 4 posted” once posted, “No comment” without any.',
  },
  {
    name: 'tone',
    type: "'neutral' | 'orange' | 'green' | 'purple'",
    required: true,
    description: 'The heading’s mark and value: orange for a draft, green once posted, neutral when nothing went out.',
  },
  {
    name: 'verdict',
    type: "{ value, note, tone: 'orange' | 'green' | 'ink' }",
    required: true,
    description: 'The first, wider figure: “Changes requested”, “Approved”, “Comment” or “Not posted”, with “Proposed verdict”, “Sent 1 min ago” or “Nothing on GitHub” under it.',
  },
  { name: 'requirements', type: '{ value, label }', description: 'Requirements covered: “1 of 3”. Absent, the other figures share the width.' },
  { name: 'confidence', type: '{ value, label }', description: 'The score: “5 / 10”. Absent when `review.confidenceScore` is off, with no gap in its place.' },
  {
    name: 'comments',
    type: '{ id, label, tone, location?, text, posted?, muted? }[]',
    required: true,
    description:
      'One row per comment, most important first: its label on a plate, `file:line` (the file alone for a whole file, nothing for the whole PR), and its text. `posted` says whether it went out, and a posted one with a `url` opens on GitHub; its optional `tone` (green by default, accent or neutral) says, once the author pushed, whether they answered it. `muted` steps back a comment that did not go out. Empty, the list is left out.',
  },
  { name: 'onOpenComment', type: '(url: string) => void', required: true, description: 'Opens a posted comment on GitHub.' },
  {
    name: 'collapse',
    type: '{ open, label, onToggle }',
    description:
      'Folds the figures and the comments under the heading, which keeps the count: a chevron at the far end, and the whole heading is the target. The column gives it out while the review is a draft, and folds it once posted or kept back. Absent, always out.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins. Not the padding or the hairline that closes the band.' },
]

export function ReviewResultCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="ReviewResultCard" uses={usesOf('reviewresultcard')} onOpen={onOpen}>
        What Claude found in a colleague’s pull request: the verdict, the figures, then one row per
        comment. The draft first, then what went out.
      </EntryHeader>

      <EntrySection
        title="Drafted, then posted or kept"
        note="The draft is there when Claude asks what to post. Once the review is out, each row says whether it was posted, and a posted one opens its comment on GitHub. Nothing is chosen here: that happens in the chat."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-[440px]">
          <Specimen label="draft, before the question">
            <ReviewResultCard {...REVIEW_DRAFT} />
          </Specimen>
          <Specimen label="posted, 3 of 4">
            <ReviewResultCard {...REVIEW_POSTED} />
          </Specimen>
          <Specimen label="approved, no comment">
            <ReviewResultCard {...REVIEW_APPROVED} />
          </Specimen>
          <Specimen label="the author pushed: who answered each posted comment">
            <ReviewResultCard {...REVIEW_PUSHED} />
          </Specimen>
          <Specimen label="nothing posted">
            <ReviewResultCard {...REVIEW_NOT_POSTED} />
          </Specimen>
          <Specimen label="no confidence score, a comment on the whole PR">
            <ReviewResultCard {...REVIEW_NO_SCORE} />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="Folded once out"
        note="Posted or kept back, the card folds on its heading: the count still says how many went out. A press on the heading brings the figures and the comments back, at any moment, the draft included."
      >
        <Stage theme={theme} className="flex flex-col gap-5 max-w-[440px]">
          <Specimen label="posted, folded: press the heading">
            <ReviewResultCard
              {...REVIEW_POSTED}
              collapse={{ open, label: open ? 'Fold' : 'Unfold', onToggle: () => setOpen(!open) }}
            />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { ReviewResultCard } from '@ds/desktop'

<ReviewResultCard
  title={t('agentInfo.reviewer.claude.title')}
  value={t('agentInfo.reviewer.claude.value.posted', { posted: 3, total: 4 })}
  tone="green"
  verdict={{ value: t('agentInfo.reviewer.claude.verdict.changes'), note: sent, tone: 'orange' }}
  requirements={{ value: '1 of 3', label: t('agentInfo.reviewer.claude.requirements') }}
  confidence={{ value: '5 / 10', label: t('agentInfo.reviewer.claude.confidence') }}
  comments={[{ id: '1', label: 'To address', tone: 'red', location: 'retry.ts:41', text, posted: { label: 'Posted', url } }]}
  onOpenComment={(url) => window.electronAPI.shell.openExternal(url)}
/>`}</Snippet>
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          In the app it arrives through <code>SidebarAgentReviewerInfo</code>’s <code>review</code> prop,
          built by <code>useReviewerColumn</code>.
        </p>
      </EntrySection>
    </article>
  )
}
