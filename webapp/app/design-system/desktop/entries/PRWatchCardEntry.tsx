'use client'

import { useState } from 'react'
import { PRWatchCard, type PRWatchCardProps } from '@ds/desktop'
import { CheckCircle2, Circle, GitMerge, Loader2 } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'title', type: 'string', required: true, description: 'The PR’s own title, or “Pull request #N” before the watcher has read one.' },
  { name: 'state', type: 'PullRequestState', description: 'GitHub’s state when one is known. Nothing at all is a real answer: a card built from the URL alone knows nothing.' },
  { name: 'meta', type: 'readonly string[]', description: '“#418”, “magic-slash”, “by you”: the quiet line, in parts, each already translated.' },
  { name: 'badge · open · footer', type: 'PullRequestCardProps', description: 'Passed straight to PullRequestCard. The footer is dropped on its own while watcherOff is set.' },
  { name: 'watcherOff', type: '{ label, hint, enable: { label, busy?, onEnable } }', description: 'The watcher is switched off: this prompt REPLACES every band below, and carries its own fix.' },
  { name: 'error', type: '{ label, fix }', description: 'Why the watcher is blind, above everything else: a stale verdict is worth less than the reason it is stale.' },
  { name: 'staleLabel', type: 'string', description: '“Last read 5 min ago”: the figures below are a memory.' },
  { name: 'body', type: 'PRWatchCardBody', description: 'Board 7 (variant full: tiles, checks, preview, reviewers) until someone has reviewed, board 8 (compact: one line of facts) from then on. Which one is the app’s call.' },
  { name: 'comments', type: 'PRWatchCardComments', description: 'The comments line and its fold: counts, who spoke, the threads once read, the bulk hand-off, and the unresolved threads from the snapshot.' },
  { name: 'done', type: '{ label, actionLabel, onDone }', description: 'Merged: the one line with a command, closing the ticket out.' },
  { name: 'className', type: 'string', description: 'Margins and width.' },
]

const BASE: Pick<PRWatchCardProps, 'title' | 'meta' | 'open' | 'footer'> = {
  title: 'feat(desktop): redraw the coder column',
  meta: ['#418', 'Xrequillart/magic-slash', 'by you'],
  open: { label: 'View pull request', onOpen: () => {} },
  footer: { label: 'Checked 2 min ago', refresh: { label: 'Refresh', onRefresh: () => {} } },
}

const REVIEWERS = {
  reviewers: [
    { login: 'alice', verdict: 'approved' as const },
    { login: 'bruno', verdict: 'pending' as const },
  ],
  labels: { approved: 'Approved', changes_requested: 'Changes', commented: 'Commented', pending: 'Pending' },
}

const FULL: PRWatchCardProps = {
  ...BASE,
  state: 'open',
  badge: { label: 'Open', tone: 'green' },
  body: {
    variant: 'full',
    tiles: [
      { value: '+412 −96', label: '9 files', mono: true },
      { value: 'None', label: 'Conflicts', tone: 'green' },
      { value: '1 / 2', label: 'Reviews' },
    ],
    checks: {
      title: 'Checks',
      progressLabel: '3 of 4 done',
      checks: [
        { name: 'lint', state: 'passed', stateLabel: 'Passed', duration: '42s' },
        { name: 'test', state: 'passed', stateLabel: 'Passed', duration: '1m 12s' },
        { name: 'typecheck', state: 'passed', stateLabel: 'Passed', duration: '58s' },
        { name: 'build', state: 'running', stateLabel: 'Running', duration: '2m 03s' },
      ],
    },
    preview: { state: 'ready', label: 'Preview', url: 'https://example.vercel.app', onOpen: () => {} },
    reviewers: REVIEWERS,
  },
}

function CompactDemo() {
  const [open, setOpen] = useState(true)
  return (
    <PRWatchCard
      {...BASE}
      meta={['#418', '9 files']}
      state="open"
      badge={{ label: 'Changes requested', tone: 'yellow' }}
      body={{
        variant: 'compact',
        facts: [
          { icon: CheckCircle2, tone: 'green', label: 'CI green, 4 checks' },
          { icon: GitMerge, tone: 'green', label: 'Mergeable' },
        ],
        diff: { additions: 412, deletions: 96 },
        reviewers: {
          ...REVIEWERS,
          reviewers: [{ login: 'alice', verdict: 'changes_requested' }, { login: 'bruno', verdict: 'approved' }],
        },
      }}
      comments={{
        label: 'Comments',
        total: '3 comments',
        unresolved: '1 unresolved',
        open,
        onToggle: () => setOpen(!open),
        tally: [{ label: 'inline', value: 2 }, { label: 'reviews', value: 1 }],
        threads: [
          {
            id: 't1',
            author: 'alice',
            badge: { label: 'Changes requested', tone: 'red' },
            age: '2 h',
            openLabel: 'Open thread',
            onOpen: () => {},
          },
          {
            id: 't2',
            author: 'alice',
            location: 'usePRWatchCard.ts:212',
            state: { icon: Circle, label: 'Open', tone: 'blue' },
            replies: '1 reply',
            age: '2 h',
            openLabel: 'Open thread',
            onOpen: () => {},
          },
        ],
        sendAll: { label: 'Prepare all for the agent', onSend: () => {} },
      }}
    />
  )
}

export function PRWatchCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PRWatchCard" uses={usesOf('prwatchcard')} onOpen={onOpen}>
        The pull request an agent works on, as the sidebar watches it: boards 7 and 8. A pure
        view over data the app composes in <code>usePRWatchCard</code>: the polling, the
        comments read, the clock and the terminal a command is typed into all stay there.
      </EntryHeader>

      <EntrySection
        title="Before and after the first review"
        note="Board 7 while nobody has reviewed: the diff, conflicts and review tally as tiles, every check with its duration, the preview. Board 8 once a review is in: the run folds to one sentence, and the comments fold opens on the threads."
      >
        <Stage theme={theme} className="grid gap-5 md:grid-cols-2">
          <Specimen label="full">
            <PRWatchCard {...FULL} />
          </Specimen>
          <Specimen label="compact, comments open">
            <CompactDemo />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="The states that replace the body"
        note="With the watcher off the prompt replaces everything and the footer goes: a refresh would be a control that cannot do what it says. An error sits above a dated snapshot. Merged leaves one line, with the command that closes the ticket."
      >
        <Stage theme={theme} className="grid gap-5 md:grid-cols-3">
          <Specimen label="watcher off">
            <PRWatchCard
              {...BASE}
              state="open"
              watcherOff={{
                label: 'PR watcher is off',
                hint: 'What is shown is the last snapshot.',
                enable: { label: 'Turn it on', onEnable: () => {} },
              }}
            />
          </Specimen>
          <Specimen label="error, stale">
            <PRWatchCard
              {...BASE}
              state="open"
              error={{ label: 'GitHub rate limit reached', fix: 'It resets within the hour.' }}
              staleLabel="Last read 12 min ago"
              body={{
                variant: 'compact',
                facts: [{ icon: Loader2, tone: 'blue', spin: true, label: 'CI running, 2 of 4' }],
              }}
            />
          </Specimen>
          <Specimen label="merged">
            <PRWatchCard
              {...BASE}
              state="merged"
              badge={{ label: 'Merged', tone: 'purple' }}
              done={{ label: 'Merged', actionLabel: 'Launch /magic:done', onDone: () => {} }}
            />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { PRWatchCard } from '@ds/desktop'

// In the app, every prop comes from one hook:
function PRWatchSlot(props: UsePRWatchCardInput) {
  return <PRWatchCard {...usePRWatchCard(props)} />
}`}</Snippet>
      </EntrySection>
    </article>
  )
}
