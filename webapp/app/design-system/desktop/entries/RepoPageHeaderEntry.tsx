'use client'

import { RepoPageHeader } from '@ds/desktop'
import { Building2, GitBranch, Jira } from '@ds/desktop/icons'
import { PROJECT_COLORS } from '@ds/desktop/palette'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'name', type: 'string', required: true, description: 'The repository’s name — the page’s h1.' },
  { name: 'color', type: 'string', required: true, description: 'Its colour, as hex: the tile appends its own 12% alpha behind the folder.' },
  { name: 'path', type: 'string', description: 'Its folder on this machine, in mono under the name.' },
  { name: 'missingPath', type: 'string', description: 'Said in the folder’s place when this machine has none, translated.' },
  { name: 'facts', type: 'RepoPageHeaderFact[]', description: 'What the list says of it: whose it is, the branch checked out, its trackers. Labels at the far edge, under the name in a narrow window.' },
]

export function RepoPageHeaderEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="RepoPageHeader" uses={usesOf('repopageheader')} onOpen={onOpen}>
        The top of one repository’s settings page: its tile at page-title scale, its name over
        its folder, and what the list says of it.
      </EntryHeader>

      <EntrySection
        title="The tile the list draws, at 40px"
        note="The same object the repository list, the rail and the agent sidebar draw a repository with — its colour at 12% behind a folder."
      >
        <Stage theme={theme}>
          <Specimen label="an editable repository">
            <div className="w-full">
              <RepoPageHeader name="checkout-api" color={PROJECT_COLORS[0]} path="~/code/checkout-api" facts={[{ id: 'scope', label: 'Acme', icon: Building2 }, { id: 'branch', label: 'develop', icon: GitBranch }, { id: 'jira', label: 'PER', icon: Jira }]} />
            </div>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`import { RepoPageHeader } from '@ds/desktop'

<RepoPageHeader
  name={repoName}
  color={repoColor}
  path={repo.path}
  facts={[{ id: 'branch', label: branch, icon: GitBranch }]}
/>`}</Snippet>
      </EntrySection>
    </article>
  )
}
