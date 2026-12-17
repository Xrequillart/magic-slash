/**
 * The tag and the colour `FileTypeIcon` draws for a file, from its extension. Apart from the
 * drawing so it can be tested without React.
 */

export interface FileKind {
  label: string
  color: string
}

const KINDS: { exts: string[]; kind: FileKind }[] = [
  // Code: what a repository is mostly made of.
  { exts: ['ts', 'tsx', 'mts', 'cts'], kind: { label: '', color: '#3178c6' } },
  { exts: ['js', 'jsx', 'mjs', 'cjs'], kind: { label: '', color: '#ca8a04' } },
  { exts: ['swift'], kind: { label: 'SWFT', color: '#f05138' } },
  { exts: ['py'], kind: { label: '', color: '#3776ab' } },
  { exts: ['go'], kind: { label: '', color: '#00add8' } },
  { exts: ['rs'], kind: { label: '', color: '#b7410e' } },
  { exts: ['rb'], kind: { label: '', color: '#cc342d' } },
  { exts: ['java', 'kt', 'kts'], kind: { label: '', color: '#b07219' } },
  { exts: ['css', 'scss', 'sass', 'less'], kind: { label: '', color: '#9333ea' } },
  { exts: ['html', 'htm', 'vue', 'svelte'], kind: { label: '', color: '#e34c26' } },
  { exts: ['json', 'jsonc'], kind: { label: 'JSON', color: '#64748b' } },
  { exts: ['yml', 'yaml', 'toml'], kind: { label: '', color: '#0f766e' } },
  { exts: ['sql'], kind: { label: '', color: '#0369a1' } },
  { exts: ['sh', 'bash', 'zsh'], kind: { label: '', color: '#334155' } },
  { exts: ['md', 'mdx'], kind: { label: '', color: '#475569' } },
  // Documents: Kurtiss's own kinds.
  { exts: ['pdf'], kind: { label: 'PDF', color: '#d93025' } },
  { exts: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'avif', 'svg', 'bmp', 'ico'], kind: { label: '', color: '#7c3aed' } },
  { exts: ['doc', 'docx', 'odt', 'rtf', 'pages'], kind: { label: 'DOC', color: '#2563eb' } },
  { exts: ['xls', 'xlsx', 'ods', 'csv', 'numbers'], kind: { label: 'XLS', color: '#16a34a' } },
  { exts: ['ppt', 'pptx', 'odp', 'key'], kind: { label: 'PPT', color: '#ea580c' } },
  { exts: ['zip', 'rar', '7z', 'gz', 'tar'], kind: { label: 'ZIP', color: '#ca8a04' } },
  { exts: ['txt', 'log'], kind: { label: 'TXT', color: '#64748b' } },
]

/** The tag and its colour for a file name or path. */
export function fileKind(name: string): FileKind {
  const base = name.slice(name.lastIndexOf('/') + 1)
  const ext = base.lastIndexOf('.') > 0 ? base.slice(base.lastIndexOf('.') + 1).toLowerCase() : ''
  const found = KINDS.find((entry) => entry.exts.includes(ext))
  const own = ext === 'jpeg' ? 'JPG' : ext.toUpperCase().slice(0, 4)
  if (found) return { color: found.kind.color, label: found.kind.label || own }
  return { label: own || 'FILE', color: '#94a3b8' }
}
