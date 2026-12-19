import { Button } from './Button'
import { ClaudeCodeMascot } from './ClaudeCodeMascot'
import { ChevronRight, Plus } from './icons'
import { Kbd } from './Kbd'
import { RowList } from './RowList'

/** Where a session stands, as the dot before its name says it (the left sidebar's tones). */
export type NoSessionStateTone = 'working' | 'waiting' | 'done' | 'error' | 'idle'

const DOT: Record<NoSessionStateTone, string> = {
  working: 'bg-accent',
  waiting: 'bg-yellow',
  done: 'bg-green',
  error: 'bg-red',
  idle: 'bg-text-secondary',
}

export interface NoSessionStateSession {
  id: string
  name: string
  /** The repository it works in, say. */
  detail?: string
  tone: NoSessionStateTone
  onSelect: () => void
}

/**
 * THE CENTRE OF THE WINDOW WITH NO SESSION ON SCREEN (board A4).
 *
 * Two cases, one component: no session at all, where the only way on is a new one; and
 * sessions that exist with none open (a reload whose last session was a script terminal),
 * where the latest are listed to pick up again. No frame around it: it sits on the chat's
 * own ground, as the chat does, with its rows on the rounded tile the columns list theirs on.
 */
export interface NoSessionStateProps {
  title: string
  hint: string
  /** The heading over the sessions, "Recent". Drawn only with sessions to list. */
  sessionsTitle?: string
  sessions?: NoSessionStateSession[]
  newSession: { label: string; onClick: () => void; busy?: boolean; disabled?: boolean; shortcut?: string[] }
  className?: string
}

export function NoSessionState({ title, hint, sessionsTitle, sessions = [], newSession, className = '' }: NoSessionStateProps) {
  return (
    <div className={`h-full flex items-center justify-center bg-surface-sunken animate-fade-in ${className}`.trim()}>
      <div className="w-[440px] max-w-[85%] flex flex-col gap-6">
        <div className="flex flex-col items-center text-center">
          <ClaudeCodeMascot activity="still" className="h-14 w-14" />
          <p className="mt-4 text-xl font-semibold text-ink">{title}</p>
          <p className="mt-1 text-sm leading-relaxed text-text-secondary">{hint}</p>
        </div>
        {sessions.length > 0 && (
          <div className="flex flex-col gap-2">
            {sessionsTitle && <span className="px-1 text-xs text-text-secondary">{sessionsTitle}</span>}
            <RowList>
              {sessions.map((session) => (
                <li key={session.id}>
                  <button
                    type="button"
                    onClick={session.onSelect}
                    className="w-full flex items-center gap-3 px-3 py-3 border-none bg-transparent text-left cursor-pointer hover:bg-ink/5 transition-colors"
                  >
                    <span className={`h-2 w-2 flex-shrink-0 rounded-full ${DOT[session.tone]}`} />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">{session.name}</span>
                    {session.detail && <span className="flex-shrink-0 truncate max-w-[40%] text-xs text-text-secondary">{session.detail}</span>}
                    <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-icon" />
                  </button>
                </li>
              ))}
            </RowList>
          </div>
        )}
        <div className="flex items-center justify-center gap-3">
          <Button tone="accent" size="lg" icon={Plus} onClick={newSession.onClick} busy={newSession.busy} disabled={newSession.disabled}>
            {newSession.label}
          </Button>
          {newSession.shortcut && <Kbd keys={newSession.shortcut} />}
        </div>
      </div>
    </div>
  )
}
