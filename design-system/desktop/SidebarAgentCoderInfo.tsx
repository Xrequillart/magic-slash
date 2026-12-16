import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { ChangesCard, type ChangesCardProps } from './ChangesCard'
import { CommitsCard } from './CommitsCard'
import { ContextAgentCard, type ContextAgentCardProps } from './ContextAgentCard'
import { CurrentStepCard, type CurrentStepCardProps } from './CurrentStepCard'
import type { FoldedFooterProps } from './FoldedFooter'
import { PlanCard, type PlanCardProps } from './PlanCard'
import { PRWatchCard, type PRWatchCardProps } from './PRWatchCard'
import { RepositoryCard, type RepositoryCardProps } from './RepositoryCard'
import { ReviewCommentsSection, type ReviewCommentsSectionProps } from './ReviewCommentsSection'
import { RepositorySelector, type RepositorySelectorProps } from './RepositorySelector'
import { RunningScripts, type RunningScriptsProps } from './RunningScripts'
import { SetupChecklistCard, type SetupChecklistCardProps } from './SetupChecklistCard'
import type { StageId } from './stage'
import { StartAgentCard, type StartAgentCardProps } from './StartAgentCard'
import type { StepStatusItem } from './StepStatusList'
import { COLUMN_GROUND } from './plate'
import { TEXT_FACE } from './Text'
import { TicketSummaryCard, type TicketSummaryCardProps } from './TicketSummaryCard'
import { AgentSubject, TitleAgentCard, type TitleAgentCardProps } from './TitleAgentCard'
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
  | 'toVerify'
  | 'pullRequest'
  | 'reviewComments'
  | 'commits'
  | 'summary'

/**
 * WHICH CARDS EACH STEP SHOWS, AND IN WHAT ORDER — the boards', read once and written down.
 *
 * Prep shows the setup checklist (board 1). Plan shows the proposed plan (board 2). Code shows
 * the plan again, as a to-do, above the changes being made (board 3); an agent whose skills
 * write no plan simply has no plan card. Commit adds what to test before committing, above them.
 * PR leads with the test list, what is left for the person to do, then the pull request and its
 * review comments as soon as there are any (every comment is listed there, never in the card's
 * fold). Committed with no PR open yet (board 6), the commits are a card of their
 * own, under the test list: they are what the PR is about to carry. Once the PR is open they are
 * the PR card's business. Review keeps PR's order: whatever the verdict, the comments are
 * read under the pull request they are about. Nothing is folded at the bottom of the column.
 * Merged and Done are the summary.
 *
 * ONE STEP, TWO MOMENTS, on Commit: "Code done" (board 4) is the test list and the changes,
 * "Commit in progress" (board 5) is the commits being written and the test list. The bar has
 * one Commit segment for both, so the step cannot tell them apart: the caller says which with
 * `contentOverride` (#395).
 *
 * A card listed here and absent from the props is simply skipped: the stage says what MAY
 * show, the data says what can.
 */
const STAGE_CONTENT: Record<StageId, readonly CoderStageContent[]> = {
  prep: ['setup'],
  plan: ['plan'],
  code: ['plan', 'changes'],
  commit: ['toVerify', 'changes'],
  pr: ['toVerify', 'pullRequest', 'reviewComments', 'commits'],
  review: ['toVerify', 'pullRequest', 'reviewComments'],
  merged: ['summary'],
  done: ['summary'],
}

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
  scripts?: RunningScriptsProps
  /** What the agent has set up before it plans (Prep). */
  setup?: SetupChecklistCardProps
  /** The agent's plan: a proposal on Plan, a to-do on Code. */
  plan?: PlanCardProps
  /**
   * What is still to come after the commits being written ("Push to origin"), drawn under them
   * in the commits card. Read only where that card is drawn, and it is what draws the card
   * before the first commit lands.
   */
  commitsPending?: StepStatusItem[]
  /**
   * The cards to draw instead of the step's own (`STAGE_CONTENT`), in this order: for a moment
   * the step alone cannot say, like "Commit in progress" (`['commits', 'toVerify']`) under the
   * Commit step "Code done" also uses.
   */
  contentOverride?: readonly CoderStageContent[]
  /** "Ticket at a glance" (Merged) or "What was done" (Done). */
  summary?: TicketSummaryCardProps
  /**
   * The commits, read for the commits card the column draws on PR before the pull request is
   * open. NOTHING ELSE IS DRAWN FROM IT: the column has no folded footer any more (usage
   * and the ticket were rows nobody opened), and the type is kept for that one field.
   */
  footer?: FoldedFooterProps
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

/**
 * A card laid as a BAND in the stage-driven column, like the identity header and the step
 * above it: full width, square, on the column's own ground (the chat's), closed by a hairline.
 * `!` because the cards' own radius and ground are their classes too, and two classes for one
 * property are settled by Tailwind's emit order, not by which came last.
 */
const BAND = '!rounded-none !bg-transparent border-b border-line-subtle'

/**
 * THE SCROLL THE TOOLBAR NEEDS to be pinned to the very top. A column that overflows by less
 * than the subject's height runs out of scroll with the toolbar a few pixels short of the top,
 * and a strip of the subject left above it. This is the height to add under the cards so that
 * it gets there; 0 for a column that fits, which must not start to scroll over nothing.
 */
function useToolbarReach() {
  const contentRef = useRef<HTMLDivElement>(null)
  const [reach, setReach] = useState(0)
  useEffect(() => {
    const content = contentRef.current
    const scroller = content?.closest<HTMLElement>('[data-column-scroller]')
    if (!content || !scroller) return
    const measure = () => {
      const subject = content.querySelector('[data-column-toolbar]')?.previousElementSibling
      const overflow = content.offsetHeight - scroller.clientHeight
      // Two more pixels than the sum: the subject's `mb-px`, and one because `overflow` is rounded.
      const missing = subject instanceof HTMLElement ? subject.offsetHeight + 2 - overflow : 0
      setReach(overflow > 0 && missing > 0 ? missing : 0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])
  return { contentRef, reach }
}

/** The stage-driven column's content: see `STAGE_CONTENT`. */
function StageColumn({
  stage = 'code',
  identity,
  currentStep,
  pullRequest,
  reviewComments,
  toVerify,
  changes,
  summary,
  setup,
  plan,
  commitsPending,
  contentOverride,
  footer,
  scripts,
  addRepository,
}: Pick<
  SidebarAgentCoderInfoProps,
  | 'stage'
  | 'currentStep'
  | 'pullRequest'
  | 'reviewComments'
  | 'toVerify'
  | 'changes'
  | 'summary'
  | 'setup'
  | 'plan'
  | 'commitsPending'
  | 'contentOverride'
  | 'footer'
  | 'scripts'
  | 'addRepository'
> & { identity: TitleAgentCardProps }) {
  const { contentRef, reach } = useToolbarReach()
  // UNCOMMITTED CHANGES ARE SHOWN AT EVERY STEP: a step that does not lead with them (PR,
  // Review, Merged…) still lists them last, since files left behind after a commit are work
  // the person has to see. The card draws only with changes (`changes` is undefined at zero).
  const stepContent = contentOverride ?? STAGE_CONTENT[stage]
  const content = stepContent.includes('changes') ? stepContent : [...stepContent, 'changes' as const]
  // The commits are a step card only while the PR is not open yet (committed, board 6; being
  // written, board 5), and only with commits to list or a step still to come after them;
  // otherwise they are not drawn (PR, Review, Merged boards).
  const commitsAsCard =
    content.includes('commits') &&
    !pullRequest &&
    Boolean(footer?.commits) &&
    Boolean(footer?.commits?.content.commits.length || commitsPending?.length)
  // The panel's own fold, when its three words are there.
  const more = footer?.commits?.content.more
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
      case 'pullRequest':
        return pullRequest && <PRWatchCard key={kind} {...pullRequest} className={BAND} />
      case 'reviewComments':
        return reviewComments && <ReviewCommentsSection key={kind} {...reviewComments} className={BAND} />
      case 'commits':
        return commitsAsCard && footer?.commits && (
          <CommitsCard
            key={kind}
            title={footer.commits.content.label}
            note={footer.commits.content.summary}
            commits={footer.commits.content.commits}
            fold={commitsFold}
            pending={commitsPending}
            copiedHash={footer.commits.content.copiedHash}
            onCopyHash={footer.commits.content.onCopyHash}
            open={footer.commits.content.open}
            className={BAND}
          />
        )
      case 'summary':
        return summary && <TicketSummaryCard key={kind} {...summary} className={BAND} />
    }
  }
  return (
    // Every card is a full-width band (see `BAND`): no padding around them, no gap between.
    <div style={{ paddingBottom: reach }}>
    <div ref={contentRef} className="flex flex-col">
      {/* Attaching a repository is the header's: a button on its repository row, not a
          dashed box after the cards. */}
      <TitleAgentCard
        {...identity}
        repo={identity.repo && addRepository ? { ...identity.repo, add: { title: addRepository.label, onClick: addRepository.onClick } } : identity.repo}
      />
      {/* Under the row whose menu launches them, so a server started there answers there. */}
      {scripts && scripts.scripts.length > 0 && (
        <RunningScripts {...scripts} className="px-4 py-3 border-b border-line-subtle" />
      )}
      {currentStep && <CurrentStepCard {...currentStep} />}
      {content.map(card)}
      {/* NO FOOTER: nothing is folded at the bottom of this column. Usage, the ticket and the
          commits were rows nobody opened; the test list is a step card on Review. */}
    </div>
    </div>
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
  contentOverride,
  footer,
  scripts,
  className = '',
}: SidebarAgentCoderInfoProps) {
  const empty =
    !identity && !start && !usage && !ticket && !toVerify?.items.length && !repositories?.length && !addRepository

  return (
    <>
    <div
      className={`${COLUMN_GROUND} flex flex-col h-full relative overflow-hidden ${
        animate ? 'transition-[width] duration-300 ease-in-out' : ''
      } ${className}`.trim()}
      style={{ width: collapsed ? 0 : width }}
    >
      {/* THE INNER EDGE, as a 1px line laid OVER the column rather than a border on it: a
          border would eat into the box whose child is pinned at the full width below, and
          cut 1px off its right side. Absolute and inside `overflow-hidden`, it folds away
          with the width instead of jumping in or out at either end of the transition.
          `z-30`: over the header's toolbar, which is pinned at `z-20`. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-30 w-px bg-line-subtle" />
      {/* Pinned at the full width so nothing inside reflows while the box above it
          collapses. See the note on the two boxes. */}
      <div className={`flex flex-col h-full ${TEXT_FACE}`} style={{ width }}>
        <div data-column-scroller="" className="flex-1 min-h-0 overflow-y-auto overscroll-none">
          {identity ? (
            <StageColumn
              stage={stage}
              identity={identity}
              currentStep={currentStep}
              pullRequest={pullRequest}
              reviewComments={reviewComments}
              toVerify={toVerify}
              changes={changes}
              summary={summary}
              setup={setup}
              plan={plan}
              commitsPending={commitsPending}
              contentOverride={contentOverride}
              footer={footer}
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
              {toVerify && <ToVerifyCard {...toVerify} />}
              {/* `space-y-3` and not the column's own `space-y-4`: the repository cards are
                  one subject stacked, not four peers, and they read as a group at one rung
                  tighter than the gap between the regions above them. */}
              {repositories && repositories.length > 0 && (
                /* `space-y-3` and not the column's own `space-y-4`: the repository cards are
                   one subject stacked, not four peers, and they read as a group at one rung
                   tighter than the gap between the regions above them. */
                <div className="space-y-3">
                  {repositories.map(({ id, ...repo }) => (
                    <RepositoryCard key={id} {...repo} />
                  ))}
                </div>
              )}
              {addRepository && <AddRepositoryBox {...addRepository} />}

            </div>
          )}
        </div>
      </div>
    </div>
    {/* OUTSIDE THE COLUMN'S BOX, and outside the empty branch: a dialog is not column
        content. It renders nothing here anyway — it portals — but declared inside the
        scroll region it would vanish with the cards the day the column had none. */}
    {repositorySelector && <RepositorySelector {...repositorySelector} />}
    </>
  )
}
