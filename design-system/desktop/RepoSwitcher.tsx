import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, FolderPlus } from './icons'
import { Icon } from './Icon'
import { RepoTile, repoDisplayName, type RepoAlert } from './RepoTile'
import { Text } from './Text'
import { useAnchoredPanel } from './useAnchoredPanel'

/**
 * WHICH REPOSITORY THE COLUMN SHOWS: the repository's tile and name in the header's toolbar,
 * opening onto every repository of the agent, each with where it stands, then the row that
 * attaches one more. A repository left behind the name that waits for someone puts its dot on
 * the closed control, so nothing hides in the menu.
 */
export interface RepoSwitcherRepo {
  /** The checkout path: what `onSelect` hands back. */
  id: string
  name: string
  color?: string
  /** Where it stands, in a few translated words: "3 files changed", "CI failing on #88". */
  detail?: string
  alert?: RepoAlert
}

export interface RepoSwitcherProps {
  /** Names the control and its menu: "Repositories of this agent". */
  label: string
  repos: RepoSwitcherRepo[]
  selectedId: string
  onSelect: (id: string) => void
  /** The last row: attach another repository. */
  add?: { title: string; onClick: () => void }
  className?: string
}

const PANEL_WIDTH = 340
const ROW = 'w-full flex items-center gap-3 p-2 rounded-lg border-none bg-transparent text-left cursor-pointer transition-colors hover:bg-ink/10 focus-visible:outline-none focus-visible:bg-ink/10'
const DETAIL: Record<RepoAlert, string> = { red: 'text-red', orange: 'text-orange' }

export function RepoSwitcher({ label, repos, selectedId, onSelect, add, className = '' }: RepoSwitcherProps) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const { triggerRef, panelRef, style } = useAnchoredPanel(open, close, PANEL_WIDTH, 'start')

  const selected = repos.find((repo) => repo.id === selectedId)
  if (!selected) return null
  const hidden = repos.filter((repo) => repo.id !== selectedId)
  const alert = hidden.some((repo) => repo.alert === 'red') ? 'red' : hidden.find((repo) => repo.alert)?.alert

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${selected.name}`}
        title={selected.name}
        className={`h-8 min-w-0 pl-0 pr-2 py-0 rounded-xl border-none flex items-center gap-2 cursor-pointer transition-colors hover:bg-ink/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${open ? 'bg-ink/10' : 'bg-ink/5'} ${className}`.trim()}
      >
        <RepoTile color={selected.color} alert={alert} />
        <Text size="sm" weight="bold" className="truncate">{repoDisplayName(selected.name)}</Text>
        <Icon glyph={ChevronDown} size="sm" tone="inherit" className={`flex-shrink-0 text-icon transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && createPortal(
        <div ref={panelRef} role="menu" aria-label={label} style={style()} className="z-[60] max-h-[480px] overflow-y-auto overscroll-contain rounded-xl bg-bg-tertiary shadow-xl p-1.5">
          {repos.map((repo) => (
            <button
              key={repo.id}
              type="button"
              role="menuitemradio"
              aria-checked={repo.id === selectedId}
              onClick={() => { onSelect(repo.id); close() }}
              className={ROW}
            >
              <RepoTile color={repo.color} />
              <span className="flex-1 min-w-0 flex flex-col">
                <Text size="sm" weight="bold" className="truncate leading-tight">{repoDisplayName(repo.name)}</Text>
                {repo.detail && (
                  <Text size="xs" tone="inherit" className={`truncate ${repo.alert ? DETAIL[repo.alert] : 'text-text-secondary'}`}>{repo.detail}</Text>
                )}
              </span>
              {repo.id === selectedId && <Icon glyph={Check} size="md" tone="inherit" className="flex-shrink-0 text-accent" />}
            </button>
          ))}
          {add && (
            <div className="mt-1.5 pt-1.5 border-t border-line-subtle">
              <button type="button" role="menuitem" onClick={() => { close(); add.onClick() }} className={ROW}>
                <span className="w-8 flex-shrink-0 flex justify-center"><Icon glyph={FolderPlus} size="md" tone="inherit" className="text-icon" /></span>
                <Text size="sm" weight="medium">{add.title}</Text>
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
