import type { ComponentProps } from 'react'
import type { CardCollapse } from './CardHeading'
import { ChangesCard, type ChangesCardProps } from './ChangesCard'
import type { CommitCardProps } from './CommitCard'
import { BAND, ColumnBands, ColumnFrame } from './columnFrame'
import { CommitsCard, type CommitsCardProps } from './CommitsCard'
import { ContextAgentCard, type ContextAgentCardProps } from './ContextAgentCard'
import { CurrentStepCard, type CurrentStepCardProps } from './CurrentStepCard'
import { PlanCard, type PlanCardProps } from './PlanCard'
import { PRWatchCard, type PRWatchCardProps } from './PRWatchCard'
import { RepositoryCard, type RepositoryCardProps } from './RepositoryCard'
import { ReviewCommentsSection, type ReviewCommentsSectionProps } from './ReviewCommentsSection'
import { RepositorySelector, type RepositorySelectorProps } from './RepositorySelector'
import { RunningScriptsCard, type RunningScriptsCardProps } from './RunningScriptsCard'
import { SetupChecklistCard, type SetupChecklistCardProps } from './SetupChecklistCard'
import type { StageId } from './stage'
import { StartAgentCard, type StartAgentCardProps } from './StartAgentCard'
import type { StepStatusItem } from './StepStatusList'
import { TicketSummaryCard, type TicketSummaryCardProps } from './TicketSummaryCard'
import { AgentSubject, TitleAgentCard, type TitleAgentCardProps } from './TitleAgentCard'
import { ToReviewCard, type ToReviewCardProps } from './ToReviewCard'
import { ToVerifyCard, type ToVerifyCardProps } from './ToVerifyCard'

/**
 * THE RIGHT COLUMN OF A CODER AGENT, WHOLE — and it still knows nothing.
 *
 * `Sidebar` is the agent list; this is what stands opposite it: everything the app knows
 * about the agent you are looking at. The account's usage, the ticket, a card per attached
 * repository, and a way to attach another — in that order, on the app's own ground, in the
 * app's own face.
 *
 * THERE IS NO SPEC HERE. A planning agent gets `SidebarAgentPlannerInfo` instead, which is
 * a second component rather than a mode of this one: what used to be a `fill` flag and four
 * conditions saying "at `replace` the ticket goes, the repositories go, the add-repository
 * box goes and the spec takes the height" switched off almost everything this column is.
 *
 * IT ARRANGES THE CARDS ITSELF NOW, which is the change that gave it this name. It used
 * to take five `ReactNode` slots and the app built every one of them: `AgentInfoSidebar`
 * knew that usage is a `ContextAgentCard`, that a repository is a `HeaderRepoCard` above
 * a `BranchCard` above an `UnCommittedChangesCard`, and in what order. That is a DESIGN
 * decision living in an app file, where no drawing of this column could reach it — and
 * the showcase site, which draws this column too, had rebuilt the same arrangement by
 * hand and got a different one.
 *
 * SO THE APP HANDS IT DATA AND CALLBACKS, and nothing else. `usage` is a number and a
 * model name, not a card; a repository is a name, a branch, a diff and some commits, not
 * six nested elements. Every string arrives already translated and every number already
 * formatted, because this folder has no translator and no locale — "3.4k of 200k tokens"
 * is the app's sentence, the gauge under it is this column's.
 *
 * WHAT IT STILL TAKES AS NODES is the short list of things that are not drawings at all:
 * the scripts running on a repository, and the pull-request watcher. Those hold effects,
 * poll, and type into a terminal. A component that cannot import the
 * store cannot own them, and pretending otherwise would mean threading forty callbacks
 * through this file to arrive at the same place. They are named slots, so the ORDER is
 * still this column's even where the contents are not.
 *
 * THE ORDER IS THE MEANING, as it is in `RepositoryCard` one rung down: it runs from the
 * account to the work — what you are spending, what you are on, what you are writing, and
 * the repositories it all lands in. Named props rather than `children`, so a caller cannot
 * put the spec above the ticket.
 *
 * TWO NESTED BOXES AND BOTH ARE LOAD-BEARING. The outer one animates its width to zero to
 * fold the column away; the inner one is pinned at the full width so the cards do NOT
 * reflow while that happens — text rewrapping through a 300ms collapse is the thing this
 * arrangement exists to prevent. Sliding shut rather than unmounting also keeps the scroll
 * position for when it comes back.
 *
 * SINCE #394 IT HAS A SECOND ARRANGEMENT, driven by the session's step, and `identity` is
 * what switches to it: a fixed identity header, the current step fused with its next action,
 * the step's own cards, a spacer, and everything else folded at the bottom — the boards'
 * order, gap 16 and padding 8. THE COLUMN DECIDES WHICH CARDS A STEP SHOWS (see
 * `STAGE_CONTENT`): the caller hands every piece of data it has, and the step picks. Without
 * `identity` the older column above is drawn unchanged, for the callers still on it.
 *
 * THE FACE IS SET HERE, once, for everything inside. It is `Text`'s own — the app used to
 * spell it as an inline `fontFamily` on the scrolling container, which was the one place
 * in the renderer that named a font outside the design system.
 */

/**
 * One attached repository, as this column lists it.
 *
 * `RepositoryCard`'S OWN PROPS PLUS A KEY, and nothing else. The card draws its header, its
 * branch row, its diff and its commits itself, so there is no second vocabulary here and
 * nothing to fall out of date: a prop added to that card arrives in this list for free.
 *
 * This used to spell out each of the card's blocks and build them one by one, which put the
 * same four components in two places' "built on" lists — one because it drew them, one
 * because its slots expected them. The card draws them; this column draws the card.
 */
export interface CoderRepository extends RepositoryCardProps {
  /**
   * React's key, and the app's own handle on the row — the checkout path, in practice.
   * NOT the name: the same repository can be attached twice from two clones.
   */
  id: string
}

/** A card the stage-driven column can draw under the current step. */
export type CoderStageContent =
  | 'setup'
  | 'plan'
  | 'changes'
  | 'toReview'
  | 'toVerify'
  | 'pullRequest'
  | 'reviewComments'
  | 'commits'
  | 'summary'

/**
 * WHICH CARDS EACH STEP SHOWS. Their order is not here: it is `CONTENT_ORDER`, the same at
 * every step.
 *
 * Prep shows the setup checklist (board 1), Plan the proposed plan (board 2), Code the plan
 * again as a to-do (board 3); an agent whose skills write no plan simply has no plan card.
 * Commit adds what to test before committing, and keeps it through the commits being written.
 * PR and Review add the pull request and its review comments (every comment is listed there,
 * never in the card's fold). Merged and Done are the summary. THE COMMITS ARE AT EVERY STEP UP
 * TO THE MERGE, saying so when there is none yet; the caller folds them once the pull request
 * is open. THE FILES CHANGED ARE AT EVERY STEP, drawn only when some are left uncommitted.
 *
 * A card listed here and absent from the props is simply skipped: the stage says what MAY
 * show, the data says what can.
 */
const STAGE_CONTENT: Record<StageId, readonly CoderStageContent[]> = {
  prep: ['setup', 'commits', 'changes'],
  plan: ['plan', 'commits', 'changes'],
  code: ['plan', 'commits', 'changes'],
  commit: ['toReview', 'toVerify', 'commits', 'changes'],
  pr: ['toReview', 'toVerify', 'commits', 'changes', 'reviewComments'],
  review: ['toReview', 'toVerify', 'commits', 'changes', 'reviewComments'],
  // No commits once the pull request is merged: the summary says how many there were.
  merged: ['summary', 'changes'],
  done: ['summary', 'changes'],
}

/**
 * ONE ORDER FOR EVERY STEP, under the current step: THE PULL REQUEST FIRST, at every step and in
 * every column, as soon as there is one (like the files changed, no step leaves it out); then what
 * the step is about (setup, plan or summary), then what to read again, the test list, the commits, the files changed, the pull
 * request, and its review comments. A step picks WHICH of these it shows (`STAGE_CONTENT`, or
 * a `contentOverride`); it never reorders them, so a card keeps its place from one step to
 * the next and the commits always sit right above the files they take from.
 */
const CONTENT_ORDER: readonly CoderStageContent[] = [
  'setup',
  'plan',
  'summary',
  'toReview',
  'toVerify',
  'commits',
  'changes',
  'pullRequest',
  'reviewComments',
]

/** The column of an agent with no repository. */
export interface SidebarStart extends StartAgentCardProps {
  subject: ComponentProps<typeof AgentSubject>
}

export interface SidebarAgentCoderInfoProps {
  /**
   * The column's width in pixels.
   *
   * A NUMBER FROM THE CALLER, not a constant of this file's, and that is the difference
   * from `Sidebar`: the left column is a fixed 230px by decree, this one is DERIVED — the
   * app takes a share of the viewport, floored and capped, and widens it again for a
   * planning agent whose spec needs the room. Which share, and where the bounds are, is
   * policy this column has no way to hold.
   */
  width: number
  /** Folded away: it slides shut by its own width rather than unmounting. */
  collapsed?: boolean
  /**
   * Whether a width change animates.
   *
   * A PROP BECAUSE THE COLUMN CANNOT TELL THE TWO KINDS OF WIDTH CHANGE APART, and they
   * want opposite things. Folding open or shut is a MOVE and should be seen: 300ms. A width
   * that changed because the window was resized, or because the agent switched to one that
   * wants a wider column, is not a move — it is where the column simply is now, and easing
   * into it lags the window edge the reader is dragging.
   *
   * So the caller switches it on around a fold and drops it again once the panel has
   * arrived. Only it knows which just happened.
   */
  animate?: boolean
  /** Nothing is selected. Drawn alone, when every region below is empty. */
  emptyLabel?: string
  /** What the agent is spending — context, cost, model. `ContextAgentCard`'s arguments. */
  usage?: ContextAgentCardProps
  /** What it is working on — the ticket, the status, the two fields. `TitleAgentCard`'s. */
  ticket?: TitleAgentCardProps
  /** What the agent could not verify itself, for the person to test. `ToVerifyCard`'s. Drawn only with items. */
  toVerify?: ToVerifyCardProps
  /** What to read again before the pull request, riskiest first. `ToReviewCard`'s. */
  toReview?: ToReviewCardProps
  /** One per attached repository, in the order they should be read. */
  repositories?: CoderRepository[]
  /**
   * Under the cards: the dashed empty slot that attaches another repository.
   *
   * THE BOX IS DRAWN HERE, the words and the click are not. `label` because this column has
   * no translator; `onClick` because it has no idea what attaching one means — the app opens
   * its repository picker, the site's drawings pass a no-op.
   *
   * Omit it and there is no box, which is how a planning agent gets a column without one: it
   * has no branch, no diff and no PR, and attaching a repository is not a planning-time
   * action.
   */
  /**
   * The picker the box below opens — rendered by this column, because it is this column's
   * own dialog and not a thing that happens to float next to it.
   *
   * IT PORTALS OUT anyway, which is what makes the position in this tree free: the caller
   * used to render it as a sibling on the grounds that the portal settled the matter, and
   * that is true of the PIXELS and false of everything else. Where a dialog is declared is
   * where a reader looks for it, and this column is what opens it.
   *
   * Absent while it is shut. The app keeps it mounted a few frames past that so its exit
   * animation has somewhere to play — see `useModalExit`.
   */
  repositorySelector?: RepositorySelectorProps
  addRepository?: {
    label: string
    onClick: () => void
    /**
     * The caller's own STATE on the box — the showcase site dims it while its scroll tour
     * holds another card. Not the dashed rule, the radius or the ink: those are what this
     * slot moved in here to stop having three of.
     */
    className?: string
  }
  /**
   * The session's step. Decides which of the step cards below are drawn, and where the test
   * list goes. Read only with `identity`. Defaults to `code`.
   */
  stage?: StageId
  /**
   * The fixed header: repository, branch, session, ticket. `TitleAgentCard`'s arguments, in
   * its identity form (give it `repo`). GIVEN, the column draws the stage-driven arrangement.
   */
  identity?: TitleAgentCardProps
  /**
   * An agent with no repository yet: its subject, then how to begin (`StartAgentCard`).
   * No toolbar. Read only without `identity`, and it replaces the older column.
   */
  start?: SidebarStart
  /** The current step and its next action. */
  currentStep?: CurrentStepCardProps
  /** The pull request, while there is one (PR and Review). */
  pullRequest?: PRWatchCardProps
  /**
   * The review threads, as a section of their own (Review). Absent, no section: a PR nobody
   * has reviewed yet has nothing to list, and the pull request card stands alone.
   */
  reviewComments?: ReviewCommentsSectionProps
  /** The uncommitted changes (Code and Commit). */
  changes?: ChangesCardProps
  /** The commands running on the attached repositories, under the repository's row at every step. */
  scripts?: RunningScriptsCardProps
  /** What the agent has set up before it plans (Prep). */
  setup?: SetupChecklistCardProps
  /** The agent's plan: a proposal on Plan, a to-do on Code. */
  plan?: PlanCardProps
  /**
   * What is still to come after the commits being written ("Push to origin"), drawn under them
   * in the commits card. Read only where that card is drawn, and never on its own: with no
   * commit yet there is nothing to push, and the card says "No commit yet" instead.
   */
  commitsPending?: StepStatusItem[]
  /** Folds the commits card under its heading. Absent, the list is always out. */
  commitsCollapse?: CardCollapse
  /** What the commits card says before the first commit, as `CommitsCard`'s `empty`. */
  commitsEmpty?: CommitsCardProps['empty']
  /**
   * The cards to draw instead of the step's own (`STAGE_CONTENT`), for a moment the step alone
   * cannot say. It picks the cards only: they are drawn in `CONTENT_ORDER`, like any step's.
   */
  contentOverride?: readonly CoderStageContent[]
  /** "Ticket at a glance" (Merged) or "What was done" (Done). */
  summary?: TicketSummaryCardProps
  /** The branch's commits, for the commits card. */
  commits?: CommitCardProps
  /** Margins. Not the width, the ground, or the order of the regions. */
  className?: string
}

/**
 * The dashed empty slot that attaches another repository, shared by both arrangements.
 *
 * `rounded-xl`, the CARD radius: this box stands exactly where another repository card would,
 * and is the full width of one. The dashed rule stays: it is what says "empty slot", not chrome.
 */
function AddRepositoryBox({ label, onClick, className }: NonNullable<SidebarAgentCoderInfoProps['addRepository']>) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full py-4 text-center border border-dashed border-border/50 rounded-xl hover:border-text-secondary/50 hover:bg-surface transition-colors ${
        className ?? ''
      }`.trim()}
    >
      <div className="text-xs text-text-secondary/50">{label}</div>
    </button>
  )
}

/** The stage-driven column's content: see `STAGE_CONTENT`. */
function StageColumn({
  stage = 'code',
  identity,
  currentStep,
  pullRequest,
  reviewComments,
  toVerify,
  toReview,
  changes,
  summary,
  setup,
  plan,
  commitsPending,
  commitsCollapse,
  commitsEmpty,
  contentOverride,
  commits,
  scripts,
  addRepository,
}: Pick<
  SidebarAgentCoderInfoProps,
  | 'stage'
  | 'currentStep'
  | 'pullRequest'
  | 'reviewComments'
  | 'toVerify'
  | 'toReview'
  | 'changes'
  | 'summary'
  | 'setup'
  | 'plan'
  | 'commitsPending'
  | 'commitsCollapse'
  | 'commitsEmpty'
  | 'contentOverride'
  | 'commits'
  | 'scripts'
  | 'addRepository'
> & { identity: TitleAgentCardProps }) {
  // UNCOMMITTED CHANGES AND THE PULL REQUEST ARE SHOWN AT EVERY STEP, an override included:
  // files left behind after a commit are work the person has to see, and the pull request is
  // where they go to read it. Each draws only with data (`changes` undefined at zero, no
  // `pullRequest` without one). Then every card takes its place in the one order.
  const stepContent = contentOverride ?? STAGE_CONTENT[stage]
  const picked: readonly CoderStageContent[] = [...stepContent, 'changes', 'pullRequest']
  const content = CONTENT_ORDER.filter((kind) => picked.includes(kind))
  // As soon as the branch's commits are read, none or many: at zero it says so, and a push
  // still to come waits for the first commit (`CommitsCard`).
  const commitsAsCard = content.includes('commits') && Boolean(commits)
  // The panel's own fold, when its three words are there.
  const more = commits?.more
  const commitsFold = more?.lessLabel ? { shown: more.shown, label: more.label, lessLabel: more.lessLabel } : undefined
  const card = (kind: CoderStageContent) => {
    switch (kind) {
      case 'setup':
        return setup && <SetupChecklistCard key={kind} {...setup} className={BAND} />
      case 'plan':
        return plan && <PlanCard key={kind} {...plan} className={BAND} />
      case 'changes':
        return changes && <ChangesCard key={kind} {...changes} className={BAND} />
      case 'toVerify':
        return toVerify && toVerify.items.length > 0 && <ToVerifyCard key={kind} {...toVerify} className={BAND} />
      case 'toReview':
        return toReview && toReview.items.length > 0 && <ToReviewCard key={kind} {...toReview} className={BAND} />
      case 'pullRequest':
        return pullRequest && <PRWatchCard key={kind} {...pullRequest} className={BAND} />
      case 'reviewComments':
        return reviewComments && <ReviewCommentsSection key={kind} {...reviewComments} className={BAND} />
      case 'commits':
        return commitsAsCard && commits && (
          <CommitsCard
            key={kind}
            title={commits.label}
            note={commits.summary}
            commits={commits.commits}
            fold={commitsFold}
            pending={commitsPending}
            copiedHash={commits.copiedHash}
            onCopyHash={commits.onCopyHash}
            open={commits.open}
            collapse={commitsCollapse}
            empty={commitsEmpty}
            className={BAND}
          />
        )
      case 'summary':
        return summary && <TicketSummaryCard key={kind} {...summary} className={BAND} />
    }
  }
  return (
    <ColumnBands>
      {/* Attaching a repository is the header's: a button on its repository row, not a
          dashed box after the cards. */}
      <TitleAgentCard
        {...identity}
        repo={identity.repo && addRepository ? { ...identity.repo, add: { title: addRepository.label, onClick: addRepository.onClick } } : identity.repo}
      />
      {/* Under the row whose menu launches them, so a server started there answers there. */}
      {scripts && scripts.scripts.length > 0 && <RunningScriptsCard {...scripts} className={BAND} />}
      {currentStep && <CurrentStepCard {...currentStep} />}
      {content.map(card)}
      {/* NO FOOTER: nothing is folded at the bottom of this column. Usage, the ticket and the
          commits were rows nobody opened; the test list is a step card on Review. */}
    </ColumnBands>
  )
}

/** No repository yet: the subject, then how to begin. No toolbar, which would have nothing to show. */
function StartColumn({ subject, toVerify, ...card }: SidebarStart & Pick<SidebarAgentCoderInfoProps, 'toVerify'>) {
  return (
    <div className="min-h-full flex flex-col">
      <AgentSubject {...subject} />
      {toVerify && toVerify.items.length > 0 && <ToVerifyCard {...toVerify} className={BAND} />}
      <StartAgentCard {...card} />
    </div>
  )
}

export function SidebarAgentCoderInfo({
  width,
  collapsed = false,
  animate = false,
  emptyLabel,
  usage,
  ticket,
  toVerify,
  toReview,
  repositories,
  addRepository,
  repositorySelector,
  stage,
  identity,
  start,
  currentStep,
  pullRequest,
  reviewComments,
  changes,
  summary,
  setup,
  plan,
  commitsPending,
  commitsCollapse,
  commitsEmpty,
  contentOverride,
  commits,
  scripts,
  className = '',
}: SidebarAgentCoderInfoProps) {
  const empty =
    !identity && !start && !usage && !ticket && !toVerify?.items.length && !toReview?.items.length && !repositories?.length && !addRepository

  return (
    <>
    <ColumnFrame width={width} collapsed={collapsed} animate={animate} className={className}>
      {identity ? (
        <StageColumn
          stage={stage}
          identity={identity}
          currentStep={currentStep}
          pullRequest={pullRequest}
          reviewComments={reviewComments}
          toVerify={toVerify}
          toReview={toReview}
          changes={changes}
          summary={summary}
          setup={setup}
          plan={plan}
          commitsPending={commitsPending}
          commitsCollapse={commitsCollapse}
          commitsEmpty={commitsEmpty}
          contentOverride={contentOverride}
          commits={commits}
          scripts={scripts}
          addRepository={addRepository}
        />
      ) : start ? (
        <StartColumn {...start} toVerify={toVerify} />
      ) : empty ? (
        emptyLabel && (
          <div className="px-4 py-8 text-center text-text-secondary text-xs">{emptyLabel}</div>
        )
      ) : (
        /* `space-y-4` and not a flex gap: this column is a plain stack of blocks and
           margins are all it needs. The planner's column, where the spec has to GROW
           into the height left over, is the one that needs a flex column. */
        <div className="px-2 pb-2 space-y-4">
          {usage && <ContextAgentCard {...usage} />}
          {ticket && <TitleAgentCard {...ticket} />}
          {toReview && <ToReviewCard {...toReview} />}
          {toVerify && <ToVerifyCard {...toVerify} />}
          {/* `space-y-3` and not the column's own `space-y-4`: the repository cards are
              one subject stacked, not four peers, and they read as a group at one rung
              tighter than the gap between the regions above them. */}
          {repositories && repositories.length > 0 && (
            <div className="space-y-3">
              {repositories.map(({ id, ...repo }) => (
                <RepositoryCard key={id} {...repo} />
              ))}
            </div>
          )}
          {addRepository && <AddRepositoryBox {...addRepository} />}
        </div>
      )}
    </ColumnFrame>
    {/* OUTSIDE THE COLUMN'S BOX, and outside the empty branch: a dialog is not column
        content. It renders nothing here anyway — it portals — but declared inside the
        scroll region it would vanish with the cards the day the column had none. */}
    {repositorySelector && <RepositorySelector {...repositorySelector} />}
    </>
  )
}
