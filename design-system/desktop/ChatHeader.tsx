import type { CSSProperties } from 'react'
import { ButtonIcon } from './ButtonIcon'
import { ClaudeCodeMascot } from './ClaudeCodeMascot'
import { History, MessageSquare, SquareTerminal } from './icons'
import { PANEL_BAR_HEIGHT } from './plate'
import { SelectIcon, type SelectIconProps } from './SelectIcon'
import type { IconComponent } from './types'

/**
 * THE STRIP OVER A DISCUSSION: Claude Code at the left, what it is doing under its name,
 * and at the right the two things one does to the discussion as a whole, go back to an
 * earlier session and switch between the chat and the terminal.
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

/** The agent's sessions: `SelectIcon`'s menu, the mark being the header's unless given. */
export type ChatHeaderMenu = Omit<SelectIconProps, 'icon' | 'size' | 'panelSize' | 'className'> & { icon?: IconComponent }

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
  history?: ChatHeaderMenu
  view: ChatHeaderView
  onViewChange: (view: ChatHeaderView) => void
  /** The tooltip of the view button, which names the view the click goes to. Translated. */
  switchTitle: string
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

export function ChatHeader({ version, status, tone = 'neutral', working = false, history, view, onViewChange, switchTitle }: ChatHeaderProps) {
  return (
    <header
      className="flex items-center gap-3 border-b border-line-subtle bg-surface-sunken pl-5 pr-3"
      // The window is dragged by it: the app has no title bar. A browser ignores the property.
      style={{ height: CHAT_HEADER_HEIGHT, WebkitAppRegion: 'drag' } as CSSProperties}
    >
      <ClaudeCodeMascot activity={working ? 'typing' : 'still'} className="h-8 w-8 flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <ClaudeCodeTitle version={version} className="truncate text-sm leading-tight" />
        <p role="status" className={`truncate text-xs leading-tight ${TONES[tone]}`}>{status}</p>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2" style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}>
        {history && <SelectIcon {...history} icon={history.icon ?? History} size="lg" panelSize="sm" />}
        {/* The mark is where the click goes, so it changes with the view. */}
        <ButtonIcon
          icon={view === 'chat' ? SquareTerminal : MessageSquare}
          title={switchTitle}
          onClick={() => onViewChange(view === 'chat' ? 'terminal' : 'chat')}
          size="lg"
        />
      </div>
    </header>
  )
}
