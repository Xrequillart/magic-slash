'use client'

import { SidebarAgentReviewerInfo } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'
import { REVIEWER_BOARDS } from './reviewerBoards'

const PROPS: PropRow[] = [
  { name: 'width', type: 'number', required: true, description: 'The column’s width in pixels, from the caller, as for the coder’s column.' },
  {
    name: 'collapsed',
    type: 'boolean',
    fallback: 'false',
    description: 'Folded away: it slides shut by its own width rather than unmounting, so the scroll position survives.',
  },
  { name: 'animate', type: 'boolean', fallback: 'false', description: 'Whether a width change animates. Only a fold should.' },
  {
    name: 'identity',
    type: 'TitleAgentCardProps',
    required: true,
    description:
      'The fixed header. The branch in its toolbar is the pull request’s, not the checkout’s: a review never checks the colleague’s branch out. With several pull requests, its repository menu says where each review stands. The title, the description and the card are the ticket’s, read-only. Without a repository, only the subject is drawn.',
  },
  {
    name: 'currentStep',
    type: 'CurrentStepCardProps',
    required: true,
    description: 'Reading, Comments or Posted. The buttons of the second one answer the question the review asks before it posts.',
  },
  {
    name: 'review',
    type: 'ReviewResultCardProps',
    description: 'Claude’s review, right under the step: the draft while Claude asks what to post, then what went out. Absent while Claude reads.',
  },
  {
    name: 'requirements',
    type: 'RequirementsCardProps',
    description: 'What the ticket asks, or what the PR says when there is no ticket, then how the code answers. Absent until the review has read it.',
  },
  { name: 'pullRequest', type: 'PRWatchCardProps', description: 'The pull request being read, its reviewers included: the reader’s own line says “you”.' },
  { name: 'scripts', type: 'RunningScriptsCardProps', description: 'The commands running on the attached repositories.' },
  { name: 'addRepository', type: '{ label, onClick }', description: 'Attaches another repository: the last row of the header’s repository menu.' },
  { name: 'repositorySelector', type: 'RepositorySelectorProps', description: 'The picker that row opens. Absent while it is shut.' },
  { name: 'className', type: 'string', fallback: "''", description: 'Margins. Not the width, the ground, or the order of the regions.' },
]

export function SidebarAgentReviewerInfoEntry({
  theme,
  onOpen,
}: {
  theme: DesktopTheme
  onOpen?: (id: string) => void
}) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="SidebarAgentReviewerInfo" uses={usesOf('sidebaragentreviewerinfo')} onOpen={onOpen}>
        The right column of a REVIEWER agent, whole: who the session is, where its review of a
        colleague’s pull request stands, what was asked of it, and that pull request. No files and no commits: the
        branch is somebody else’s, and the checkout’s own work would pass for its content.
      </EntryHeader>

      <EntrySection
        title="Three steps, then no ticket, then several pull requests"
        note="Nothing is posted on GitHub before the reader says so, so the second step is the one that asks, and the only one whose buttons speak to the agent. The others leave the chat alone."
      >
        <Stage theme={theme} className="flex gap-6 overflow-x-auto">
          {REVIEWER_BOARDS.map((board) => (
            <Specimen key={board.id} label={board.title}>
              <div className="h-[880px]">
                <SidebarAgentReviewerInfo
                  width={440}
                  identity={board.identity}
                  currentStep={board.currentStep}
                  review={board.review}
                  requirements={board.requirements}
                  pullRequest={board.pullRequest}
                />
              </div>
            </Specimen>
          ))}
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { SidebarAgentReviewerInfo } from '@ds/desktop'

<SidebarAgentReviewerInfo
  width={width}
  collapsed={!isOpen}
  animate={animateWidth}
  addRepository={{ label, onClick }}
  repositorySelector={repositorySelector}
  {...reviewerColumn}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
