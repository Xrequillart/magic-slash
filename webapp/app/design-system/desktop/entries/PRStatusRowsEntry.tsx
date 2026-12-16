'use client'

import { PRStatusRows, type PRStatusRowsProps } from '@ds/desktop'
import { AlertTriangle, CheckCircle2, GitMerge, Globe, Loader2, MessagesSquare, XCircle } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'rows', type: 'PRStatusRow[]', required: true, description: 'The questions, in order: CI, the merge, the preview, the feedback. Whichever the app knows about.' },
  { name: 'reviewers', type: '{ reviewers, labels }', description: 'One line each after the questions: the face, the login, and what they said.' },
  { name: 'className', type: 'string', description: 'Margins and placement.' },
]

const ROW_PROPS: PropRow[] = [
  { name: 'id', type: 'string', required: true, description: 'The row’s identity.' },
  { name: 'icon · tone · spin', type: 'IconComponent · PRStatusTone · boolean', required: true, description: 'The mark, its colour, and whether it turns.' },
  { name: 'label · value', type: 'string', required: true, description: 'The question and its answer, already translated.' },
  { name: 'alert', type: 'boolean', description: 'The answer calls for something: it takes the mark’s colour. Otherwise it stays grey.' },
  { name: 'onOpen', type: '() => void', description: 'The row opens something outside the app, as the preview does.' },
  { name: 'checks', type: '{ entries, more?, open }', description: 'What unfolds under the row. open is the resting state; a click overrides it.' },
]

const REVIEWERS: PRStatusRowsProps['reviewers'] = {
  reviewers: [
    { login: 'alice', verdict: 'changes_requested' },
    { login: 'bob', verdict: 'approved' },
    { login: 'claire', verdict: 'pending' },
  ],
  labels: { approved: 'Approved', changes_requested: 'Changes requested', commented: 'Commented', pending: 'Pending' },
}

const PASSED = [
  { name: 'Lint', state: 'passed' as const, duration: '0:48' },
  { name: 'Typecheck', state: 'passed' as const, duration: '1:12' },
]

export function PRStatusRowsEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="PRStatusRows" uses={usesOf('prstatusrows')} onOpen={onOpen}>
        Where a pull request stands, one line per question, then one per reviewer. Every line
        has the same three places: a mark, a name, and the answer at the end.
      </EntryHeader>

      <EntrySection
        title="Colour means something to do"
        note="An answer that is fine stays grey and its mark alone is green. Red and orange are kept for what is broken and what waits on the reader. The checks are unfolded while the run moves or fails, and folded once it is green."
      >
        <Stage theme={theme} className="grid gap-5 md:grid-cols-2">
          <Specimen label="in review">
            <PRStatusRows
              rows={[
                { id: 'ci', icon: CheckCircle2, tone: 'green', label: 'CI', value: '2 checks passed', checks: { entries: PASSED, open: false } },
                { id: 'merge', icon: GitMerge, tone: 'green', label: 'Merge', value: 'No conflicts' },
                { id: 'preview', icon: Globe, tone: 'neutral', label: 'Preview', onOpen: () => {} },
                { id: 'feedback', icon: MessagesSquare, tone: 'orange', label: 'Feedback', value: '3 to address', alert: true },
              ]}
              reviewers={REVIEWERS}
            />
          </Specimen>
          <Specimen label="red, with conflicts">
            <PRStatusRows
              rows={[
                {
                  id: 'ci',
                  icon: XCircle,
                  tone: 'red',
                  label: 'CI',
                  value: 'Build fails',
                  alert: true,
                  checks: {
                    open: true,
                    entries: [
                      { name: 'Build', state: 'failed', duration: '2:03' },
                      { name: 'Test (macos-latest)', state: 'running', queued: true, duration: 'queued 4:10' },
                      ...PASSED,
                    ],
                    more: '+14 not listed',
                  },
                },
                { id: 'merge', icon: AlertTriangle, tone: 'red', label: 'Merge', value: 'Conflicts to resolve', alert: true },
                { id: 'preview', icon: Loader2, tone: 'blue', spin: true, label: 'Preview', value: 'Deploying' },
              ]}
            />
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <PropsTable rows={ROW_PROPS} />
        <Snippet>{`import { PRStatusRows } from '@ds/desktop'

<PRStatusRows
  rows={[{ id: 'merge', icon: GitMerge, tone: 'green', label: 'Merge', value: 'No conflicts' }]}
  reviewers={{ reviewers, labels }}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
