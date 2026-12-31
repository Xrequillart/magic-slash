import { FolderGit2 } from './icons'
import { Label } from './Label'
import { Text, TEXT_FACE } from './Text'
import type { IconComponent } from './types'

/**
 * THE TOP OF ONE REPOSITORY'S SETTINGS PAGE: its tile at page-title scale, its name over
 * its folder, and what the list says of it at the far edge.
 *
 * THE SAME FACTS AS THE ROW THIS PAGE WAS OPENED FROM (who it belongs to, the branch
 * checked out, where its tickets go), so a reader who came for one of those has it before
 * opening a section. `RepositoryList` draws them as columns; here they are `Label`s.
 *
 * NO WAY BACK IN IT: that is `RailPage`'s, at the head of the rail.
 *
 * THE TILE is the one the list, the rail and the agent sidebar draw a repository with,
 * its colour at 12% behind a folder, at 40px.
 */
export interface RepoPageHeaderFact {
  /** Stable across renders. */
  id: string
  /** The word on the plate, translated or the source's own. */
  label: string
  icon: IconComponent
  /** The tooltip, for what a truncated name loses. */
  title?: string
}

export interface RepoPageHeaderProps {
  name: string
  /** The mark on the tile. A folder, unless the page is about something else (an account). */
  icon?: IconComponent
  /** The repository's colour, a CSS value (hex: the tile appends its own alpha). */
  color: string
  /** Its folder on this machine. */
  path?: string
  /** Said in the folder's place when this machine has none, already translated. */
  missingPath?: string
  facts?: RepoPageHeaderFact[]
  className?: string
}

export function RepoPageHeader({ name, icon: Mark = FolderGit2, color, path, missingPath, facts = [], className = '' }: RepoPageHeaderProps) {
  return (
    // Wraps: in a narrow window the facts go under the name rather than over it.
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${className}`.trim()}>
      <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
        <span
          className="flex items-center justify-center w-10 h-10 rounded-xl flex-shrink-0"
          style={{ backgroundColor: `${color}1f`, color }}
        >
          <Mark className="w-5 h-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          {/* The one raw heading, and it stays one: `Text` renders a `<span>`, and a
              repository's name is this document's `h1`. The FACE is the design system's:
              `font-sans` resolves to a different family in the webapp. */}
          <h1 className={`${TEXT_FACE} truncate text-xl font-bold text-ink`} title={name}>{name}</h1>
          {path ? (
            <span className="truncate font-mono text-xs text-text-secondary" title={path}>{path}</span>
          ) : (
            missingPath && <Text size="xs" tone="secondary" className="truncate">{missingPath}</Text>
          )}
        </div>
      </div>
      {facts.length > 0 && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {facts.map((fact) => (
            <Label key={fact.id} icon={fact.icon} size="md" title={fact.title ?? fact.label} truncate className="max-w-[14rem]">
              {fact.label}
            </Label>
          ))}
        </div>
      )}
    </div>
  )
}
