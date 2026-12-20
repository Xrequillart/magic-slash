'use client'

import { RepositoryStatusCard, type RepositoryStanding } from '@ds/desktop'
import { GitPullRequest, Github, VSCode } from '@ds/desktop/icons'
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
const commit = (hash: string, subject: string, when: string): RepositoryStanding['lastCommit'] => ({
  commit: { hash, shortHash: hash, subject, relativeDate: when, copyLabel: `Copy ${hash}` },
  copied: false,
  onCopy: noop,
})
const WORKING: RepositoryStanding = {
  tiles: [
    { id: 'c', value: '3 files', caption: '+61 −33 uncommitted', tone: 'orange' },
    { id: 'a', value: '2 commits', caption: 'not on origin yet', tone: 'accent' },
    { id: 'p', value: 'PR #418', caption: 'open', tone: 'green', icon: GitPullRequest, onClick: noop },
  ],
  lastCommit: commit('a3f91c2', 'chore(ci): cache the node modules', '12 min ago'),
}
const CLEAN: RepositoryStanding = {
  tiles: [{ id: 'c', value: 'Clean', caption: 'no change', tone: 'green' }],
  lastCommit: commit('19c5e08', 'feat: draft the export', '2 h ago'),
}

const PROPS: PropRow[] = [
  { name: 'repo', type: 'TitleAgentCardRepo', required: true, description: 'The repository as the identity header takes it: name, colour, branch, tools, the switcher over the session’s other repositories.' },
  {
    name: 'standing',
    type: 'RepositoryStanding',
    required: true,
    description:
      'Where it stands: two or three tiles, and the last commit as one line of the `CommitsCard` timeline, its hash pill copying it. Every string arrives worded.',
  },
  { name: 'className', type: 'string', fallback: "''", description: 'Placement.' },
]

export function RepositoryStatusCardEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RepositoryStatusCard" uses={usesOf('repositorystatuscard')} onOpen={onOpen}>
        The repository as a card, for a session about no ticket. With no step to follow, the
        repository is the subject of the work: what changed, what waits to be pushed, and the last
        commit, drawn as the commits card draws it.
      </EntryHeader>

      <EntrySection
        title="Mid-work"
        note="Two commits ahead of origin, three files uncommitted and a PR open."
      >
        <Stage theme={theme}>
          <div className="w-[560px]">
            <RepositoryStatusCard repo={repo} standing={WORKING} />
          </div>
        </Stage>
      </EntrySection>

      <EntrySection
        title="Clean"
        note="Nothing in flight: one tile, and the last commit."
      >
        <Stage theme={theme}>
          <div className="w-[560px]">
            <RepositoryStatusCard repo={{ ...repo, branch: { branch: 'feature/export', copy: { label: 'Copy', onCopy: noop } } }} standing={CLEAN} />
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
