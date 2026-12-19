import type { KeyboardEvent } from 'react'
import { Claude, Github, Jira } from './brand'
import { SkeletonRows } from './skeletonRows'
import { ChevronRight, Folder, FolderGit2, GitBranch } from './icons'

/**
 * THE REPOSITORIES PAGE'S LIST, as a table (board "Dépôts · C"): one line per repository,
 * one column per fact, and a header that names the columns once. `PlanTable`'s arrangement,
 * so the two lists of the window read the same way.
 *
 * WHY A TABLE AND NOT A SECTION PER OWNER, which is what this drew before: the owner is one
 * fact among five, and grouping by it hid the others in a chip on each row. In a column,
 * "which of these is on Jira" or "which one has nobody working in it" is read down a line.
 * The owner is still a column, and the page's scope picker narrows to one.
 *
 * IT KNOWS NOTHING: the heading, the search and the scope picker are the page's own
 * (`SectionHeader` and `FilterBar`, as on the Plans page); every word here arrives
 * translated, and what a row SAYS (the branch, the tracker, the sessions) is worked out by
 * the app.
 */

export interface RepositoryListRow {
  /** What `onSelect` is called with. The repository's name. */
  id: string
  name: string
  /** The repository's colour, on the mark before its name. Absent draws it in the icon grey. */
  color?: string
  /** The local folder, `~` and all. Absent with `missingPath` set. */
  path?: string
  /**
   * NO LOCAL FOLDER BOUND on this machine (a colleague's repository), said in its place,
   * in the warning colour: the row still opens, and the detail page is where it gets one.
   */
  missingPath?: string
  /** Who it belongs to: "Personal", or the organization's name. */
  scope: string
  /** The branch checked out. Absent draws a dash: no folder, or not read yet. */
  branch?: string
  /**
   * Where its tickets live, each drawn as its logo and a word: "GitHub", or the Jira
   * project's key ("WEB", "Jira" when it has none). Both on a repository that has both.
   * Empty or absent draws a dash.
   */
  trackers?: { tracker: 'github' | 'jira'; label: string }[]
  /** How many sessions are working in it: the number, and the same worded for a tooltip. */
  sessions: { count: number; label: string }
}

export interface RepositoryListProps {
  /** The header's words, translated, in the order they are drawn. */
  columns: { repository: string; scope: string; branch: string; tracker: string; sessions: string }
  rows: RepositoryListRow[]
  /** Opens one repository. The whole row is the target. */
  onSelect: (id: string) => void
  /**
   * NO REPOSITORY AT ALL: one dashed box that adds the first one, in place of the table.
   * Checked before `noMatch`.
   */
  empty?: { title: string; hint: string; onAdd: () => void; busy?: boolean }
  /** Repositories exist, but none is left by the search and the scope: one line saying so. */
  noMatch?: string
  /** The configuration is still loading: the header, then placeholder lines. */
  loading?: boolean
  className?: string
}

/**
 * The name as a heading says it, first letter up: `magic-slash` reads "Magic-slash". On
 * screen only: the name stays the key, the search and the route as written.
 */
function capitalize(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** One grid for the header and every line, so the columns line up by construction. */
const GRID = 'grid grid-cols-[minmax(0,1fr)_148px_132px_176px_88px_16px] items-center gap-4 px-4'

export function RepositoryList({ columns, rows, onSelect, empty, noMatch, loading = false, className = '' }: RepositoryListProps) {
  if (empty && !loading) {
    return (
      <button
        type="button"
        onClick={empty.onAdd}
        disabled={empty.busy}
        className={`w-full py-8 text-center border border-dashed border-border/50 rounded-xl hover:border-text-secondary/50 hover:bg-surface transition-colors ${className}`.trim()}
      >
        <Folder className="w-8 h-8 text-icon-muted mx-auto mb-3" />
        <div className="text-sm text-text-secondary/50 mb-1">{empty.title}</div>
        <div className="text-xs text-text-secondary/30">{empty.hint}</div>
      </button>
    )
  }

  return (
    <div role="table" className={`flex flex-col overflow-hidden rounded-xl bg-surface-subtle ${className}`.trim()}>
      <div role="row" className={`${GRID} py-2.5 border-b border-line-subtle`}>
        {[columns.repository, columns.scope, columns.branch, columns.tracker, columns.sessions].map((label) => (
          <span
            key={label}
            role="columnheader"
            className="truncate text-xs font-semibold uppercase tracking-wider text-text-secondary"
          >
            {label}
          </span>
        ))}
        <span aria-hidden />
      </div>

      {loading
        ? <SkeletonRows grid={GRID} count={4} cells={['w-48', 'w-20', 'w-16', 'w-20', 'w-8', null]} />
        : rows.map((row) => <RepositoryLine key={row.id} row={row} onSelect={onSelect} />)}

      {!loading && rows.length === 0 && noMatch && (
        <p className="px-4 py-6 text-center text-sm text-text-secondary/60">{noMatch}</p>
      )}
    </div>
  )
}

function RepositoryLine({ row, onSelect }: { row: RepositoryListRow; onSelect: (id: string) => void }) {
  /** The two keys a `<button>` would have answered, as on `PlanTable`. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect(row.id)
  }
  const fact = 'truncate text-sm font-medium text-text-secondary'

  return (
    <div
      role="row"
      tabIndex={0}
      onClick={() => onSelect(row.id)}
      onKeyDown={onKeyDown}
      className={
        `${GRID} group py-3.5 border-t border-line-subtle first:border-t-0 cursor-pointer transition-colors ` +
        'hover:bg-surface-strong focus:outline-none focus-visible:bg-surface-strong ' +
        'focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent'
      }
    >
      <span role="cell" className="flex min-w-0 items-center gap-3">
        {/* The repository's mark in its colour, as everywhere else a repository is named. */}
        <FolderGit2
          aria-hidden
          className={`h-5 w-5 flex-shrink-0 ${row.color ? '' : 'text-icon'}`}
          style={row.color ? { color: row.color } : undefined}
        />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-base font-medium text-ink">{capitalize(row.name)}</span>
          {row.missingPath ? (
            <span className="truncate text-xs font-medium text-orange">{row.missingPath}</span>
          ) : row.path ? (
            <span className="truncate font-mono text-xs text-text-secondary/60" title={row.path}>{row.path}</span>
          ) : null}
        </span>
      </span>

      <span role="cell" className={fact} title={row.scope}>{row.scope}</span>
      <span role="cell" className="flex min-w-0 items-center gap-1.5" title={row.branch}>
        {row.branch && <GitBranch aria-hidden className="h-4 w-4 flex-shrink-0 text-icon" />}
        <span className={fact}>{row.branch || '–'}</span>
      </span>
      <span role="cell" className="flex min-w-0 items-center gap-3">
        {row.trackers?.length ? row.trackers.map((entry) => (
          <span key={entry.tracker} className="flex min-w-0 items-center gap-1.5" title={entry.label}>
            {entry.tracker === 'jira'
              ? <Jira className="h-4 w-4 flex-shrink-0" />
              : <Github className="h-4 w-4 flex-shrink-0 text-ink" />}
            <span className={fact}>{entry.label}</span>
          </span>
        )) : <span className={fact}>–</span>}
      </span>
      {/* Claude's mark, as on the chat's avatar: a session is a conversation with it. */}
      <span role="cell" className="flex items-center gap-1.5" title={row.sessions.label} aria-label={row.sessions.label}>
        <Claude className={`h-4 w-4 flex-shrink-0 ${row.sessions.count === 0 ? 'opacity-40 grayscale' : ''}`} />
        <span className={`${fact} tabular-nums`}>{row.sessions.count}</span>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 text-icon transition-transform group-hover:translate-x-0.5" />
    </div>
  )
}
