/**
 * The ten boards of the stage-driven right column (#394), as data — one coder session on
 * ticket #412, walked from Prep to Done. The mockups' French copy, in English.
 *
 * Shared by the entries that draw a piece of the column (`CurrentStepCard`,
 * `TicketSummaryCard`) and by `SidebarAgentCoderInfo`, which draws all of it: one session,
 * so every page shows the same figures.
 */
import type {
  CardCollapse,
  ChangesCardProps,
  CoderStageContent,
  CommitCardProps,
  ContextAgentCardProps,
  CurrentStepCardProps,
  PlanCardProps,
  PRWatchCardProps,
  ReviewCommentCardProps,
  ReviewCommentsSectionProps,
  RunningScriptsCardProps,
  SetupChecklistCardProps,
  StageId,
  StepStatusItem,
  TicketSummaryCardProps,
  TitleAgentCardProps,
  ToReviewCardProps,
  ToVerifyCardProps,
} from '@ds/desktop'
import {
  Archive,
  Bot,
  ClipboardCheck,
  GitCommitHorizontal,
  GitPullRequest,
  CheckCircle2,
  GitMerge,
  Github,
  Loader2,
  MessagesSquare,
  PartyPopper,
  Sparkles,
  TriangleAlert,
  VSCode,
  XCircle,
} from '@ds/desktop/icons'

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


/** The fixed header, with the tracker's own reading of the ticket. */
export function identity(tracker: { label: string; tone?: 'accent' | 'green' | 'purple' }): TitleAgentCardProps {
  return {
    repo: {
      name: 'magic-slash',
      branch: { branch: 'feature/magic-slash-412-test-checklist', base: 'main', copy: { label: 'Copy the branch name', onCopy: noop } },
      editor: { icon: VSCode, title: 'Open in VS Code', onClick: noop },
      remote: { icon: Github, title: 'Open on GitHub', onClick: noop },
      remove: { title: 'Remove this repository', onClick: noop },
    },
    sessionLabel: 'Code session',
    ticket: { children: '#412', tone: 'github', title: 'Open in Tasks', onClick: noop },
    title: FIELD('“To test by you” checklist at the end of /magic:start'),
    description: {
      ...FIELD('Add a “to test by you” checklist to the final summary of /magic:start, mirrored in the column. Each point says what to do and what should happen, and is ticked from the app. A point that does not work goes back to the agent with the reader’s own words, and comes back to test once it is fixed.'),
      foldLabels: { more: 'Show more', less: 'Show less' },
    },
    trackerStatus: tracker,
    linkedTicket: {
      tracker: 'github',
      ticketId: '#412',
      title: '“To test by you” checklist at the end of /magic:start',
      status: { ...tracker, strength: 'soft' },
      assignee: { name: 'Ada Lovelace' },
      onOpen: noop,
    },
  }
}

/** "Step N of 8 · …", "Next", and the step's name: the stepper's strings. */
const step = (index: number, name: string, since: string, nextName?: string) => ({
  index,
  total: 8,
  name,
  subline: `Step ${index} of 8 · ${since}`,
  nextLabel: 'Next',
  nextName,
})

export const SCRIPTS: RunningScriptsCardProps = {
  title: 'Running commands',
  value: '1',
  scripts: [{ id: 'dev', name: 'npm run dev', workspace: 'desktop', state: 'running', status: 'Running', stop: { label: 'Stop', title: 'Stop the script', onStop: noop } }],
}

const COMMITS: CommitCardProps = {
  label: '3 commits',
  summary: 'pushed to origin',
  onCopyHash: noop,
  commits: [
    { hash: 'a3f91c2', shortHash: 'a3f91c2', subject: 'feat(desktop): store the test checklist', relativeDate: '4 min', copyLabel: 'Copy hash' },
    { hash: '7be0d44', shortHash: '7be0d44', subject: 'feat(desktop): draw the checklist card', relativeDate: '9 min', copyLabel: 'Copy hash' },
    { hash: '19c5e08', shortHash: '19c5e08', subject: 'feat(start): list what could not be verified', relativeDate: '14 min', copyLabel: 'Copy hash' },
  ],
}

/** The fold once the pull request is open. */
const FOLDED: CardCollapse = { open: false, label: 'Unfold', onToggle: noop }

const ITEMS = [
  { text: 'The checklist shows in the column at the end of a /magic:start', kind: 'Visual rendering' },
  { text: 'Tick an item, close the app, reopen it: the item is still ticked', kind: 'Cloud sync' },
  { text: 'The same agent opened on a second Mac shows the same ticks', kind: 'Real account, 2 machines' },
  { text: 'Readable in the light “Daylight” theme', kind: 'Visual rendering' },
  { text: 'The list parser still passes its tests', kind: 'Terminal', command: 'npx vitest run desktop/src/main/store/to-verify-file.test.ts' },
]

export const TO_VERIFY_LABELS: ToVerifyCardProps['labels'] = {
  works: 'It works',
  broken: 'It does not work',
  reopen: 'Test it again',
  placeholder: 'What goes wrong?',
  cancel: 'Cancel',
  send: 'Send to Claude',
  fixing: 'Claude is on it, test it again afterwards',
  retest: 'Claude has answered, test it again',
}

export const TO_REVIEW_LABELS: ToReviewCardProps['labels'] = {
  fragile: 'Fragile',
  choice: 'Choice',
  viewCode: 'View the code',
  talk: 'Talk to Claude about it',
  seen: 'Seen',
  unsee: 'Mark as not seen',
  placeholder: 'What do you want to say to Claude?',
  cancel: 'Cancel',
  send: 'Send to Claude',
}

export const TO_REVIEW_ITEMS: ToReviewCardProps['items'] = [
  {
    text: 'Thumbnails depend on macOS',
    kind: 'fragile',
    why: 'The system draws the preview. Nothing shows when macOS does not know the file.',
    file: { path: 'desktop/src/main/ipc/terminal-handlers.ts', label: 'terminal-handlers.ts:110' },
    code: 'nativeImage.createThumbnailFromPath(path, size)',
    seen: false,
  },
  { text: 'No test covers a file deleted after it was sent', kind: 'fragile', seen: false },
  { text: 'Only images, PDFs and videos get a preview', kind: 'choice', why: 'A source file was shown with a video’s icon.', seen: false },
]

export const toVerify = (checked: number): ToVerifyCardProps => ({
  title: 'To test by you',
  helper: 'The agent could not verify these points. They will be carried into the PR for the reviewer.',
  items: ITEMS.map((item, i) => ({ ...item, checked: i < checked })),
  labels: TO_VERIFY_LABELS,
  onOpen: noop,
})

export const CHANGES: ChangesCardProps = {
  title: '3 files changed',
  additions: 142,
  deletions: 38,
  files: [
    { path: 'desktop/src/main/hooks/status-server.ts', name: 'status-server.ts', additions: 64, deletions: 12 },
    { path: 'design-system/desktop/TestChecklist.tsx', name: 'TestChecklist.tsx', additions: 58, deletions: 0 },
    { path: 'design-system/desktop/SidebarAgentCoderInfo.tsx', name: 'SidebarAgentCoderInfo.tsx', additions: 20, deletions: 26 },
  ],
}

const PR_BASE = {
  title: 'feat(desktop): add the “to test by you” checklist',
  open: { label: 'View pull request', onOpen: noop },
  footer: { label: 'Checked 1 min ago', refresh: { label: 'Refresh', onRefresh: noop } },
}

export const PR_CI_RED: PRWatchCardProps = {
  ...PR_BASE,
  meta: ['#418', '9 files'],
  state: 'open',
  body: {
    diff: { additions: 214, deletions: 51 },
    rows: [
      {
        id: 'ci',
        icon: XCircle,
        tone: 'red',
        label: 'CI',
        value: 'Lint fails',
        alert: true,
        checks: {
          open: true,
          entries: [
            { name: 'Lint', state: 'failed', stateLabel: 'Failed', duration: '0:48' },
            { name: 'Test (macos-latest)', state: 'running', stateLabel: 'Queued', duration: 'queued 4:10', queued: true },
            { name: 'Vercel Preview', state: 'running', stateLabel: 'Running', duration: '1:05' },
            { name: 'Typecheck', state: 'passed', stateLabel: 'Passed', duration: '1:12' },
            { name: 'Test (ubuntu-latest)', state: 'passed', stateLabel: 'Passed', duration: '2:31' },
          ],
        },
      },
      { id: 'merge', icon: GitMerge, tone: 'green', label: 'Merge', value: 'No conflicts' },
      { id: 'preview', icon: Loader2, tone: 'blue', spin: true, label: 'Preview', value: 'Deploying' },
    ],
  },
}

export const PR_REVIEW: PRWatchCardProps = {
  ...PR_BASE,
  meta: ['#418', '9 files'],
  state: 'open',
  body: {
    diff: { additions: 214, deletions: 51 },
    rows: [
      { id: 'ci', icon: CheckCircle2, tone: 'green', label: 'CI', value: '5 checks passed' },
      { id: 'merge', icon: GitMerge, tone: 'green', label: 'Merge', value: 'No conflicts' },
      { id: 'feedback', icon: MessagesSquare, tone: 'orange', label: 'Feedback', value: '3 to address', alert: true },
    ],
    reviewers: {
      reviewers: [
        { login: 'alice', verdict: 'changes_requested' },
        { login: 'bob', verdict: 'approved' },
        { login: 'claire', verdict: 'pending' },
      ],
      labels: { approved: 'Approved', changes_requested: 'Changes requested', commented: 'Commented', pending: 'Pending' },
    },
  },
}

/**
 * Board 8's comments: alice's three threads, the first one blocking, the second answered by
 * bob. Shared with the `ReviewCommentsSection` and `ReviewCommentCard` entries.
 */
export const REVIEW_THREADS: (ReviewCommentCardProps & { id: string })[] = [
  {
    id: 'PRRT_checklist_label',
    author: 'alice',
    age: '2 h ago',
    badge: { label: 'Blocking', tone: 'red' },
    location: 'TestChecklist.tsx:42',
    locationHref: 'https://github.com',
    excerpt: [
      { number: 41, text: '  <li key={item.id}>', kind: 'add' },
      { number: 42, text: '    <label>{item.text}</label>', kind: 'add', commented: true },
      { number: 43, text: '    <input type="checkbox" checked={item.done} />', kind: 'add' },
    ],
    body: 'The label needs the right `htmlFor`, otherwise clicking the text does not tick the box.',
    actions: {
      fix: { label: 'Fix with the agent', onClick: noop },
      reply: { label: 'Reply', onClick: noop },
      resolve: { label: 'Resolve', onClick: noop },
    },
  },
  {
    id: 'PRRT_checklist_length',
    author: 'alice',
    age: '2 h ago',
    location: 'status-server.ts:810',
    locationHref: 'https://github.com',
    excerpt: [
      { number: 809, text: '  const items = JSON.parse(body)', kind: 'add' },
      { number: 810, text: '  metadata.checklist = items', kind: 'add', commented: true },
      { number: 811, text: '  save(terminalId, metadata)', kind: 'context' },
    ],
    body: 'Check the length of the list before storing it: a skill stuck in a loop can send anything.',
    replies: [{ id: 'bob-1', author: 'bob', age: '1 h ago', body: '+1, a cap at 20 items is enough.' }],
    actions: {
      fix: { label: 'Fix with the agent', onClick: noop },
      reply: { label: 'Reply', onClick: noop },
      resolve: { label: 'Resolve', onClick: noop },
    },
  },
  {
    id: 'PRRT_checklist_copy',
    author: 'alice',
    age: '2 h ago',
    location: 'fr.ts:233',
    locationHref: 'https://github.com',
    excerpt: [{ number: 233, text: "  'checklist.title': 'À tester par toi',", kind: 'add', commented: true }],
    body: '“À tester par toi” or “À tester par vous”? The rest of the app says *tu*, I think.',
    actions: {
      fix: { label: 'Fix with the agent', onClick: noop },
      reply: { label: 'Reply', onClick: noop },
      resolve: { label: 'Resolve', onClick: noop },
    },
  },
]

/** Board 8's section: the three threads still to handle, under the three tabs. */
export const REVIEW_COMMENTS: ReviewCommentsSectionProps = {
  title: 'Review comments',
  count: '3 to handle',
  tabs: [
    { key: 'toHandle', label: 'To handle', count: 3 },
    { key: 'resolved', label: 'Resolved', count: 2 },
    { key: 'general', label: 'General', count: 1 },
  ],
  activeTab: 'toHandle',
  onSelectTab: noop,
  tabsLabel: 'Review comment lists',
  threads: REVIEW_THREADS,
  empty: 'Nothing to handle',
  emptyHint: 'New review comments will show up here.',
  codeCopyLabels: { copy: 'Copy', copied: 'Copied' },
}

/** Board 1's checklist: what the agent has set up before it plans. */
export const SETUP: SetupChecklistCardProps = {
  title: 'Setup',
  items: [
    { label: 'Ticket #412 read', state: 'done' },
    { label: 'Assigned to Ada Lovelace, moved to In Progress', state: 'done' },
    { label: 'Repository chosen: magic-slash', state: 'done' },
    { label: 'Worktree and branch created', state: 'done' },
    { label: 'Code analysis and plan', state: 'running' },
  ],
}

const PLAN_STEPS = [
  { title: 'Read the PR status and data', files: 'main/github-graphql.ts' },
  { title: 'Store the checklist in the metadata', files: 'main/hooks/status-server.ts' },
  { title: 'Wire the checklist to the local server', files: 'renderer/hooks' },
  { title: 'Draw the card in the design system', files: 'design-system/desktop' },
  { title: 'Tests and FR / EN copy', files: 'i18n, vitest' },
]

/** Board 2's plan, waiting for the go-ahead. */
export const PLAN_PROPOSAL: PlanCardProps = {
  variant: 'proposal',
  title: 'Proposed plan',
  count: '5 steps',
  steps: PLAN_STEPS,
  strategy: 'Strategy: 2 sub-agents in parallel',
  reach: 'About 9 files touched',
}

/** Board 3's plan, as a to-do: two steps done, the third under way. */
export const PLAN_TODO: PlanCardProps = {
  variant: 'todo',
  title: 'The plan',
  steps: PLAN_STEPS.map((step, index) => ({ ...step, state: index < 2 ? 'done' : index === 2 ? 'running' : 'pending' })),
}

/** Board 5: the step still to come once the commits are written. */
export const PUSH_PENDING: StepStatusItem[] = [{ label: 'Push to origin', state: 'pending', detail: 'Next' }]

/** One board: the step, the current-step card, and what the column draws for it. */
export interface StageBoard {
  id: string
  title: string
  stage: StageId
  identity: TitleAgentCardProps
  currentStep: CurrentStepCardProps
  toVerify?: ToVerifyCardProps
  toReview?: ToReviewCardProps
  changes?: ChangesCardProps
  pullRequest?: PRWatchCardProps
  reviewComments?: ReviewCommentsSectionProps
  summary?: TicketSummaryCardProps
  setup?: SetupChecklistCardProps
  plan?: PlanCardProps
  commitsPending?: StepStatusItem[]
  commitsCollapse?: CardCollapse
  contentOverride?: readonly CoderStageContent[]
  scripts?: RunningScriptsCardProps
  commits?: CommitCardProps
}

const IN_PROGRESS = { label: 'In Progress' }
const IN_REVIEW = { label: 'In Review' }

export const BRIEF: TicketSummaryCardProps = {
  variant: 'brief',
  title: 'Ticket at a glance',
  stats: [
    { value: '3 h 40', caption: 'from start to merge' },
    { value: '1 round', caption: 'of review' },
    { value: '+231 -55', caption: '10 files, 5 commits', mono: true },
    { value: '4 of 4', caption: 'points tested by you' },
  ],
  lines: [
    { text: '#418 merged by bob into main', kind: 'merge' },
    { text: 'Approved by alice and bob' },
    { text: 'CI green at merge' },
  ],
}

export const RECAP: TicketSummaryCardProps = {
  variant: 'recap',
  title: 'What was done',
  lines: [
    { text: '#412 moved to Done' },
    { text: '#418 merged into main by bob' },
    { text: 'Branch feature/magic-slash-412 deleted' },
    { text: 'Worktree cleaned up' },
  ],
  stats: [
    { value: '3 h 52', caption: 'in total' },
    { value: '5', caption: 'commits' },
    { value: '4 of 4', caption: 'tested' },
  ],
}

export const BOARDS: StageBoard[] = [
  {
    id: 'prep',
    title: '1 · Prep: the agent prepares the ground',
    stage: 'prep',
    identity: identity(IN_PROGRESS),
    currentStep: {
      label: 'Current step',
      stepper: step(1, 'Prep', 'for 40 s', 'Plan'),
      moreLabel: 'then 6 more',
      tone: 'accent',
      icon: Loader2,
      eyebrow: 'Right now',
      title: 'The agent is preparing the ground',
      body: 'It reads the ticket and sets up the worktree. The plan comes right after.',
    },
    setup: SETUP,
  },
  {
    id: 'plan',
    title: '2 · Plan proposed: your go-ahead',
    stage: 'plan',
    identity: identity(IN_PROGRESS),
    currentStep: {
      label: 'Current step',
      stepper: step(2, 'Plan', 'waiting for 2 min', 'Code'),
      doneSteps: 'Prep',
      moreLabel: 'then 5 more',
      tone: 'warning',
      icon: ClipboardCheck,
      eyebrow: 'Your go-ahead',
      title: 'The plan is waiting for your approval',
      body: 'Reviewed by a sub-agent: 2 remarks folded in. Nothing gets coded before you agree.',
      primary: { label: 'Approve the plan', onClick: noop },
      secondary: [{ label: 'Edit', onClick: noop }],
    },
    plan: PLAN_PROPOSAL,
  },
  {
    id: 'code',
    title: '3 · Code: the agent implements',
    stage: 'code',
    identity: identity(IN_PROGRESS),
    currentStep: {
      label: 'Current step',
      stepper: step(3, 'Code', 'for 42 min', 'Commit'),
      doneSteps: 'Prep, Plan',
      moreLabel: 'then 4 more',
      tone: 'accent',
      icon: Bot,
      eyebrow: 'Right now',
      title: 'The agent is implementing the plan',
      body: 'Step 3 of 5. Nothing to do on your side for now.',
      progress: 0.4,
    },
    plan: PLAN_TODO,
    changes: CHANGES,
    scripts: SCRIPTS,
    commits: { ...COMMITS, commits: [] },
  },
  {
    id: 'implemented',
    title: '4 · Code done: to test, to commit',
    stage: 'commit',
    identity: identity(IN_PROGRESS),
    currentStep: {
      label: 'Current step',
      stepper: step(4, 'Commit', 'code done 2 min ago', 'PR'),
      doneSteps: 'Prep, Plan, Code',
      moreLabel: 'then 3 more',
      tone: 'accent',
      icon: Sparkles,
      eyebrow: 'Code done',
      title: 'The agent is done. Test what it could not verify, then commit',
      primary: { label: 'Commit', skill: '/magic:commit', icon: GitCommitHorizontal, onClick: noop },
    },
    toReview: { title: 'To read before the PR', progress: '3', items: TO_REVIEW_ITEMS, labels: TO_REVIEW_LABELS, openIndex: 0, onOpen: noop },
    toVerify: toVerify(0),
    changes: { ...CHANGES, title: '3 files changed' },
  },
  {
    id: 'committing',
    title: '5 · Commit in progress',
    stage: 'commit',
    identity: identity(IN_PROGRESS),
    currentStep: {
      label: 'Current step',
      stepper: step(4, 'Commit', 'for 30 s', 'PR'),
      doneSteps: 'Prep, Plan, Code',
      moreLabel: 'then 3 more',
      tone: 'accent',
      icon: GitCommitHorizontal,
      eyebrow: 'Right now',
      title: 'The agent is splitting the work into atomic commits',
      body: '2 commits made so far.',
    },
    toVerify: toVerify(1),
    // The commits being written, under the test list. The push still to come closes them.
    commitsPending: PUSH_PENDING,
    commits: { ...COMMITS, label: '2 commits', summary: undefined, commits: COMMITS.commits.slice(1) },
  },
  {
    id: 'committed',
    title: '6 · Committed: PR to open',
    stage: 'pr',
    identity: identity(IN_PROGRESS),
    currentStep: {
      label: 'Current step',
      stepper: step(5, 'PR', 'committed 5 min ago', 'Review'),
      doneSteps: 'Prep, Plan, Code, Commit',
      moreLabel: 'then 2 more',
      tone: 'accent',
      icon: GitPullRequest,
      eyebrow: 'Next action',
      title: 'Committed and pushed. Finish your tests, then open the PR',
      primary: { label: 'Open the PR', skill: '/magic:pr', icon: GitPullRequest, onClick: noop },
    },
    toVerify: toVerify(1),
    // Committed with no PR yet: the commits come up as a step card, under the test list.
    commits: COMMITS,
  },
  {
    id: 'pr',
    title: '7 · PR open: CI red',
    stage: 'pr',
    identity: identity(IN_REVIEW),
    currentStep: {
      label: 'Current step',
      stepper: step(5, 'PR', 'for 12 min', 'Review'),
      doneSteps: 'Prep, Plan, Code, Commit',
      moreLabel: 'then 2 more',
      tone: 'danger',
      icon: TriangleAlert,
      eyebrow: 'Next action',
      title: 'CI fails on Lint',
      body: '2 ESLint errors in TestChecklist.tsx. The agent can fix them and push again.',
      primary: { label: 'Fix the CI', onClick: noop },
    },
    pullRequest: PR_CI_RED,
    commitsCollapse: FOLDED,
    toVerify: toVerify(2),
    commits: COMMITS,
  },
  {
    id: 'review',
    title: '8 · In review: the comments up front',
    stage: 'review',
    identity: identity(IN_REVIEW),
    currentStep: {
      label: 'Current step',
      stepper: step(6, 'Review', 'for 2 h', 'Merged'),
      doneSteps: 'Prep, Plan, Code, Commit, PR',
      moreLabel: 'then 1 more',
      tone: 'review',
      icon: Bot,
      eyebrow: 'Next action',
      title: '3 review comments to address',
      body: 'alice requests changes. Address them one by one below, or let the agent take them all.',
      primary: { label: 'Address all with the agent', skill: '/magic:resolve', icon: Bot, onClick: noop },
    },
    pullRequest: PR_REVIEW,
    commitsCollapse: FOLDED,
    reviewComments: REVIEW_COMMENTS,
    toVerify: toVerify(4),
    commits: COMMITS,
  },
  {
    id: 'merged',
    title: '9 · Merged: to close out',
    stage: 'merged',
    identity: identity(IN_REVIEW),
    currentStep: {
      label: 'Current step',
      stepper: step(7, 'Merged', 'merged 3 min ago', 'Done'),
      doneSteps: 'Prep, Plan, Code, Commit, PR, Review',
      tone: 'merged',
      icon: Archive,
      eyebrow: 'Next action',
      title: 'The PR is merged. All that is left is closing the ticket',
      body: 'Move #412 to Done, delete the branch and the worktree.',
      primary: { label: 'Close out', skill: '/magic:done', icon: Archive, onClick: noop },
    },
    summary: BRIEF,
    commits: COMMITS,
  },
  {
    id: 'done',
    title: '10 · Done: after /magic:done',
    stage: 'done',
    identity: identity({ label: 'Done', tone: 'green' }),
    currentStep: {
      label: 'Current step',
      stepper: { total: 8, doneTitle: 'All steps are done' },
      tone: 'success',
      icon: PartyPopper,
      eyebrow: 'Done',
      title: '#412 is closed',
      body: 'Ticket moved to Done, branch and worktree deleted. This agent has nothing left to do.',
      primary: { label: 'Close the agent', onClick: noop },
      secondary: [{ label: 'Start #413, next in the epic', onClick: noop }],
    },
    summary: RECAP,
  },
]
