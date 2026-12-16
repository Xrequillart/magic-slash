import { ButtonIcon } from './ButtonIcon'
import { Card } from './Card'
import { CardHeading } from './CardHeading'
import { Icon } from './Icon'
import { CircleStop, ExternalLink, SquareTerminal, X, XCircle } from './icons'
import { Loader } from './Loader'
import { RowList } from './RowList'
import type { RunningScriptItem } from './RunningScripts'
import { Text } from './Text'

/**
 * The commands running on the attached repositories, as a card of the coder's column: a
 * heading with how many run, then one line per command with the address it answers on.
 *
 * THE COLUMN'S OWN CARD, the same heading and rows as `ChangesCard`. `RunningScripts` draws
 * the same data as filled bars, for a place inside another card.
 *
 * PURPLE IS WHAT IS ALIVE: the mark, the count, the bars and the address. A command that
 * died is red and has no address, since it answers on none.
 *
 * THE ADDRESS TAKES THE SECOND LINE, where a file has its folder. A command with several
 * gets one line per extra address, under its own.
 */
export interface RunningScriptsCardItem extends RunningScriptItem {
  /** The second line when there is no address, translated: "Running", "Stopped on an error". */
  status: string
}

export interface RunningScriptsCardProps {
  /** Already translated: "Running commands". */
  title: string
  /** How many are running, at the far end of the heading. */
  value?: string
  /** Empty draws nothing at all. */
  scripts: readonly RunningScriptsCardItem[]
  /** Margins and placement, and the column's band. */
  className?: string
}

const LINE = 'relative w-full min-h-[52px] flex items-center gap-3 px-3 py-2'

function ScriptRow({ script }: { script: RunningScriptsCardItem }) {
  const { name, workspace, state = 'running', title, status, onOpen, stop, urls = [], onOpenUrl } = script
  const failed = state === 'error'
  const [first, ...others] = failed ? [] : urls
  const label = workspace ? `${workspace}/${name}` : name

  return (
    <li className="divide-y divide-line-subtle">
      <div className={`${LINE} ${onOpen ? 'hover:bg-ink/5 transition-colors' : ''}`}>
        <span className="w-5 flex-shrink-0 flex justify-center">
          {failed ? <Icon glyph={XCircle} size="md" tone="inherit" className="text-red" /> : <Loader className="text-purple" />}
        </span>
        <span className="min-w-0 flex-1 flex flex-col items-start">
          {/* `after:inset-0` makes the whole line open the terminal; the address and the two
              buttons are `relative`, so they stay on top of it as controls of their own. */}
          <button
            type="button"
            onClick={onOpen}
            disabled={!onOpen}
            title={title ?? label}
            className="max-w-full flex border-none bg-transparent p-0 text-left cursor-pointer disabled:cursor-default after:absolute after:inset-0 after:content-['']"
          >
            <Text size="sm" className="truncate">{label}</Text>
          </button>
          {first ? (
            <Address url={first} onOpenUrl={onOpenUrl} />
          ) : (
            <span className={`max-w-full truncate text-[11px] ${failed ? 'text-red' : 'text-text-secondary'}`}>{status}</span>
          )}
        </span>
        {first && (
          <ButtonIcon
            icon={ExternalLink}
            size="lg"
            tone="purple"
            title={first.title}
            onClick={() => onOpenUrl?.(first.url)}
            className="relative flex-shrink-0"
          />
        )}
        {stop && (
          <ButtonIcon
            icon={failed ? X : CircleStop}
            size="lg"
            tone={failed ? 'neutral' : 'danger'}
            title={stop.title}
            onClick={stop.onStop}
            className="relative flex-shrink-0"
          />
        )}
      </div>
      {others.map((entry) => (
        // 44px on the left: the mark's slot and its gap, so the addresses line up.
        <div key={entry.url} className="min-h-[40px] flex items-center pl-11 pr-3">
          <Address url={entry} onOpenUrl={onOpenUrl} />
        </div>
      ))}
    </li>
  )
}

function Address({ url, onOpenUrl }: { url: { url: string; label: string; title: string }; onOpenUrl?: (url: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpenUrl?.(url.url)}
      title={url.title}
      className="relative max-w-full truncate border-none bg-transparent p-0 text-left text-[11px] text-purple cursor-pointer hover:underline"
    >
      {url.label}
    </button>
  )
}

export function RunningScriptsCard({ title, value, scripts, className = '' }: RunningScriptsCardProps) {
  if (scripts.length === 0) return null

  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <CardHeading icon={SquareTerminal} title={title} value={value} tone="purple" />
      <RowList>
        {scripts.map((script) => (
          <ScriptRow key={script.id} script={script} />
        ))}
      </RowList>
    </Card>
  )
}
