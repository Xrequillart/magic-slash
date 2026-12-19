import { useState, useEffect, useMemo, useCallback } from 'react'
import { Bot } from '@ds/desktop/icons'
import { useTerminals } from '../../hooks/useTerminals'
import { useOrderedTerminals } from '../../hooks/useOrderedTerminals'
import { useStore } from '../../store'
import { DEFAULT_MAX_SESSIONS, type TerminalState, DEFAULT_SPLIT_NEW_AGENT_PANE, type AgentType, type InitialPromptMode, type LaunchMetadata } from '../../../types'
import { AgentPane } from '../../components/AgentPane'
import { NoSessionState, type NoSessionStateTone } from '@ds/desktop'
import { showToast } from '../../components/Toast'
import { useT } from '../../i18n'
import { formatTimestamp } from '../../components/agent-info-sidebar/utils'
import { BTN_PRIMARY } from '../../theme/controls'

/** The dot of a session to pick up again, in the left sidebar's tones. */
const SESSION_TONE: Record<TerminalState, NoSessionStateTone> = {
  working: 'working',
  waiting: 'waiting',
  completed: 'done',
  error: 'error',
  idle: 'idle',
}

const DEFAULT_PATH = '~/Documents'

/**
 * What a `new-terminal` event may carry.
 *
 * Every field is optional, and the whole payload may be absent, because most
 * dispatchers send nothing at all: the sidebar's "+" fires a `CustomEvent` with no
 * detail (`null`), the native File menu a plain `Event` (`undefined`), and ⌘N calls
 * `createTerminal` directly. Those three must keep meaning "a new agent, wherever
 * the default is" — the payload exists for the callers that DO know where the agent
 * belongs and what to say to it, like the Tasks page starting one on an issue.
 */
export interface NewTerminalDetail {
  /** Working directory to open the agent in. Falls back to DEFAULT_PATH. */
  cwd?: string
  /** First prompt handed to the fresh agent, e.g. `/magic:start <issue url>`. */
  initialPrompt?: string
  /**
   * What to do with that prompt: run it, or type it into the input box and leave it
   * there for the person to finish. Absent means run it — see `InitialPromptMode`.
   */
  promptMode?: InitialPromptMode
  /**
   * The identity the dispatcher already knows: which ticket the agent is about, and
   * what to call it in the list. Absent for the three callers above, which know
   * neither — an agent opened from the sidebar is about whatever you then type.
   */
  metadata?: LaunchMetadata
  /** The session's kind at birth (`global` from the sidebar). Absent: the configured default. */
  agentType?: AgentType
}

export function TerminalsPage() {
  const { terminals, activeTerminalId, launchClaudeTerminal, setActiveTerminal, duplicateAgent } = useTerminals()
  const { flatVisualOrder } = useOrderedTerminals()
  const { toggleInfoSidebar, closeModal, isSplitMode, splitTerminalId, focusedPane, setSplitTerminalId, setFocusedPane, rightPaneTerminalIds, moveTerminalToPane, openSettingsModal } = useStore()
  const t = useT()
  const [isCreating, setIsCreating] = useState(false)
  // Dev only: the debug menu pins the "no agents" screen while sessions are
  // still running, so it can be worked on without killing every agent first.
  // `import.meta.env.DEV` is a compile-time constant, so the whole listener
  // drops out of a production build along with the menu that fires the event.
  const [debugEmptyState, setDebugEmptyState] = useState(false)

  // Generate terminal name based on count
  const getNextTerminalName = () => {
    const count = terminals.length + 1
    return `Claude ${count}`
  }

  // Strict repo-path guard on ⌘N: if any configured repository points at a
  // missing folder or a non-git directory, block creation and send the user to
  // Settings to re-point it (instead of launching a broken agent).
  const blockOnInvalidRepos = async (): Promise<boolean> => {
    try {
      // Only genuinely broken paths (missing / not-a-git) block creation. A team
      // repo not yet bound to a local folder ('no-local-path') is expected and
      // must not block launching agents on other, valid repos.
      const invalid = (await window.electronAPI.config.getInvalidRepos())
        .filter((r) => r.reason !== 'no-local-path')
      if (invalid.length > 0) {
        showToast(
          t(invalid.length > 1 ? 'terminals.invalidRepos.other' : 'terminals.invalidRepos.one', { count: invalid.length }),
          'error',
          { actions: [{ label: t('terminals.openSettings'), onClick: () => openSettingsModal() }] },
        )
        return true
      }
    } catch {
      // If the check itself fails, don't block creation.
    }
    return false
  }

  /**
   * The one way an agent is created on this page.
   *
   * Left and right pane were two copies of this, differing only in the three lines
   * that place the new terminal — and the copies had already drifted: the right-hand
   * one never closed the modal, so a page that launched an agent from inside one
   * (Tasks, on an issue) stayed open over the agent it had just started. One body
   * with a `pane` argument is what stops the next guard going missing the same way.
   */
  const createTerminal = async (detail?: NewTerminalDetail | null, pane: 'left' | 'right' = 'left') => {
    if (isCreating) return

    // Block creation if max agents reached
    if (terminals.length >= maxSessions) {
      showToast(t('terminals.maxAgents', { count: maxSessions }), 'error')
      return
    }

    if (await blockOnInvalidRepos()) return

    setIsCreating(true)
    try {
      const name = getNextTerminalName()
      const terminal = await launchClaudeTerminal(name, detail?.cwd || DEFAULT_PATH, detail?.initialPrompt, detail?.promptMode, detail?.metadata, undefined, detail?.agentType)
      if (pane === 'right') {
        moveTerminalToPane(terminal.id, 'right')
        setSplitTerminalId(terminal.id)
        setFocusedPane('secondary')
      }
      closeModal()
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('terminals.createFailed'), 'error')
    } finally {
      setIsCreating(false)
    }
  }

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const handleDebugEmptyState = (e: Event) => setDebugEmptyState((e as CustomEvent<boolean>).detail)
    window.addEventListener('debug:empty-state', handleDebugEmptyState)
    return () => window.removeEventListener('debug:empty-state', handleDebugEmptyState)
  }, [])

  // Where a new agent opens while the window is split: Settings → Split view. Outside
  // the split there is one pane, so every setting reads as left. ONE place for the rule,
  // because the sidebar's +, ⌘N and the File menu all arrive through the two listeners
  // below and must not disagree about it.
  const splitNewAgentPane = useStore((s) => s.config?.splitNewAgentPane) ?? DEFAULT_SPLIT_NEW_AGENT_PANE
  const maxSessions = useStore((s) => s.config?.maxSessions) ?? DEFAULT_MAX_SESSIONS
  const newAgentPane = (): 'left' | 'right' => {
    if (!isSplitMode) return 'left'
    if (splitNewAgentPane === 'left' || splitNewAgentPane === 'right') return splitNewAgentPane
    return focusedPane === 'secondary' ? 'right' : 'left'
  }

  // Listen for new terminal event from sidebar
  useEffect(() => {
    const handleNewTerminal = (event: Event) => {
      // Read through the cast rather than assuming it: `detail` is `null` on the
      // sidebar's CustomEvent and missing entirely on the File menu's plain Event.
      // `createTerminal` takes both, so either still means "a new agent, at the
      // default, with nothing to say to it".
      const detail = (event as CustomEvent<NewTerminalDetail | null>).detail
      createTerminal(detail, newAgentPane())
    }

    window.addEventListener('new-terminal', handleNewTerminal)
    return () => window.removeEventListener('new-terminal', handleNewTerminal)
  }, [terminals.length, isCreating, isSplitMode, focusedPane, splitNewAgentPane])

  // Listen for Command+N keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Command+N (Mac) or Ctrl+N (Windows/Linux)
      if ((e.metaKey || e.ctrlKey) && e.key === 'n') {
        e.preventDefault()
        createTerminal(null, newAgentPane())
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [terminals.length, isCreating, isSplitMode, focusedPane, splitNewAgentPane])

  // Listen for Command+Arrow to switch between agents (within current zone in split mode)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault()

        const isSecondary = isSplitMode && focusedPane === 'secondary'
        // In split mode, only navigate within the zone's agents
        const zoneTerminals = isSplitMode
          ? (isSecondary
            ? flatVisualOrder.filter(t => rightPaneTerminalIds.includes(t.id))
            : flatVisualOrder.filter(t => !rightPaneTerminalIds.includes(t.id)))
          : flatVisualOrder

        if (zoneTerminals.length === 0) return

        const currentId = isSecondary ? splitTerminalId : activeTerminalId
        const currentIndex = zoneTerminals.findIndex(t => t.id === currentId)
        let newIndex: number

        if (zoneTerminals.length === 1) {
          newIndex = 0
        } else if (e.key === 'ArrowUp') {
          newIndex = currentIndex <= 0 ? zoneTerminals.length - 1 : currentIndex - 1
        } else {
          newIndex = currentIndex >= zoneTerminals.length - 1 ? 0 : currentIndex + 1
        }

        closeModal()
        if (isSecondary) {
          setSplitTerminalId(zoneTerminals[newIndex].id)
        } else {
          setActiveTerminal(zoneTerminals[newIndex].id)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [flatVisualOrder, activeTerminalId, splitTerminalId, isSplitMode, focusedPane, rightPaneTerminalIds, setActiveTerminal, setSplitTerminalId, closeModal])

  // Listen for Command+I to toggle Info sidebar (only with agents)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'i') {
        e.preventDefault()
        if (terminals.length > 0) {
          toggleInfoSidebar()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [terminals.length, toggleInfoSidebar])

  // Listen for Command+D to duplicate the active agent
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'd' && !e.shiftKey) {
        e.preventDefault()
        if (!activeTerminalId) return

        // Check max agents limit
        if (terminals.length >= maxSessions) {
          showToast(t('terminals.maxAgents', { count: maxSessions }), 'error')
          return
        }

        const activeTerminal = terminals.find(t => t.id === activeTerminalId)
        if (!activeTerminal) return

        try {
          const newTerminal = await duplicateAgent(activeTerminal)
          setActiveTerminal(newTerminal.id)
        } catch (error) {
          showToast(error instanceof Error ? error.message : t('terminals.duplicateFailed'), 'error')
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeTerminalId, terminals, duplicateAgent, setActiveTerminal, maxSessions])

  // Listen for Command+\ or Command+Left/Right to toggle focus between split panes
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || !isSplitMode || !splitTerminalId) return

      if (e.key === '\\') {
        e.preventDefault()
        setFocusedPane(focusedPane === 'primary' ? 'secondary' : 'primary')
      } else if (e.key === 'ArrowLeft' && focusedPane !== 'primary') {
        e.preventDefault()
        setFocusedPane('primary')
      } else if (e.key === 'ArrowRight' && focusedPane !== 'secondary') {
        e.preventDefault()
        setFocusedPane('secondary')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSplitMode, splitTerminalId, focusedPane, setFocusedPane])


  // Reset focused pane when exiting split mode
  useEffect(() => {
    if (!isSplitMode) {
      setFocusedPane('primary')
    }
  }, [isSplitMode, setFocusedPane])

  // Detect platform for keyboard shortcut display
  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0

  // Memoize filtered terminal lists using zone assignments
  const primaryTerminals = useMemo(
    () => isSplitMode ? terminals.filter(t => !rightPaneTerminalIds.includes(t.id)) : terminals,
    [terminals, isSplitMode, rightPaneTerminalIds]
  )
  const secondaryTerminals = useMemo(
    () => isSplitMode ? terminals.filter(t => rightPaneTerminalIds.includes(t.id)) : [],
    [terminals, isSplitMode, rightPaneTerminalIds]
  )

  /* BOARD A4: sessions exist and none is on screen (a reload whose last session was a script
     terminal clears the active one). The latest are offered to pick up again rather than an
     empty pane. With no session at all, only the way to start one. */
  const noneOpen = !isSplitMode && terminals.length > 0 && !terminals.some(terminal => terminal.id === activeTerminalId)
  // When each session was last active: its current conversation's last write, the reading the
  // title bar's history makes. Only read while the list is on screen.
  const [lastActive, setLastActive] = useState<Record<string, number>>({})
  const terminalIds = terminals.map(terminal => terminal.id).join(',')
  useEffect(() => {
    if (!noneOpen) return
    let cancelled = false
    void Promise.all(terminalIds.split(',').map(async (id) => {
      const sessions = await window.electronAPI.terminal.listSessions(id).catch(() => [])
      const current = sessions.find(session => session.current)
      return [id, current?.lastActiveAt ?? current?.startedAt] as const
    })).then((entries) => {
      if (cancelled) return
      setLastActive(Object.fromEntries(entries.filter((entry): entry is readonly [string, number] => typeof entry[1] === 'number')))
    })
    return () => { cancelled = true }
  }, [noneOpen, terminalIds])

  // Guarded focus handlers - only update store when pane actually changes
  const handlePrimaryFocus = useCallback(() => {
    if (focusedPane !== 'primary') setFocusedPane('primary')
  }, [focusedPane, setFocusedPane])
  const handleSecondaryFocus = useCallback(() => {
    if (focusedPane !== 'secondary') setFocusedPane('secondary')
  }, [focusedPane, setFocusedPane])

  if (terminals.length === 0 || debugEmptyState || noneOpen) {
    // Latest first, by the last write of each session's conversation; one never read yet
    // falls back on when the agent was created.
    const activeAt = (terminal: (typeof terminals)[number]) => lastActive[terminal.id] ?? terminal.tsCreate ?? 0
    const now = Date.now()
    const recent = debugEmptyState ? [] : [...terminals].sort((a, b) => activeAt(b) - activeAt(a)).slice(0, 3)
    return (
      <NoSessionState
        title={t(recent.length > 0 ? 'terminals.noneOpenTitle' : 'terminals.emptyTitle')}
        hint={t(recent.length > 0 ? 'terminals.noneOpenHint' : 'terminals.emptyHint')}
        sessionsTitle={t('terminals.recent')}
        sessions={recent.map(terminal => ({
          id: terminal.id,
          name: terminal.metadata?.title || terminal.name,
          detail: [
            terminal.repositories[0]?.split('/').filter(Boolean).pop(),
            activeAt(terminal) ? formatTimestamp(activeAt(terminal), now, t) : undefined,
          ].filter(Boolean).join(' · ') || undefined,
          tone: SESSION_TONE[terminal.state],
          onSelect: () => setActiveTerminal(terminal.id),
        }))}
        newSession={{
          // Wrapped rather than passed straight through: the handler's first argument is a
          // launch detail, and a click event is not one.
          label: isCreating ? t('terminals.launching') : t('terminals.launch'),
          onClick: () => void createTerminal(),
          busy: isCreating,
          shortcut: isMac ? ['⌘', 'N'] : ['Ctrl', 'N'],
        }}
      />
    )
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Terminal Content */}
      <div className={`flex-1 overflow-hidden relative ${isSplitMode ? 'flex' : ''}`}>
        {isSplitMode ? (
          <>
            {/* Primary pane */}
            <div
              className="w-1/2 h-full relative"
              onMouseDown={handlePrimaryFocus}
            >
              {focusedPane === 'primary' && <div className="absolute top-0 left-0 right-0 h-0.5 bg-accent/50 z-10" />}
              {primaryTerminals.map((terminal) => (
                <AgentPane
                  key={terminal.id}
                  terminal={terminal}
                  isVisible={terminal.id === activeTerminalId}
                  isFocused={terminal.id === activeTerminalId && focusedPane === 'primary'}
                />
              ))}
            </div>
            {/* Divider */}
            <div className="w-px bg-surface-strong flex-shrink-0" />
            {/* Secondary pane */}
            <div
              className="w-1/2 h-full relative"
              onMouseDown={handleSecondaryFocus}
            >
              {focusedPane === 'secondary' && secondaryTerminals.length > 0 && <div className="absolute top-0 left-0 right-0 h-0.5 bg-accent/50 z-10" />}
              {secondaryTerminals.length > 0 ? (
                secondaryTerminals.map((terminal) => (
                  <AgentPane
                    key={`split-${terminal.id}`}
                    terminal={terminal}
                    isVisible={terminal.id === splitTerminalId}
                    isFocused={terminal.id === splitTerminalId && focusedPane === 'secondary'}
                  />
                ))
              ) : (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center">
                    <Bot className="w-12 h-12 mx-auto mb-3 text-icon-muted" />
                    <p className="text-sm text-text-secondary/50 mb-4">{t('terminals.paneEmpty')}</p>
                    <button
                      onClick={() => createTerminal(null, 'right')}
                      disabled={isCreating}
                      className={`${BTN_PRIMARY} disabled:opacity-50`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      {isCreating ? t('terminals.launching') : t('sidebar.newAgent')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Single pane mode */
          <>
            {terminals.map((terminal) => (
              <AgentPane
                key={terminal.id}
                terminal={terminal}
                isVisible={terminal.id === activeTerminalId}
                isFocused={terminal.id === activeTerminalId}
              />
            ))}
          </>
        )}
      </div>
    </div>
  )
}
