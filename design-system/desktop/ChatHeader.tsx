import type { CSSProperties } from 'react'
import { ClaudeCodeMascot } from './ClaudeCodeMascot'
import { Ellipsis, History, MessageSquare, SquareTerminal } from './icons'
import { PANEL_BAR_HEIGHT } from './plate'
import { SelectIcon, type SelectIconProps } from './SelectIcon'
import { Text } from './Text'

/**
 * THE STRIP OVER A DISCUSSION: Claude Code at the left, what it is doing under its name,
 * and at the right the model and the permission mode it runs on, then one menu of what is done to the discussion as
 * a whole: switch between the chat and the terminal, set the session (its model, its mode,
 * its colour), go back to another or start one.
 *
 * IT STANDS OVER BOTH VIEWS, the terminal included: it holds the way back to the chat.
 *
 * THE ROBOT TYPES while the agent works and is still otherwise, so a glance is enough;
 * the words under the name say the rest (waiting for an answer, an error).
 *
 * WHAT IT DOES NOT KNOW: the agent. The caller reads its state and hands over a sentence.
 */

/** The strip's height: what a caller leaves free above the view it covers. The info column's toolbar has the same. */
export const CHAT_HEADER_HEIGHT = PANEL_BAR_HEIGHT

/** The agent's sessions, as `SelectIcon` takes a list: the header draws them in its own menu. */
export type ChatHeaderMenu = Omit<SelectIconProps, 'icon' | 'title' | 'value' | 'chevron' | 'size' | 'panelSize' | 'className'>

export type ChatHeaderTone = 'neutral' | 'waiting' | 'error'

const TONES: Record<ChatHeaderTone, string> = {
  neutral: 'text-text-secondary',
  waiting: 'text-orange',
  error: 'text-red',
}

export type ChatHeaderView = 'chat' | 'terminal'

export interface ChatHeaderProps {
  /** Claude Code's version, without the `v`. Absent until the session has said it. */
  version?: string
  /** What the agent is doing, in two or three words. Translated. */
  status: string
  tone?: ChatHeaderTone
  /** The agent is working: the robot types. */
  working?: boolean
  /** The model the session runs on ("Opus 4.7"). Absent until the session has said it. */
  model?: string
  /** The permission mode in force ("Auto mode"). Absent until the session has said it. Translated. */
  mode?: string
  /** The colour a person gave the session, as a CSS colour: a dot after the name. */
  color?: string
  history: ChatHeaderMenu
  view: ChatHeaderView
  onViewChange: (view: ChatHeaderView) => void
  /** The menu's row for the other view, which names the view it goes to, and its shortcut. Translated. */
  switchLabel: string
  switchHint?: string
  /** The menu's name: "More actions". Translated. */
  menuLabel: string
}

/** The name and the version, the way the empty chat and its opening line print them. */
export function ClaudeCodeTitle({ version, className }: { version?: string; className: string }) {
  return (
    <p className={`font-medium text-ink ${className}`}>
      Claude Code
      {version && <span className="ml-1.5 font-normal text-text-secondary">v{version}</span>}
    </p>
  )
}

export function ChatHeader({ version, status, tone = 'neutral', working = false, model, mode, color, history, view, onViewChange, switchLabel, switchHint, menuLabel }: ChatHeaderProps) {
  const running = [model, mode].filter(Boolean).join(' · ')
  return (
    <header
      className="flex items-center gap-3 border-b border-line-subtle bg-surface-sunken pl-5 pr-3"
      // The window is dragged by it: the app has no title bar. A browser ignores the property.
      style={{ height: CHAT_HEADER_HEIGHT, WebkitAppRegion: 'drag' } as CSSProperties}
    >
      <ClaudeCodeMascot activity={working ? 'typing' : 'still'} className="h-8 w-8 flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <ClaudeCodeTitle version={version} className="truncate text-sm leading-tight" />
          {color && <span aria-hidden="true" className="h-2 w-2 flex-shrink-0 rounded-full" style={{ backgroundColor: color }} />}
        </div>
        <p role="status" className={`truncate text-xs leading-tight ${TONES[tone]}`}>{status}</p>
      </div>
      {running && <Text size="xs" tone="secondary" className="max-w-[50%] flex-shrink-0 truncate" title={running}>{running}</Text>}
      <div className="flex flex-shrink-0 items-center" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
        <SelectIcon
          {...history}
          icon={Ellipsis}
          title={menuLabel}
          chevron={false}
          // The rows are conversations: they carry their own mark, not the three dots'.
          groups={history.groups.map((group) => ({ ...group, items: group.items.map((item) => ({ icon: History, ...item })) }))}
          action={{
            label: switchLabel,
            // The mark is where the row goes, so it changes with the view.
            icon: view === 'chat' ? SquareTerminal : MessageSquare,
            hint: switchHint,
            keepOpen: true,
            onSelect: () => onViewChange(view === 'chat' ? 'terminal' : 'chat'),
          }}
          size="lg"
          panelSize="sm"
        />
      </div>
    </header>
  )
}
