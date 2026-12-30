'use client'

import { useState } from 'react'
import { ReviewCommentsSection, type ReviewCommentCardProps, type ReviewCommentsTab } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { REVIEW_COMMENTS, REVIEW_THREADS } from './stageBoards'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The heading, “Review comments”. Translated.' },
  { name: 'count', type: 'string', description: 'At the far end of the heading: “3 to handle”. Already counted and pluralised.' },
  { name: 'settled', type: 'boolean', fallback: 'false', description: 'Nothing is left to handle: the heading turns green.' },
  {
    name: 'tabs / activeTab / onSelectTab / tabsLabel',
    type: "{ key: 'toHandle' | 'resolved' | 'general'; label; count? }[] / ReviewCommentsTab / (key) => void / string",
    required: true,
    description: 'The three tabs, through TabStrip. Controlled: the caller filters the threads by the active tab, this section never does.',
  },
  { name: 'threads', type: '(ReviewCommentCardProps & { id: string })[]', required: true, description: 'The active tab’s threads, one ReviewCommentCard each, keyed by id.' },
  { name: 'loading / loadingLabel', type: 'boolean / string', description: 'A read in flight with nothing to show yet: the section is shut, a loader in place of the chevron. The label names the loader.' },
  { name: 'none', type: 'boolean', fallback: 'false', description: 'Read, and nobody commented: the heading alone, no chevron.' },
  { name: 'collapse', type: 'CardCollapse', description: 'Folds everything under the heading. Controlled. Absent, no chevron and the section is always out.' },
  { name: 'empty / emptyHint', type: 'string / string', description: 'What an empty tab says, in an EmptyState, and the quiet line under it. Absent, an empty tab draws nothing.' },
  { name: 'alert', type: 'CardAlert', description: 'The fetch failed. Under the tabs, and the threads already drawn stay.' },
  {
    name: 'codeCopyLabels',
    type: '{ copy: string; copied: string }',
    required: true,
    description: 'The copy button’s words for fenced blocks in the comments, provided to every card through ChatCodeCopyContext.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins and placement, and the column’s band.' },
]

const settled = (thread: ReviewCommentCardProps & { id: string }, id: string) => ({
  ...thread,
  id,
  badge: undefined,
  actions: undefined,
  resolved: true,
})

const BY_TAB: Record<ReviewCommentsTab, (ReviewCommentCardProps & { id: string })[]> = {
  toHandle: REVIEW_THREADS,
  resolved: [
    settled({ ...REVIEW_THREADS[1], location: 'useChecklist.ts:18', excerpt: [{ number: 18, text: '  const [items, setItems] = useState([])', kind: 'add', commented: true }], body: 'Type the state, `useState<ChecklistItem[]>`.', replies: [] }, 'PRRT_resolved_1'),
    settled({ ...REVIEW_THREADS[0], location: 'en.ts:233', excerpt: undefined, body: 'Missing the English key.', replies: [{ id: 'r', author: 'xrequillart', age: '40 min ago', body: 'Added.' }] }, 'PRRT_resolved_2'),
  ],
  general: [
    {
      id: 'IC_general_1',
      author: 'bob',
      age: '1 h ago',
      locationHref: 'https://github.com',
      location: 'Open on GitHub',
      body: 'Nice work overall. Once alice’s points are in, this is good to go for me.',
    },
  ],
}

/** The real thing: the tabs switch the list, and the loading and empty states are a click away. */
function Live({ theme }: { theme: DesktopTheme }) {
  const [tab, setTab] = useState<ReviewCommentsTab>('toHandle')
  const [loading, setLoading] = useState(false)
  const [emptied, setEmptied] = useState(false)
  const [open, setOpen] = useState(true)
  const threads = loading || emptied ? [] : BY_TAB[tab]
  return (
    <Stage theme={theme}>
      <div className="max-w-[520px]">
        <ReviewCommentsSection
          {...REVIEW_COMMENTS}
          activeTab={tab}
          onSelectTab={setTab}
          threads={threads}
          loading={loading}
          loadingLabel="Loading the comments"
          count={loading ? undefined : REVIEW_COMMENTS.count}
          collapse={{ open, label: open ? 'Fold' : 'Unfold', onToggle: () => setOpen((v) => !v) }}
        />
      </div>
      <div className="mt-3 flex gap-3 font-mono text-[10px] text-text-secondary">
        <span>activeTab → {tab}</span>
        <button type="button" className="underline" onClick={() => setLoading((v) => !v)}>
          {loading ? 'stop loading' : 'loading'}
        </button>
        <button type="button" className="underline" onClick={() => setEmptied((v) => !v)}>
          {emptied ? 'refill' : 'empty'}
        </button>
      </div>
    </Stage>
  )
}

export function ReviewCommentsSectionEntry({
  theme,
  onOpen,
}: {
  theme: DesktopTheme
  onOpen?: (id: string) => void
}) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="ReviewCommentsSection" uses={usesOf('reviewcommentssection')} onOpen={onOpen}>
        The review’s comments, out of the pull request card’s fold: the section right
        under it. A heading, three tabs and a list of <code>ReviewCommentCard</code>.
      </EntryHeader>

      <EntrySection
        title="On Review, the comments are the work"
        note="At every other step the threads are one-line rows in a fold of the pull request card. On Review a reader had to open that fold to find out what to do next, so this section stands right under the pull request card."
      >
        <Live theme={theme} />
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          The tabs are <code>TabStrip</code>, the app’s one tab row, rather than a segmented
          control drawn by hand. Which thread is to handle, resolved or general is a reading of
          GitHub’s data, and it is the app’s: the section draws what it is handed.
        </p>
      </EntrySection>

      <EntrySection title="States" note="A first read keeps the section shut, a loader in place of the chevron; a pull request nobody commented is its heading alone; a tab without threads draws an EmptyState; a failed fetch is an alert under the tabs, which does not hide the threads already drawn.">
        <Stage theme={theme} className="flex flex-col gap-4">
          <Specimen label="loading">
            <div className="max-w-[520px]">
              <ReviewCommentsSection {...REVIEW_COMMENTS} count={undefined} threads={[]} loading loadingLabel="Loading the comments" />
            </div>
          </Specimen>
          <Specimen label="no comments">
            <div className="max-w-[520px]">
              <ReviewCommentsSection {...REVIEW_COMMENTS} count="None" threads={[]} none />
            </div>
          </Specimen>
          <Specimen label="an empty tab">
            <div className="max-w-[520px]">
              <ReviewCommentsSection {...REVIEW_COMMENTS} threads={[]} />
            </div>
          </Specimen>
          <Specimen label="a failed fetch">
            <div className="max-w-[520px]">
              <ReviewCommentsSection
                {...REVIEW_COMMENTS}
                threads={REVIEW_THREADS.slice(0, 1)}
                alert={{ message: 'Could not load the review comments', hint: 'GitHub did not answer. The list may be out of date.' }}
              />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { ReviewCommentsSection } from '@ds/desktop'

<ReviewCommentsSection
  title={t('agentInfo.reviewComments.title')}
  count={t('agentInfo.reviewComments.count', { count: toHandle.length })}
  tabs={tabs}
  activeTab={tab}
  onSelectTab={setTab}
  tabsLabel={t('agentInfo.reviewComments.tabs')}
  threads={threadsOf(tab)}
  loading={loading}
  empty={t('agentInfo.reviewComments.empty')}
  codeCopyLabels={{ copy: t('chat.copyCode'), copied: t('chat.copied') }}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
