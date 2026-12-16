import type { CSSProperties } from 'react'
import { FolderGit2 } from './icons'
import { Icon } from './Icon'

/** Something waits in this repository: red is broken, orange is to handle. */
export type RepoAlert = 'red' | 'orange'

const DOT: Record<RepoAlert, string> = { red: 'bg-red', orange: 'bg-orange' }

export interface RepoTileProps {
  /** The repository's own hue, any CSS colour. Absent, the tile wears the accent. */
  color?: string
  /** A dot on the corner. */
  alert?: RepoAlert
}

/**
 * The repository's tile: the repository mark (`HeaderRepoCard`'s) on a 15% plate of its own
 * hue, 32px. The hue is the caller's and Tailwind never saw it, so it travels as a variable
 * and both colours are mixed from it in literal classes: `Button`'s `tint` move.
 */
export function RepoTile({ color, alert }: RepoTileProps) {
  const style = color ? ({ '--repo-color': color } as CSSProperties) : undefined
  const tone = color
    ? 'bg-[color:color-mix(in_srgb,var(--repo-color)_15%,transparent)] text-[color:var(--repo-color)]'
    : 'bg-accent/15 text-accent'
  return (
    <span aria-hidden="true" style={style} className={`relative w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${tone}`}>
      <Icon glyph={FolderGit2} size="lg" tone="inherit" />
      {alert && <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-bg ${DOT[alert]}`} />}
    </span>
  )
}

/** `magic-slash` reads as `Magic-slash`. */
export function repoDisplayName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1)
}
