'use client'

import { RepositoryStatusCard, type RepositoryStanding } from '@ds/desktop'
import { Download, GitBranchPlus, GitPullRequest, Github, Upload, VSCode } from '@ds/desktop/icons'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const noop = () => undefined
const repo = {
  name: 'acme-checkout-api',
  color: '#06B6D4',
  branch: { branch: 'develop', copy: { label: 'Copy', onCopy: noop } },
  editor: { icon: VSCode, title: 'Open in VS Code', onClick: noop },
  remote: { icon: Github, title: 'Open on GitHub', onClick: noop },
}
const actions = (busy?: string): RepositoryStanding['actions'] => [
  { id: 'pull', label: 'Pull', icon: Download, onClick: noop, busy: busy === 'pull' },
  { id: 'push', label: 'Push', icon: Upload, onClick: noop, busy: busy === 'push' },
  { id: 'branch', label: 'New branch', icon: GitBranchPlus, onClick: noop },
]
const WORKING: RepositoryStanding = {
  sync: { upstream: true, ahead: { count: 2, label: '2 to push' }, behind: { count: 1, title: '1 to pull from origin/develop' } },
  tiles: [
    { id: 'c', value: '3 files', caption: '+61 −33 uncommitted', tone: 'orange' },
    { id: 'a', value: '2 commits', caption: 'not on origin yet', tone: 'accent' },
    { id: 'p', value: 'PR #418', caption: 'open', tone: 'green', icon: GitPullRequest, onClick: noop },
  ],
  lastCommit: { shortHash: 'a3f91c2', subject: 'chore(ci): cache the node modules', when: '12 min ago' },
  actions: actions('push'),
  refresh: { title: 'Re-read origin (git fetch)', onClick: noop },
}
const UNPUBLISHED: RepositoryStanding = {
  sync: { upstream: false, label: 'Not on origin' },
  tiles: [{ id: 'c', value: 'Clean', caption: 'no change', tone: 'green' }],
  lastCommit: { shortHash: '19c5e08', subject: 'feat: draft the export', when: '2 h ago' },
  actions: actions(),
  notice: { text: 'Pull refused: fatal: Not possible to fast-forward, aborting.', tone: 'red' },
}

const PROPS: PropRow[] = [
  { name: 'repo', type: 'TitleAgentCardRepo', required: true, description: 'The repository as the identity header takes it: name, colour, branch, tools, the switcher over the session’s other repositories.' },
  {
    name: 'standing',
    type: 'RepositoryStanding',
    required: true,
    description:
      'Where it stands: the sync against the upstream (or the word for a branch never pushed), two or three tiles, the last commit, the actions with their own busy state, a refresh (a fetch), and the notice under the buttons, git’s own reason on a refusal. Every string arrives worded.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Placement.' },
]

export function RepositoryStatusCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RepositoryStatusCard" uses={usesOf('repositorystatuscard')} onOpen={onOpen}>
        The repository as a card, for a session about no ticket. With no step to follow, the
        repository is the subject of the work: what changed, what waits to be pushed, whether origin
        moved, the last commit, and Pull, Push and New branch.
      </EntryHeader>

      <EntrySection
        title="Mid-work"
        note="Two commits ahead of origin, one behind as of the last fetch, three files uncommitted and a PR open. Push is running: its mark is the spinner, and the button takes no second press."
      >
        <Stage theme={theme}>
          <div className="w-[560px]">
            <RepositoryStatusCard repo={repo} standing={WORKING} />
          </div>
        </Stage>
      </EntrySection>

      <EntrySection
        title="A branch never pushed, and a refused pull"
        note="No upstream: no counts, the word instead, and no tile for commits to push. The notice says what git said."
      >
        <Stage theme={theme}>
          <div className="w-[560px]">
            <RepositoryStatusCard repo={{ ...repo, branch: { branch: 'feature/export', copy: { label: 'Copy', onCopy: noop } } }} standing={UNPUBLISHED} />
          </div>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { TitleAgentCard } from '@ds/desktop'

// A global session: the header draws the card instead of the pinned bar.
<TitleAgentCard {...identity} repo={{ ...repo, standing }} />`}</Snippet>
      </EntrySection>
    </article>
  )
}
