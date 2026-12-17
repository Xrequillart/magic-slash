/**
 * A FILE'S TYPE, AT A GLANCE: a sheet with its corner folded, and a coloured tag on it naming
 * the type (TS, MD, PNG…). The drawing is the Kurtiss project's own (`FileTypeIcon`), made for
 * documents; the code languages a repository holds are added here, each in its own colour.
 *
 * The tag is the extension, cut to four letters, unless the kind names itself (a Word file is
 * DOC whatever its extension). A file with no extension, or one this list does not know, gets
 * its extension on a grey tag, or FILE.
 *
 * Drawn in its own 32-unit frame, so it scales whole; the colours are fixed, not the theme's:
 * a type is recognised by its colour, in every theme.
 */

import { fileKind } from './fileKind'

export interface FileTypeIconProps {
  /** The file's name or path: only its extension is read. */
  name: string
  /** In pixels. 28 by default: a row's mark that does not make the row taller. */
  size?: number
  className?: string
}

export function FileTypeIcon({ name, size = 28, className = '' }: FileTypeIconProps) {
  const { label, color } = fileKind(name)
  const fontSize = label.length > 3 ? 6.4 : 7.5
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={`flex-shrink-0 ${className}`.trim()}
    >
      <path d="M8 2.5h11.5L26 9v19a1.5 1.5 0 0 1-1.5 1.5h-16A1.5 1.5 0 0 1 7 28V4a1.5 1.5 0 0 1 1-1.5Z" fill="#fff" stroke="#d6dbe1" />
      <path d="M19.5 2.5V8a1 1 0 0 0 1 1H26" fill="#eef1f4" stroke="#d6dbe1" strokeLinejoin="round" />
      <rect x="2.5" y="15" width="20" height="10" rx="2.5" fill={color} />
      <text x="12.5" y="22.4" textAnchor="middle" fontSize={fontSize} fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">
        {label}
      </text>
    </svg>
  )
}
