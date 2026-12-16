/**
 * The boards of the reviewer column (#347), as data: one session reading a colleague's pull
 * request, from Reading to Posted, then the same one with a second pull request.
 */
import type { CurrentStepCardProps, PRWatchCardProps, TitleAgentCardProps } from '@ds/desktop'
import { Archive, CheckCircle2, ExternalLink, GitMerge, Github, VSCode } from '@ds/desktop/icons'

const noop = () => undefined

const FIELD = (value: string) => ({
  value,
  placeholder: value,
  editing: false,
  draft: value,
  onDraftChange: noop,
  onStartEditing: noop,
  onSave: noop,
  onCancel: noop,
})

const API: NonNullable<TitleAgentCardProps['repo']> = {
  name: 'magic-api',
  branch: { branch: 'fix/PAY-318-round-vat-once', base: 'main', copy: { label: 'Copy the branch name', onCopy: noop } },
  editor: { icon: VSCode, title: 'Open in VS Code', onClick: noop },
  remote: { icon: Github, title: 'Open on GitHub', onClick: noop },
  remove: { title: 'Remove this repository', onClick: noop },
}

const identity = (repo: TitleAgentCardProps['repo']): TitleAgentCardProps => ({
  repo,
  sessionLabel: 'Review session',
  sessionMeta: 'Opus 5',
  title: FIELD('Round the VAT once, on the total'),
  description: FIELD('Per-line rounding drifts by a cent on long invoices.'),
})

const NAMES = ['Reading', 'Comments', 'Posted']

const step = (index: 1 | 2 | 3): Pick<CurrentStepCardProps, 'label' | 'stepper' | 'doneSteps' | 'moreLabel'> => ({
  label: 'Current step',
  stepper: {
    index,
    total: 3,
    name: NAMES[index - 1],
    subline: `Step ${index} of 3`,
    nextLabel: 'Next',
    nextName: NAMES[index],
    label: `Step ${index} of 3`,
  },
  doneSteps: index > 1 ? NAMES.slice(0, index - 1).join(', ') : undefined,
  moreLabel: index === 1 ? 'then 1 more' : undefined,
})

const READING: CurrentStepCardProps = {
  ...step(1),
  tone: 'accent',
  eyebrow: 'Now',
  title: 'Claude is reviewing paul’s PR',
  body: 'Nothing goes to GitHub without your approval.',
}

const COMMENTS: CurrentStepCardProps = {
  ...step(2),
  tone: 'warning',
  eyebrow: 'Go-ahead needed',
  title: '4 comments ready to go out under your name',
  body: 'To pick some of them or change them, answer in the chat.',
  primary: { label: 'Post the 4 comments', onClick: noop },
  secondary: [{ label: 'Post nothing', onClick: noop }],
}

const POSTED: CurrentStepCardProps = {
  ...step(3),
  tone: 'success',
  eyebrow: 'Done',
  title: 'Changes requested on #527',
  body: 'Run /magic:review again to read the PR once more.',
  primary: { label: 'Close the agent', icon: Archive, onClick: noop },
  secondary: [{ label: 'See on GitHub', icon: ExternalLink, onClick: noop }],
}

const pullRequest = (you: 'pending' | 'changes_requested'): PRWatchCardProps => ({
  title: 'fix(invoices): round the VAT once, on the total',
  meta: ['#527', 'by paul', '6 files'],
  state: 'open',
  open: { label: 'View pull request', onOpen: noop },
  body: {
    diff: { additions: 142, deletions: 38 },
    rows: [
      { id: 'ci', icon: CheckCircle2, tone: 'green', label: 'CI', value: '5 checks passed' },
      { id: 'merge', icon: GitMerge, tone: 'green', label: 'Merge', value: 'No conflicts' },
    ],
    reviewers: {
      reviewers: [
        { login: 'ada', name: 'you', verdict: you },
        { login: 'bob', verdict: 'approved' },
      ],
      labels: { approved: 'Approved', changes_requested: 'Changes requested', commented: 'Commented', pending: 'Pending' },
    },
  },
  footer: { label: 'Checked 1 min ago', refresh: { label: 'Refresh', onRefresh: noop } },
})

export interface ReviewerBoard {
  id: string
  title: string
  identity: TitleAgentCardProps
  currentStep: CurrentStepCardProps
  pullRequest: PRWatchCardProps
}

export const REVIEWER_BOARDS: ReviewerBoard[] = [
  { id: 'reading', title: '1 · Reading: nothing to press', identity: identity(API), currentStep: READING, pullRequest: pullRequest('pending') },
  { id: 'comments', title: '2 · Comments: the question, answered here', identity: identity(API), currentStep: COMMENTS, pullRequest: pullRequest('pending') },
  { id: 'posted', title: '3 · Posted', identity: identity(API), currentStep: POSTED, pullRequest: pullRequest('changes_requested') },
  {
    id: 'several',
    title: 'Two PRs: each one’s review in the repository menu',
    identity: identity({
      ...API,
      switcher: {
        label: 'Attached repositories',
        repos: [
          { id: 'api', name: 'magic-api', detail: '#527 · 4 comments to approve', alert: 'orange' },
          { id: 'web', name: 'magic-web', detail: '#318 · Changes requested' },
        ],
        selectedId: 'api',
        onSelect: noop,
      },
    }),
    currentStep: { ...COMMENTS, title: '#527: 4 comments ready to go out under your name' },
    pullRequest: pullRequest('pending'),
  },
]
