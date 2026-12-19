import { DiffStat } from './DiffStat'

/**
 * THE FILES OF A REVIEW, as the column beside it: the repository, how many files and
 * lines changed in all, then one row per file. The row the reader is on is lit, and a
 * row takes the review to its file without closing it.
 *
 * A row is the file's name, its folder under it, its git status as a dot and its
 * `DiffStat`. The dot rather than the drawer's old `M` badge: the column is a list to
 * scan, and a colour reads down a column where a letter has to be read row by row.
 */

/** The git statuses the app reports, each with its dot. Anything else draws a neutral one. */
const STATUS_DOT: Record<string, string> = {
  modified: 'bg-yellow',
  added: 'bg-green',
  deleted: 'bg-red',
  renamed: 'bg-accent',
  untracked: 'bg-orange',
}

export interface ReviewFileListItem {
  /** The file's path in the repository: its key, and the row's tooltip. */
  path: string
  status: string
  additions: number
  deletions: number
}

export interface ReviewFileListProps {
  /** The repository's name, the column's title. */
  title: string
  /** Under the title: how many files, worded by the caller. */
  subtitle: string
  files: readonly ReviewFileListItem[]
  /** The file the review is scrolled to, lit in the list. */
  activeIndex: number
  onSelect: (index: number) => void
  className?: string
}

const split = (path: string) => {
  const cut = path.lastIndexOf('/')
  return cut < 0 ? { name: path, dir: '' } : { name: path.slice(cut + 1), dir: path.slice(0, cut) }
}

export function ReviewFileList({ title, subtitle, files, activeIndex, onSelect, className = '' }: ReviewFileListProps) {
  const additions = files.reduce((n, f) => n + f.additions, 0)
  const deletions = files.reduce((n, f) => n + f.deletions, 0)
  return (
    <nav className={`flex min-h-0 flex-col ${className}`.trim()}>
      <div className="flex-shrink-0 px-3 pb-3 pt-1">
        <p className="truncate text-sm font-medium text-ink" title={title}>{title}</p>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-text-secondary">
          <span className="min-w-0 flex-1 truncate">{subtitle}</span>
          <DiffStat additions={additions} deletions={deletions} mono />
        </div>
      </div>
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
        {files.map((file, index) => {
          const { name, dir } = split(file.path)
          const on = index === activeIndex
          return (
            <li key={file.path}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-current={on ? 'true' : undefined}
                title={file.path}
                className={`flex w-full min-w-0 items-center gap-2.5 rounded-xl border-none px-3 py-2 text-left transition-colors cursor-pointer ${on ? 'bg-ink/[0.08]' : 'bg-transparent hover:bg-ink/5'}`}
              >
                <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${STATUS_DOT[file.status] ?? 'bg-text-secondary'}`} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[13px] ${on ? 'font-medium text-ink' : 'text-ink/85'}`}>{name}</span>
                  {dir && <span className="block truncate font-mono text-[11px] text-text-secondary">{dir}</span>}
                </span>
                <DiffStat additions={file.additions} deletions={file.deletions} mono />
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
