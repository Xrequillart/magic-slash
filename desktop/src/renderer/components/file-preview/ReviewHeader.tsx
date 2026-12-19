import { DRAWER_HEADER, DRAWER_HEADER_TRAILING, DrawerCloseButton } from './FileHeader'
import ChangeCountChip from './ChangeCountChip'
import type { MarkerCounts } from '../../utils/diffMarkers'

interface Props {
  /** The file the review is scrolled to, as its repository path; null with no file. */
  path: string | null
  /** The repository's changes in all, the same count the file list sums. */
  counts: MarkerCounts
  onClose: () => void
}

/**
 * The review's head, over the cards: the file the reader is on, by name with its folder
 * under it, then the repository's count and the close button. The repository itself is
 * named by the file list beside it.
 */
export default function ReviewHeader({ path, counts, onClose }: Props) {
  const cut = path ? path.lastIndexOf('/') : -1
  const name = path ? path.slice(cut + 1) : ''
  const dir = path && cut >= 0 ? path.slice(0, cut) : ''

  return (
    /* The same shell as FileHeader, `electron-no-drag` and all: see `DRAWER_HEADER` for
       why that class is the load-bearing part of it. */
    <div className={DRAWER_HEADER}>
      <div className="flex min-h-8 flex-col justify-center min-w-0">
        <span className="text-[15px] font-medium text-ink truncate" title={path ?? undefined}>{name}</span>
        {dir && <span className="font-mono text-xs text-text-secondary truncate">{dir}</span>}
      </div>
      <div className={DRAWER_HEADER_TRAILING}>
        <ChangeCountChip counts={counts} />
        <DrawerCloseButton onClose={onClose} />
      </div>
    </div>
  )
}
