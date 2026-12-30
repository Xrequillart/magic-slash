import { BranchCard } from './BranchCard'
import { ButtonIcon } from './ButtonIcon'
import { FolderPlus, X } from './icons'
import type { CommitCardCommit } from './CommitCard'
import { CommitRow } from './CommitsCard'
import { RepoSwitcher } from './RepoSwitcher'
import { RepoTile, repoDisplayName } from './RepoTile'
import { SelectIcon } from './SelectIcon'
import { Text } from './Text'
import type { TitleAgentCardRepo } from './TitleAgentCard'
import type { IconComponent } from './types'

/**
 * THE REPOSITORY AS A CARD, for a session that is about no ticket (a global session).
 *
 * A ticket's session has a step to follow, and the repository is the bar the step's cards
 * hang from: its name, its branch, its tools. A global session has no step, and the
 * repository IS the subject of the work: what has changed, what is waiting to be pushed,
 * whether the remote has moved, what was committed last. The bar answered none of that
 * without opening a menu; this card answers all of it at a glance, and carries the two
 * commands that act on it (pull and push) plus the one Claude does better (a new branch,
 * named after the work).
 *
 * IT KNOWS NOTHING, the design system's rule: every count arrives worded, every time
 * arrives phrased, every action arrives as a callback with its own busy state.
 */

export type RepositoryStatusTone = 'orange' | 'accent' | 'green' | 'red' | 'neutral'

const TILE_TONE: Record<RepositoryStatusTone, string> = {
  orange: 'text-orange',
  accent: 'text-accent',
  green: 'text-green',
  red: 'text-red',
  neutral: 'text-ink',
}

export interface RepositoryStatusTile {
  id: string
  /** The figure, worded: "3 files", "2 commits", "PR #418". */
  value: string
  /** What it means, one line: "+61 −33 uncommitted". */
  caption: string
  tone?: RepositoryStatusTone
  icon?: IconComponent
  /** Given, the tile is a button (the PR tile opens the pull request). */
  onClick?: () => void
}

export interface RepositoryStanding {
  /** Two or three figures, side by side. An empty list draws no row. */
  tiles: RepositoryStatusTile[]
  /**
   * The branch's latest commits as the commits card's timeline, newest first: the ones not
   * yet on origin (`pushed: false`, a hollow dot), then the last one origin has (a green
   * dot). Each its message, its age and the hash pill that copies it. Empty while not read.
   */
  commits: RepositoryStandingCommit[]
}

export interface RepositoryStandingCommit {
  commit: CommitCardCommit
  pushed: boolean
  copied: boolean
  onCopy: () => void
}

export interface RepositoryStatusCardProps {
  repo: TitleAgentCardRepo
  standing: RepositoryStanding
  className?: string
}

export function RepositoryStatusCard({ repo, standing, className = '' }: RepositoryStatusCardProps) {
  const { tiles, commits } = standing
  const add = repo.switcher ? undefined : repo.add

  return (
    <div className={`p-4 flex flex-col gap-3.5 border-b border-line-subtle ${className}`.trim()}>
      {/* The name, the menu of the session's other repositories behind it, and the tools. */}
      <div className="flex items-center gap-2 min-w-0">
        {repo.switcher ? (
          <RepoSwitcher {...repo.switcher} add={repo.add} className="min-w-0 max-w-[60%]" />
        ) : (
          <>
            <RepoTile color={repo.color} />
            <span className="text-base font-bold text-ink truncate min-w-0" title={repo.name}>{repoDisplayName(repo.name)}</span>
          </>
        )}
        <span className="flex-1" />
        <div className="flex items-center gap-1 flex-shrink-0">
          {repo.scripts && <SelectIcon {...repo.scripts} tone="purple" size="lg" />}
          {repo.editor && <ButtonIcon icon={repo.editor.icon} title={repo.editor.title} onClick={repo.editor.onClick} tone="vscode" size="lg" />}
          {repo.remote && <ButtonIcon icon={repo.remote.icon} title={repo.remote.title} onClick={repo.remote.onClick} size="lg" />}
          {add && <ButtonIcon icon={FolderPlus} title={add.title} onClick={add.onClick} size="lg" />}
          {repo.remove && <ButtonIcon icon={X} title={repo.remove.title} onClick={repo.remove.onClick} tone="danger" size="lg" />}
        </div>
      </div>

      {/* The branch. */}
      <div className="flex items-center gap-2 min-w-0">
        {repo.branch ? (
          <BranchCard {...repo.branch} size="sm" className="flex-1 min-w-0" />
        ) : (
          <span aria-hidden="true" className={`flex-1 min-w-0 h-8 rounded-xl bg-ink/5 ${repo.branchLoading ? 'animate-pulse' : ''}`} />
        )}
      </div>

      {tiles.length > 0 && (
        <div className="flex gap-2">
          {tiles.map((tile) => <Tile key={tile.id} {...tile} />)}
        </div>
      )}

      {commits.length > 0 && (
        <ol className="list-none m-0 p-0 flex flex-col gap-3">
          {commits.map((row, index) => {
            const next = commits[index + 1]
            return (
              <CommitRow
                key={row.commit.hash}
                commit={row.commit}
                dot={row.pushed ? 'done' : 'pending'}
                thread={next ? (next.pushed ? 'bg-green/40' : 'bg-ink/10') : undefined}
                copied={row.copied}
                onCopy={row.onCopy}
              />
            )
          })}
        </ol>
      )}
    </div>
  )
}

function Tile({ value, caption, tone = 'neutral', icon: Glyph, onClick }: RepositoryStatusTile) {
  const body = (
    <>
      <span className={`flex items-center gap-1.5 text-sm font-bold truncate ${TILE_TONE[tone]}`}>
        {Glyph && <Glyph className="w-4 h-4 flex-shrink-0" />}
        {value}
      </span>
      <Text size="xs" tone="secondary" className="truncate">{caption}</Text>
    </>
  )
  const box = 'flex-1 min-w-0 rounded-xl bg-ink/5 px-3 py-2.5 flex flex-col gap-1 text-left'
  return onClick ? (
    <button type="button" onClick={onClick} className={`${box} border-none cursor-pointer transition-colors hover:bg-ink/10`}>{body}</button>
  ) : (
    <div className={box}>{body}</div>
  )
}
