import { Card } from './Card'
import { CardHeading } from './CardHeading'
import { DiffStat } from './DiffStat'
import { FileTypeIcon } from './FileTypeIcon'
import { FilePen } from './icons'
import { RowList, type RowListFold } from './RowList'
import { Text } from './Text'
import type { UnCommittedChangesFile } from './UnCommittedChangesCard'

/**
 * The uncommitted files as a card of the coder's column: the count and the total on one
 * heading, then one line per file: its type's icon, its name with its folder under it.
 *
 * `UnCommittedChangesCard` is the same fact as a small panel INSIDE a repository card; this
 * is the card that stands on its own. The totals are given, not summed: they are git's own.
 */
export interface ChangesCardProps {
  /** The heading, counted and translated: "3 files changed". */
  title: string
  additions: number
  deletions: number
  /** All of them, in order: `fold` decides how many stay out. */
  files: UnCommittedChangesFile[]
  fold?: RowListFold
  /** Opens a file. Absent, the rows are not controls. */
  onOpenFile?: (path: string) => void
  /** Margins and placement, and the column's band. */
  className?: string
}

const LINE = 'w-full min-h-[52px] flex items-center gap-3 px-3 py-2 text-left'

function FileRow({ file, onOpen }: { file: UnCommittedChangesFile; onOpen?: () => void }) {
  // A file at the root has no folder, and no second line.
  const folder = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : ''
  const content = (
    <>
      <FileTypeIcon name={file.path} />
      <span className="min-w-0 flex-1 flex flex-col">
        <Text size="sm" className="truncate">{file.name}</Text>
        {folder && <span className="truncate text-[11px] text-text-secondary">{folder}</span>}
      </span>
      <DiffStat additions={file.additions} deletions={file.deletions} mono />
    </>
  )
  return (
    <li title={file.path}>
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={`${LINE} border-none bg-transparent cursor-pointer hover:bg-ink/5 transition-colors`}
        >
          {content}
        </button>
      ) : (
        <div className={LINE}>{content}</div>
      )}
    </li>
  )
}

export function ChangesCard({ title, additions, deletions, files, fold, onOpenFile, className = '' }: ChangesCardProps) {
  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <CardHeading icon={FilePen} title={title} diff={{ additions, deletions }} />
      {files.length > 0 && (
        <RowList fold={fold}>
          {files.map((file) => (
            <FileRow key={file.path} file={file} onOpen={onOpenFile ? () => onOpenFile(file.path) : undefined} />
          ))}
        </RowList>
      )}
    </Card>
  )
}
