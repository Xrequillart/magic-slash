import { BranchCard } from './BranchCard'
import { Button } from './Button'
import { ButtonIcon } from './ButtonIcon'
import { ArrowDown, ArrowUp, CloudOff, FolderPlus, GitCommitHorizontal, RefreshCw, X } from './icons'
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

export interface RepositoryStatusAction {
  id: string
  label: string
  icon: IconComponent
  onClick: () => void
  /** Running: the button spins and takes no second press. */
  busy?: boolean
  disabled?: boolean
  /** Why it is disabled, or what it will do. */
  title?: string
}

export interface RepositoryStanding {
  /**
   * Against the upstream: the commits a push would send and the ones a pull would bring.
   * Absent while it is not read. `upstream: false` is a branch never pushed, said as such.
   */
  sync?:
    | { upstream: true; ahead: { count: number; label: string }; behind: { count: number; title: string } }
    | { upstream: false; label: string }
  /** Two or three figures, side by side. An empty list draws no row. */
  tiles: RepositoryStatusTile[]
  /** HEAD's commit: the short hash, the subject and when, already phrased. */
  lastCommit?: { shortHash: string; subject: string; when: string }
  /** Pull, Push, New branch. */
  actions: RepositoryStatusAction[]
  /** Re-reads the remote (a fetch). */
  refresh?: { title: string; onClick: () => void; busy?: boolean }
  /** What the last command said, under the buttons: git's own reason on a failure. */
  notice?: { text: string; tone: 'red' | 'green' }
}

export interface RepositoryStatusCardProps {
  repo: TitleAgentCardRepo
  standing: RepositoryStanding
  className?: string
}

export function RepositoryStatusCard({ repo, standing, className = '' }: RepositoryStatusCardProps) {
  const { sync, tiles, lastCommit, actions, refresh, notice } = standing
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

      {/* The branch, and where it stands against origin. */}
      <div className="flex items-center gap-2 min-w-0">
        {repo.branch ? (
          <BranchCard {...repo.branch} className="flex-1 min-w-0" />
        ) : (
          <span aria-hidden="true" className={`flex-1 min-w-0 h-8 rounded-xl bg-ink/5 ${repo.branchLoading ? 'animate-pulse' : ''}`} />
        )}
        {sync?.upstream === true && (
          <>
            <SyncChip icon={ArrowUp} tone={sync.ahead.count > 0 ? 'text-accent' : 'text-text-secondary'} title={sync.ahead.label}>
              {sync.ahead.count > 0 ? sync.ahead.label : '0'}
            </SyncChip>
            <SyncChip icon={ArrowDown} tone={sync.behind.count > 0 ? 'text-orange' : 'text-text-secondary'} title={sync.behind.title}>
              {String(sync.behind.count)}
            </SyncChip>
          </>
        )}
        {sync?.upstream === false && <SyncChip icon={CloudOff} tone="text-text-secondary" title={sync.label}>{sync.label}</SyncChip>}
      </div>

      {tiles.length > 0 && (
        <div className="flex gap-2">
          {tiles.map((tile) => <Tile key={tile.id} {...tile} />)}
        </div>
      )}

      {lastCommit && (
        <div className="flex items-center gap-2 min-w-0 px-1">
          <GitCommitHorizontal className="w-4 h-4 text-icon flex-shrink-0" />
          <span className="font-mono text-xs text-text-secondary flex-shrink-0">{lastCommit.shortHash}</span>
          <Text size="xs" className="truncate flex-1 min-w-0" title={lastCommit.subject}>{lastCommit.subject}</Text>
          <Text size="xs" tone="secondary" className="flex-shrink-0 opacity-60">{lastCommit.when}</Text>
        </div>
      )}

      {(actions.length > 0 || refresh) && (
        <div className="flex items-center gap-2 flex-wrap">
          {actions.map((action) => (
            <Button
              key={action.id}
              size="sm"
              pill
              icon={action.icon}
              onClick={action.onClick}
              disabled={action.disabled}
              busy={action.busy}
              title={action.title}
            >
              {action.label}
            </Button>
          ))}
          <span className="flex-1" />
          {refresh && (
            <span className={refresh.busy ? 'animate-spin' : ''}>
              <ButtonIcon icon={RefreshCw} title={refresh.title} onClick={refresh.onClick} size="md" />
            </span>
          )}
        </div>
      )}

      {notice && (
        <Text size="xs" className={`px-1 ${notice.tone === 'red' ? 'text-red' : 'text-green'}`}>{notice.text}</Text>
      )}
    </div>
  )
}

function SyncChip({ icon: Glyph, tone, title, children }: { icon: IconComponent; tone: string; title: string; children: string }) {
  return (
    <span title={title} className={`flex-shrink-0 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-ink/5 text-xs font-medium tabular-nums ${tone}`}>
      <Glyph className="w-3.5 h-3.5" />
      {children}
    </span>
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
