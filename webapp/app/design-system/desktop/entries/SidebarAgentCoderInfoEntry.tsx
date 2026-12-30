'use client'

import { Card, SidebarAgentCoderInfo, Text, type SidebarStart, type TitleAgentCardProps } from '@ds/desktop'
import { Github, Globe, Lightbulb, ListTodo, Play, TicketPlus, VSCode } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { BOARDS, TO_VERIFY_LABELS, type StageBoard } from './stageBoards'

const PROPS: PropRow[] = [
  {
    name: 'width',
    type: 'number',
    required: true,
    description:
      'The column’s width in pixels, from the caller. The difference from Sidebar: the left column is a fixed 230px by decree, this one is derived — the app takes a share of the viewport, floored and capped, and widens it again for a planning agent whose spec needs the room.',
  },
  {
    name: 'collapsed',
    type: 'boolean',
    fallback: 'false',
    description: 'Folded away: it slides shut by its own width rather than unmounting, so the scroll position survives.',
  },
  {
    name: 'animate',
    type: 'boolean',
    fallback: 'false',
    description:
      'Whether a width change animates. A prop because the column cannot tell the two kinds of width change apart, and they want opposite things: folding open or shut is a move and should be seen, while a width that changed because the window was resized is not a move — easing into it lags the window edge the reader is dragging.',
  },
  { name: 'emptyLabel', type: 'string', description: 'Nothing is selected. Drawn alone, when every slot is empty.' },
  {
    name: 'usage',
    type: 'ContextAgentCardProps',
    description:
      'What the agent is spending — context, cost, model. The card’s own arguments, so there is no third vocabulary to learn and nothing to fall out of date: a prop added to ContextAgentCard arrives here for free.',
  },
  {
    name: 'ticket',
    type: 'TitleAgentCardProps',
    description: 'What it is working on — the ticket badge, the status picker, the two editable fields. TitleAgentCard’s own arguments.',
  },
  {
    name: 'toReview',
    type: 'ToReviewCardProps',
    description: 'What to read again before the pull request: the agent’s own choices and its fragile points. ToReviewCard’s own arguments.',
  },
  {
    name: 'toVerify',
    type: 'ToVerifyCardProps',
    description:
      'What the agent could not verify itself, for you to test by hand. ToVerifyCard’s own arguments, drawn right under the ticket, and only when there are items: an empty list draws no card and does not count against the empty line.',
  },
  {
    name: 'repositories',
    type: 'CoderRepository[]',
    description:
      'One per attached repository, in reading order. Each entry is RepositoryCard’s own props plus a key, so there is no second vocabulary here and nothing to fall out of date: a prop added to that card arrives in this list for free.',
  },
  {
    name: 'repositorySelector',
    type: 'RepositorySelectorProps',
    description:
      'The picker the dashed box opens — rendered by this column, because it is this column’s own dialog and not a thing that happens to float next to it. It portals out anyway, which is what used to make the caller render it as a sibling: true of the pixels, false of everything else. Absent while it is shut.',
  },
  {
    name: 'addRepository',
    type: '{ label, onClick, className? }',
    description:
      'Attaches another repository: in the stage-driven column, the last row of the header’s repository menu (a folder-plus button without one); in the older column, the dashed empty slot under the cards. The box is drawn by the column, the words and the click are not — it has no translator and no idea what attaching one means. It used to be a footer slot, which meant three copies of the same rectangle that had already drifted apart. Omit it and there is no box, which is how a planning agent gets a column without one.',
  },
  {
    name: 'identity',
    type: 'TitleAgentCardProps',
    description:
      'The fixed header, TitleAgentCard in its identity form. Given, the column draws the stage-driven arrangement: identity, the current step, the step’s cards. No folded footer. Gap 16, padding 8. Without it, the older column above.',
  },
  { name: 'stage', type: 'StageId', fallback: "'code'", description: 'The session’s step. The column decides which of the cards below it shows, in the boards’ order: Code the changes; Commit the test list and the changes; PR the test list, the pull request and its review comments, or, before the PR is open, the test list and the commits; Review the test list, the pull request and the review comments; Merged and Done the summary.' },
  {
    name: 'start',
    type: 'SidebarStart',
    description:
      'A coder agent with no repository: the agent’s subject, with no toolbar under it, the ways to begin with the command each one writes in the prompt, then every repository, none folded. Read without identity only, and it replaces the older column.',
  },
  { name: 'currentStep', type: 'CurrentStepCardProps', description: 'The step fused with its next action.' },
  { name: 'setup', type: 'SetupChecklistCardProps', description: 'Prep’s setup checklist: what the agent has set up before it plans, each row ticked as the app observes it.' },
  { name: 'plan', type: 'PlanCardProps', description: 'The agent’s plan: a proposal with its strategy on Plan, the same steps as a to-do on Code, above the changes.' },
  { name: 'commitsPending', type: 'StepStatusItem[]', description: 'What is still to come after the commits being written (“Push to origin”), drawn under them in the commits card. It also draws that card before the first commit lands.' },
  { name: 'commitsCollapse', type: 'CardCollapse', description: 'Folds the commits card, drawn at every step above the pull request. The app folds it once that one is open.' },
  { name: 'contentOverride', type: 'CoderStageContent[]', description: 'The cards to draw instead of the step’s own, for a moment the step alone cannot say. It picks the cards only: every step draws them in one order, the test list, the commits, the files changed, the pull request, its comments.' },
  { name: 'pullRequest', type: 'PRWatchCardProps', description: 'The pull request, on PR and Review.' },
  {
    name: 'reviewComments',
    type: 'ReviewCommentsSectionProps',
    description:
      'The review threads as a section of their own, on Review: out of the pull request card’s fold and above it, since on that step the comments are the work. Absent, no section, and the pull request card stands alone.',
  },
  { name: 'changes', type: 'ChangesCardProps', description: 'The uncommitted files, as a card: the count and the total, then one line per file.' },
  { name: 'scripts', type: 'RunningScriptsCardProps', description: 'The commands running on the attached repositories, one card under the repository’s row, at every step.' },
  { name: 'summary', type: 'TicketSummaryCardProps', description: '“Ticket at a glance” on Merged, “What was done” on Done.' },
  { name: 'commits', type: 'CommitCardProps', description: 'The branch’s commits, for the commits card.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins. Not the width, the ground, or the order of the regions.' },
]

const noop = () => undefined

/**
 * A field at rest and going nowhere. `EditableText` is controlled, so a drawing hands it
 * the closed state and handlers that do nothing — the price of using the real component,
 * and a fair one: the pencil and the column it reserves are the app's.
 */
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

const USAGE = {
  contextPercent: 42,
  contextDetail: '84.0k / 200.0k tokens',
  model: 'Opus 5',
  cost: '$1.20',
  duration: '12m 04s',
  onMinimizedChange: noop,
  labels: { context: 'Context', minimize: 'Fold', expand: 'Unfold' },
}

const TICKET = {
  ticket: { children: 'PAY-318', tone: 'jira' as const, title: 'PAY-318', onClick: noop },
  title: FIELD('Round the VAT once, on the total'),
  description: FIELD('Per-line rounding drifts by a cent on long invoices.'),
}

const TO_VERIFY = {
  title: 'To test by you',
  helper: 'The agent could not verify these points. They will be carried into the PR for the reviewer.',
  items: [
    { text: 'Invoices over 50 lines round to the same total as the accounting export', kind: 'Real data', checked: true },
    { text: 'The PDF shows the VAT line once, under the total', kind: 'Visual rendering', checked: false },
  ],
  labels: TO_VERIFY_LABELS,
  onOpen: noop,
}

const REPOSITORIES = [
  {
    id: '/Users/dev/magic-pay',
    header: {
      name: 'magic-pay',
      color: '#F43F5E',
      scripts: { icon: Play, title: 'Run a script', groups: [], onSelect: noop, emptyLabel: 'No scripts' },
      editor: { icon: VSCode, title: 'Open in the editor', onClick: noop },
      remote: { icon: Github, title: 'Open on GitHub', onClick: noop },
      remove: { title: 'Remove this repository', onClick: noop },
    },
    branch: {
      branch: 'feature/pay-318-invoice-vat',
      base: 'main',
      copy: { label: 'Copy branch name', onCopy: noop },
    },
  },
]

/** The code board with its header's name turned into a menu of two repositories. */
const switched = (board: StageBoard): TitleAgentCardProps => ({
  ...board.identity,
  repo: board.identity.repo && {
    ...board.identity.repo,
    switcher: {
      label: 'Repositories of this agent',
      selectedId: '1',
      onSelect: noop,
      repos: [
        { id: '1', name: 'magic-slash', detail: '3 files changed' },
        { id: '2', name: 'magic-slash-docs', color: '#22C55E', detail: 'CI failing on PR #88', alert: 'red' },
      ],
    },
  },
})

const START: SidebarStart = {
  subject: { sessionLabel: 'Code session', title: FIELD('New agent'), ticket: { children: 'Link a ticket to the session', icon: TicketPlus, quiet: true, onClick: () => undefined }, hint: 'Pick where to begin, or write to the agent directly.' },
  actionsTitle: 'Where do we begin?',
  actions: [
    { id: 'start', command: '/magic:start', icon: ListTodo, tone: 'accent', title: 'Start a ticket', description: 'Reads the ticket, creates the branch and proposes a plan', onClick: noop },
    { id: 'plan', command: '/magic:plan', icon: Lightbulb, tone: 'orange', title: 'Start from an idea', description: 'Turns it into a spec, then into tickets', onClick: noop },
    { id: 'global', icon: Globe, tone: 'teal', title: 'Global session', description: 'No ticket and no step, for anything else', onClick: noop },
  ],
  repositoriesTitle: 'Or just a repository',
  repositories: [
    { id: '1', name: 'magic-slash', detail: '~/Documents/magic-slash' },
    { id: '2', name: 'magic-slash-docs', color: '#22C55E', detail: '~/Documents/magic-slash-docs' },
  ],
  onSelectRepository: noop,
  emptyLabel: 'No repositories configured',
}

const CODE_BOARD = BOARDS.find((board) => board.stage === 'code') ?? BOARDS[0]

export function SidebarAgentCoderInfoEntry({
  theme,
  onOpen,
}: {
  theme: DesktopTheme
  onOpen?: (id: string) => void
}) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader
        title="SidebarAgentCoderInfo"
        uses={usesOf('sidebaragentcoderinfo')}
        onOpen={onOpen}
      >
        The right column of a CODER agent, whole — and, like <code>Sidebar</code> opposite
        it, it knows nothing. Everything the app knows about the agent you are looking at:
        what it is spending, what it is on, and the repositories it lands in. A planning
        agent gets <code>SidebarAgentPlannerInfo</code> instead.
      </EntryHeader>

      <EntrySection
        title="The order is the meaning"
        note="It runs from the account down to the work, and the column draws every card itself — the caller hands it data. Named props rather than children, so a caller cannot put the spec above the ticket, the same bargain RepositoryCard strikes one level down. Hand it nothing and it draws the empty line."
      >
        <Stage theme={theme} className="flex gap-6 overflow-x-auto">
          <Specimen label="an agent mid-task">
            <div className="h-[560px]">
              <SidebarAgentCoderInfo
                width={300}
                usage={USAGE}
                ticket={TICKET}
                toVerify={TO_VERIFY}
                repositories={REPOSITORIES}
                addRepository={{ label: 'Add a repository', onClick: noop }}
              />
            </div>
          </Specimen>
          <Specimen label="nothing selected">
            <div className="h-[420px]">
              <SidebarAgentCoderInfo width={220} emptyLabel="No active agent" />
            </div>
          </Specimen>
          <Specimen label="collapsed — it slides shut by its own width">
            <div className="h-[420px]">
              <SidebarAgentCoderInfo width={220} collapsed usage={USAGE} ticket={TICKET} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="Driven by the step: the ten boards"
        note="One coder session on #412, from Prep to Done. The header never moves; the current step and its next action sit under it; the step’s own cards follow, chosen by the column from the stage. The caller hands every piece of data it has, the stage picks."
      >
        <Stage theme={theme} className="flex gap-6 overflow-x-auto">
          {BOARDS.map((board) => (
            <Specimen key={board.id} label={board.title}>
              <div className="h-[1500px]">
                <SidebarAgentCoderInfo
                  width={560}
                  stage={board.stage}
                  identity={board.identity}
                  currentStep={board.currentStep}
                  toVerify={board.toVerify}
                  toReview={board.toReview}
                  changes={board.changes}
                  scripts={board.scripts}
                  pullRequest={board.pullRequest}
                  reviewComments={board.reviewComments}
                  summary={board.summary}
                  setup={board.setup}
                  plan={board.plan}
                  commitsPending={board.commitsPending}
                  commitsCollapse={board.commitsCollapse}
                  contentOverride={board.contentOverride}
                  commits={board.commits}
                />
              </div>
            </Specimen>
          ))}
        </Stage>
      </EntrySection>

      <EntrySection
        title="More than one repository"
        note="The header’s name opens the list of the agent’s repositories, each with where it stands; the branch, the tools, the files and the pull request follow the one picked, and the cross detaches it. A dot on the name says a repository left behind it waits for someone. Attaching one more is the menu’s last row."
      >
        <Stage theme={theme} className="flex gap-6 overflow-x-auto">
          <Specimen label="Code, two repositories">
            <div className="h-[1100px]">
              <SidebarAgentCoderInfo
                width={560}
                stage={CODE_BOARD.stage}
                identity={switched(CODE_BOARD)}
                currentStep={CODE_BOARD.currentStep}
                toVerify={CODE_BOARD.toVerify}
                changes={CODE_BOARD.changes}
                commits={CODE_BOARD.commits}
                addRepository={{ label: 'Add a repository', onClick: noop }}
              />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="No repository yet"
        note="No toolbar, which would have nothing to show: the column says how to begin. A press writes the command in the prompt and sends nothing: most of them want a ticket or an idea after their name."
      >
        <Stage theme={theme} className="flex gap-6 overflow-x-auto">
          <Specimen label="a new agent">
            <div className="h-[560px]">
              <SidebarAgentCoderInfo width={560} start={START} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection
        title="Two nested boxes, both load-bearing"
        note="The outer one animates its width to zero to fold the column away; the inner one is pinned at the full width so the cards do not reflow while that happens — text rewrapping through a 300ms collapse is the thing this arrangement exists to prevent. Sliding shut rather than unmounting also keeps the scroll position for when it comes back."
      >
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          The face is set here too, once, for everything inside — <code>Text</code>’s own.
          The app used to spell it as an inline <code>fontFamily</code> on the scrolling
          container, which was the one place in the renderer that named a font outside the
          design system.
        </p>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { SidebarAgentCoderInfo } from '@ds/desktop'

<SidebarAgentCoderInfo
  width={width}
  collapsed={!isOpen}
  animate={animateWidth}
  emptyLabel={activeTerminal ? undefined : t('agentInfo.noActiveAgent')}
  usage={useUsageCard({ terminalId, usage, minimized, onMinimizedChange })}
  ticket={useTicketCard({ metadata, agentId, taskSelection, identity })}
  toVerify={useToVerifyCard({ terminalId, items: metadata?.toVerify })}
  repositories={paths.map(path => toCoderRepository({ path, gitData, t, … }))}
  addRepository={{ label: t('agentInfo.addRepository'), onClick: openRepoPicker }}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
