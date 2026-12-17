/**
 * The boards of the reviewer column (#347), as data: one session reading a colleague's pull
 * request, from Reading to Posted, then the author pushing since the review (#406), then the
 * same one without a ticket, then with a second pull request.
 */
import type {
  CurrentStepCardProps,
  PRWatchCardProps,
  RequirementsCardProps,
  ReviewResultCardProps,
  ReviewResultComment,
  TitleAgentCardProps,
} from '@ds/desktop'
import { Archive, CheckCircle2, ExternalLink, Eye, GitMerge, Github, VSCode } from '@ds/desktop/icons'

const noop = () => undefined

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
  title: { readOnly: true, value: 'Round the VAT once, on the total' },
  description: { readOnly: true, value: 'Per-line rounding drifts by a cent on long invoices.' },
  linkedTicket: {
    tracker: 'jira',
    ticketId: 'PAY-318',
    title: 'Round the VAT once, on the total',
    status: { label: 'In Review' },
    onOpen: noop,
  },
})

/** No ticket found: the header speaks of the pull request, and there is no card in its place. */
const withoutTicket: TitleAgentCardProps = {
  ...identity(API),
  title: { readOnly: true, value: 'fix(invoices): round the VAT once, on the total' },
  description: { readOnly: true, value: 'PR #527 by paul' },
  linkedTicket: undefined,
}

/** What the ticket asks, before a line of code is read. */
export const ASKED: RequirementsCardProps = {
  title: 'What the ticket asks',
  value: '3',
  markLabels: { pending: 'Not checked yet', implemented: 'Done', partly: 'Partly done', missing: 'Missing', unknown: 'Cannot tell' },
  items: [
    { text: 'The VAT is rounded once, on the total' },
    { text: 'Invoices already sent keep their amount' },
    { text: 'The rounding is logged once per invoice' },
  ],
}

/** The same list once the code has been checked. */
export const CHECKED: RequirementsCardProps = {
  ...ASKED,
  value: '1 of 3',
  items: [
    { ...ASKED.items[0], verdict: 'partly', detail: 'Credit notes still round per line' },
    { ...ASKED.items[1], verdict: 'missing', detail: 'A sent invoice is recomputed when reopened' },
    { ...ASKED.items[2], verdict: 'implemented', detail: 'logger.ts:8' },
  ],
}

/** Without a ticket: what the pull request says of itself. */
export const CLAIMED: RequirementsCardProps = {
  ...ASKED,
  title: 'What the PR says',
  value: '1 of 2',
  items: [
    { text: 'The VAT is rounded once, on the total', verdict: 'implemented', detail: 'totals.ts:38' },
    { text: 'No change for the other taxes', verdict: 'unknown', detail: 'No test confirms it' },
  ],
}

/** Claude's four comments on the PR, most important first, as the draft lists them. */
const COMMENTS_DRAFTED: ReviewResultComment[] = [
  { id: '1', label: 'To address', tone: 'red', location: 'totals.ts:41', text: 'Credit notes still round each line, so a refund can drift by a cent from its invoice.' },
  { id: '2', label: 'To address', tone: 'red', location: 'invoice.ts:58', text: 'Reopening a sent invoice recomputes its total: the amount the customer paid changes.' },
  { id: '3', label: 'Minor · tests', tone: 'yellow', location: 'totals.test.ts:12', text: 'No test covers an invoice of more than a hundred lines, where the drift shows.' },
  { id: '4', label: 'Nit', tone: 'neutral', location: 'logger.ts:12', text: '“tmp” does not say what the variable holds.' },
]

const REVIEW_BASE: Pick<ReviewResultCardProps, 'title' | 'requirements' | 'confidence' | 'onOpenComment'> = {
  title: 'Claude’s review',
  requirements: { value: '1 of 3', label: 'Requirements' },
  confidence: { value: '5 / 10', label: 'Confidence' },
  onOpenComment: noop,
}

/** While Claude asks what to post: the draft, nothing said about posting yet. */
export const REVIEW_DRAFT: ReviewResultCardProps = {
  ...REVIEW_BASE,
  value: '4 comments',
  tone: 'orange',
  verdict: { value: 'Changes requested', note: 'Proposed verdict', tone: 'orange' },
  comments: COMMENTS_DRAFTED,
}

/** Three of the four posted: each row says so, a posted one opens on GitHub. */
export const REVIEW_POSTED: ReviewResultCardProps = {
  ...REVIEW_BASE,
  value: '3 of 4 posted',
  tone: 'green',
  verdict: { value: 'Changes requested', note: 'Sent 1 min ago', tone: 'orange' },
  comments: COMMENTS_DRAFTED.map((comment, index) =>
    index < 3
      ? { ...comment, posted: { label: 'Posted', url: 'https://github.com/' } }
      : { ...comment, posted: { label: 'Not posted' }, muted: true },
  ),
}

/**
 * The author pushed since the review (#406): only what went out is listed, and each posted
 * comment says whether the author answered it.
 */
export const REVIEW_PUSHED: ReviewResultCardProps = {
  ...REVIEW_BASE,
  value: '2 replies out of 3',
  tone: 'green',
  verdict: { value: 'Changes requested', note: 'Sent 2 h ago', tone: 'orange' },
  comments: COMMENTS_DRAFTED.slice(0, 3).map((comment, index) => ({
    ...comment,
    posted: index < 2
      ? { label: 'Reply from paul', url: 'https://github.com/', tone: 'accent' as const }
      : { label: 'No reply', url: 'https://github.com/', tone: 'neutral' as const },
  })),
}

/** Approved without a comment: the figures, and no list. */
export const REVIEW_APPROVED: ReviewResultCardProps = {
  ...REVIEW_BASE,
  value: 'No comment',
  tone: 'green',
  verdict: { value: 'Approved', note: 'Sent 1 min ago', tone: 'green' },
  requirements: { value: '3 of 3', label: 'Requirements' },
  confidence: { value: '9 / 10', label: 'Confidence' },
  comments: [],
}

/** The reader posted nothing: every comment stays readable, stepped back. */
export const REVIEW_NOT_POSTED: ReviewResultCardProps = {
  ...REVIEW_BASE,
  value: '4 comments',
  tone: 'neutral',
  verdict: { value: 'Not posted', note: 'Nothing on GitHub', tone: 'ink' },
  comments: COMMENTS_DRAFTED.map((comment) => ({ ...comment, posted: { label: 'Not posted' }, muted: true })),
}

/** `review.confidenceScore` off: two figures share the strip, no gap. A comment on the whole PR has no place. */
export const REVIEW_NO_SCORE: ReviewResultCardProps = {
  ...REVIEW_DRAFT,
  value: '2 comments',
  confidence: undefined,
  comments: [
    COMMENTS_DRAFTED[0],
    { id: '5', label: 'General comment', tone: 'neutral', text: 'The description does not say how sent invoices are handled.' },
  ],
}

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

const PUSHED: CurrentStepCardProps = {
  ...step(3),
  tone: 'accent',
  eyebrow: 'Next action',
  title: 'paul pushed 2 commits since your review',
  body: 'The author replied to 2 comments out of 3.',
  primary: { label: 'Review again', skill: '/magic:review', icon: Eye, onClick: noop },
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
  /** Absent while Claude reads. */
  review?: ReviewResultCardProps
  requirements: RequirementsCardProps
  pullRequest: PRWatchCardProps
}

export const REVIEWER_BOARDS: ReviewerBoard[] = [
  { id: 'reading', title: '1 · Reading: nothing to press', identity: identity(API), currentStep: READING, requirements: ASKED, pullRequest: pullRequest('pending') },
  { id: 'comments', title: '2 · Comments: the question, answered here', identity: identity(API), currentStep: COMMENTS, review: REVIEW_DRAFT, requirements: CHECKED, pullRequest: pullRequest('pending') },
  { id: 'posted', title: '3 · Posted', identity: identity(API), currentStep: POSTED, review: REVIEW_POSTED, requirements: CHECKED, pullRequest: pullRequest('changes_requested') },
  { id: 'pushed', title: 'The author pushed: review again', identity: identity(API), currentStep: PUSHED, review: REVIEW_PUSHED, requirements: CHECKED, pullRequest: pullRequest('changes_requested') },
  { id: 'noticket', title: 'No ticket: what the PR says of itself', identity: withoutTicket, currentStep: COMMENTS, review: { ...REVIEW_DRAFT, requirements: { value: '1 of 2', label: 'Requirements' } }, requirements: CLAIMED, pullRequest: pullRequest('pending') },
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
    review: REVIEW_DRAFT,
    requirements: CHECKED,
    pullRequest: pullRequest('pending'),
  },
]
