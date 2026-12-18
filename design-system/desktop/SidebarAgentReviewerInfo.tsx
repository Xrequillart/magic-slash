import { BAND, ColumnBands, ColumnFrame } from './columnFrame'
import { CurrentStepCard, type CurrentStepCardProps } from './CurrentStepCard'
import { PRWatchCard, type PRWatchCardProps } from './PRWatchCard'
import { ReviewCommentsSection, type ReviewCommentsSectionProps } from './ReviewCommentsSection'
import { ReviewResultCard, type ReviewResultCardProps } from './ReviewResultCard'
import { RepositorySelector, type RepositorySelectorProps } from './RepositorySelector'
import { RunningScriptsCard, type RunningScriptsCardProps } from './RunningScriptsCard'
import { AgentSubject, TitleAgentCard, type TitleAgentCardProps } from './TitleAgentCard'

/**
 * THE RIGHT COLUMN OF A REVIEWER AGENT: somebody reading a colleague's pull request.
 *
 * A THIRD COLUMN AND NOT A MODE OF THE CODER'S, for the planner's reason. The coder's column is
 * about work that lands: a plan, files, commits, a test list, a PR to bring home. None of it
 * exists here: the branch is somebody else's, and the only thing the session produces is an
 * opinion. A flag that switched all that off would leave three cards and a page of conditions.
 *
 * FIVE CARDS, IN THE ORDER THE READER NEEDS THEM: who the session is (the identity header, its
 * pill saying "Review session", and the ticket under review, read-only), where the review stands
 * and the answer it waits for, what Claude found and what it posted, what the ticket asks and how
 * the code answers it, then the pull request it is about. The column draws one pull request at a time: with several, the
 * header's repository menu says where each review stands and picks the one on screen.
 *
 * NO FILES AND NO COMMITS, even when the checkout has some: they are the reader's own
 * unrelated work, and beside a colleague's PR they would pass for its content.
 */
export interface SidebarAgentReviewerInfoProps {
  /** The column's width in pixels, derived by the caller: see `SidebarAgentCoderInfo`. */
  width: number
  /** Folded away: it slides shut by its own width rather than unmounting. */
  collapsed?: boolean
  /** Whether a width change animates: only a fold should. */
  animate?: boolean
  /**
   * The fixed header. WITHOUT `repo` there is no toolbar, only the subject: a review found
   * before any repository is known still says whose session it is.
   */
  identity: TitleAgentCardProps
  /** The step and its answer. Its stepper counts three. */
  currentStep: CurrentStepCardProps
  /** Claude's review: its draft, then what was posted. Absent while Claude reads. */
  review?: ReviewResultCardProps
  /** The pull request being read. */
  pullRequest?: PRWatchCardProps
  /** The PR's comments, from the Posted step on: the replies to the review, answered or resolved here. */
  reviewComments?: ReviewCommentsSectionProps
  /** The commands running on the attached repositories: launched from the toolbar, stopped here. */
  scripts?: RunningScriptsCardProps
  /** Attach another repository: the last row of the header's repository menu. */
  addRepository?: { label: string; onClick: () => void }
  /** The picker that row opens. Absent while it is shut. */
  repositorySelector?: RepositorySelectorProps
  /** Margins. Not the width, the ground, or the order of the regions. */
  className?: string
}

export function SidebarAgentReviewerInfo({
  width,
  collapsed = false,
  animate = false,
  identity,
  currentStep,
  review,
  pullRequest,
  reviewComments,
  scripts,
  addRepository,
  repositorySelector,
  className = '',
}: SidebarAgentReviewerInfoProps) {
  const { repo, className: _margins, status: _status, ...subject } = identity
  return (
    <>
      <ColumnFrame width={width} collapsed={collapsed} animate={animate} className={className}>
        <ColumnBands>
          {repo ? (
            <TitleAgentCard
              {...identity}
              repo={addRepository ? { ...repo, add: { title: addRepository.label, onClick: addRepository.onClick } } : repo}
            />
          ) : (
            <AgentSubject {...subject} />
          )}
          {scripts && scripts.scripts.length > 0 && <RunningScriptsCard {...scripts} className={BAND} />}
          <CurrentStepCard {...currentStep} />
          {/* The pull request right under the step, in every column: always in the same place. */}
          {pullRequest && <PRWatchCard {...pullRequest} className={BAND} />}
          {reviewComments && <ReviewCommentsSection {...reviewComments} className={BAND} />}
          {review && <ReviewResultCard {...review} />}
        </ColumnBands>
      </ColumnFrame>
      {/* Outside the column's box: a dialog is not column content, and it portals anyway. */}
      {repositorySelector && <RepositorySelector {...repositorySelector} />}
    </>
  )
}
