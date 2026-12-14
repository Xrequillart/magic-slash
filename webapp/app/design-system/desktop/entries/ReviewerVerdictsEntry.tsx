'use client'

import { ReviewerVerdicts, type ReviewerVerdict, type ReviewerVerdictEntry } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  {
    name: 'reviewers',
    type: 'ReviewerVerdictEntry[]',
    required: true,
    description: 'The reviewers, in the order to draw them — the order is the caller’s. None draws nothing.',
  },
  {
    name: 'labels',
    type: 'Record<ReviewerVerdict, string>',
    required: true,
    description:
      'The word for each verdict, already translated — “Changes”, “Approved”, “Pending”. Short: four of these share a 288px row.',
  },
  {
    name: 'className',
    type: 'string',
    fallback: "''",
    description: 'Margins and placement. Not the gap, the avatar size or the pills.',
  },
]

const ENTRY_PROPS: PropRow[] = [
  { name: 'login', type: 'string', required: true, description: 'The GitHub login — the key, the tooltip and the initial when there is no photo.' },
  {
    name: 'avatarUrl',
    type: 'string',
    description:
      'The avatar GitHub reports. Absent, or failing to load, draws the initial — never the default portrait, which would make every reviewer the same stranger.',
  },
  {
    name: 'verdict',
    type: "'approved' | 'changes_requested' | 'commented' | 'pending'",
    required: true,
    description:
      'Their latest word. Approved is green, changes requested yellow — a request to the author, not a broken build — commented blue, pending the neutral capsule with a dashed avatar.',
  },
]

const LABELS: Record<ReviewerVerdict, string> = {
  approved: 'Approved',
  changes_requested: 'Changes',
  commented: 'Commented',
  pending: 'Pending',
}

/** Board 8’s row: one asking for changes, one approving, one not yet answered. */
const BOARD: ReviewerVerdictEntry[] = [
  { login: 'alice', verdict: 'changes_requested' },
  { login: 'bob', verdict: 'approved' },
  { login: 'claire', verdict: 'pending' },
]

const ALL: ReviewerVerdictEntry[] = [
  { login: 'alice', verdict: 'approved' },
  { login: 'bob', verdict: 'changes_requested' },
  { login: 'greptile-apps[bot]', verdict: 'commented' },
  { login: 'dan', verdict: 'pending' },
]

export function ReviewerVerdictsEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="ReviewerVerdicts" uses={usesOf('reviewerverdicts')} onOpen={onOpen}>
        Who has been asked to review a pull request, and what each of them said — a face and a
        word per person. One verdict per person, their latest: the question this row answers
        is “who am I waiting on, and who has already answered”.
      </EntryHeader>

      <EntrySection
        title="Board 8, as drawn"
        note="A 24px avatar — Avatar at md, its initial when there is no photo — and a pill on PR_BADGE’s capsules. Pending keeps its slot: a review asked for and never posted is the one a reader most needs to see, drawn quieter with a dashed outline because nobody has spoken yet."
      >
        <Stage theme={theme} className="flex flex-col gap-3">
          <Specimen label="changes, approved, pending">
            <div className="max-w-[320px] rounded-lg bg-ink/5 p-3">
              <ReviewerVerdicts reviewers={BOARD} labels={LABELS} />
            </div>
          </Specimen>
          <Specimen label="the four verdicts — and the row wraps">
            <div className="max-w-[320px] rounded-lg bg-ink/5 p-3">
              <ReviewerVerdicts reviewers={ALL} labels={LABELS} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="The words are the caller’s"
        note="The colours are the folder’s, so two surfaces listing reviewers cannot disagree about what changes requested looks like. The words need a catalogue, and this folder has none."
      >
        <PropsTable rows={PROPS} />
        <p className="max-w-2xl pt-6 text-xs leading-relaxed text-muted">
          Each entry of <code>reviewers</code>:
        </p>
        <PropsTable rows={ENTRY_PROPS} />
        <Snippet>{`import { ReviewerVerdicts } from '@ds/desktop'

<ReviewerVerdicts
  reviewers={metadata.prReviewerList ?? []}
  labels={{
    approved: t('agentInfo.pr.verdict.approved'),
    changes_requested: t('agentInfo.pr.verdict.changesRequested'),
    commented: t('agentInfo.pr.verdict.commented'),
    pending: t('agentInfo.pr.verdict.pending'),
  }}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
