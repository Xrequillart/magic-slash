import { useEffect, useCallback, useMemo, useState } from 'react'
import { Plus, NotebookPen, ListTodo, ShieldCheck } from '@ds/desktop/icons'
import { Sidebar as SidebarColumn, type MenuSidebarEntry, type SidebarAgentRow, type SidebarList } from '@ds/desktop'
import { useStore, type ModalId } from '../store'
import { useTerminals } from '../hooks/useTerminals'
import { useOrderedTerminals, useSplitOrderedTerminals, type TerminalWithRepos } from '../hooks/useOrderedTerminals'
import { groupKeyOf, isGroupStart, repoLabel } from '../hooks/terminalOrder'
import { useAgentSortAction } from './AgentSort'
import { AccountMenu, useAccountControl } from './AccountMenu'
import { LoginScreen } from './LoginScreen'
import { useRepositoriesMenuEntry } from './SidebarAccount'
import { useIsFullScreen } from '../hooks/useIsFullScreen'
import { useUpdateCheck } from '../hooks/useUpdateCheck'
import { marksTheRow, sessionStatus } from './sessionStatus'
import { reviewerSessionTitle } from './agent-info-sidebar/reviewerModel'
import type { AgentKind } from '@ds/desktop'
import type { AgentType } from '../../types'
import { useT } from '../i18n'

/** The mark in front of each session's name: what kind of session it is. */
const AGENT_KIND: Record<AgentType, AgentKind> = {
  coder: 'code',
  reviewer: 'review',
  planner: 'plan',
  global: 'global',
}

/**
 * The left column, WIRED — and nothing else.
 *
 * Not one class string in this file. The column, the menu, the agent rows, the group
 * headings, the drop zones, the foot and the version line are `Sidebar` in
 * `@ds/desktop`, which knows none of this app: what is left here is the half that is
 * genuinely the app's — the store, the translator, the keyboard, and what a drop means.
 *
 * IT WAS 472 LINES and most of them were drawing. The same drawing existed a second
 * time on the public site (`AgentsSidebarMockup`), copied band for band with a comment
 * saying where each padding came from, and it had already fallen behind — it still
 * shows the `Team` row this app replaced with `Plans`. Both now render the one
 * component.
 */

/**
 * The ⌘/Ctrl shortcuts that open a page overlay, keyed by `KeyboardEvent.key`.
 *
 * KEYED BY LETTER, NOT BY POSITION, and the two deliberately disagree: the menu below
 * reads Plans, Tasks, while ⌘T opens the first of them and ⌘J the second. The
 * letters were bound before Plans took Team's place and are what people's hands know —
 * rebinding them to follow a reordered column would break every reader's muscle memory
 * to make a table look tidy. Moving a row changes the reading order and nothing else.
 *
 * ⌘J for Tasks rather than ⌘T: T was already spoken for when Tasks arrived, and every
 * other initial the page could claim (b, /, ;, ,, p, n, i, d) is bound elsewhere in the
 * app.
 *
 * Repositories is absent on purpose: ⌘P is 'p', a plain letter that would sit in this
 * map indistinguishable from the punctuation around it, and it is the one chord whose
 * page has a hash route of its own. It is spelled out in the handler instead. ⌘, is not
 * in the map either, and is not one of these modals: it opens the settings window.
 */
const PAGE_SHORTCUTS: Record<string, ModalId> = {
  j: 'tasks',
  t: 'plans',
}

/** How many agents on a list are stuck on the person: waiting on an answer, or dead
 *  on an error. The column hides the banner at zero, so this is only ever a count. */
function attentionCount(terminals: TerminalWithRepos[]): number {
  return terminals.filter((terminal) => terminal.state === 'waiting' || terminal.state === 'error').length
}

/** How long the version card says "Up to date" before it is the version again. */
const UP_TO_DATE_MS = 4000

export function Sidebar() {
  const fullScreen = useIsFullScreen()
  const { terminals, activeTerminalId, config, leftSidebarVisible, isSplitMode, splitTerminalId, focusedPane, setSplitTerminalId, setFocusedPane, moveTerminalToPane, rightPaneTerminalIds, openModal, closeModal, toggleModal, setSettingsTab } = useStore()
  const { setActiveTerminal } = useTerminals()
  const t = useT()
  const update = useUpdateCheck()
  const { upToDate, clear: clearUpToDate } = update
  useEffect(() => {
    if (!upToDate) return
    const timer = setTimeout(clearUpToDate, UP_TO_DATE_MS)
    return () => clearTimeout(timer)
  }, [upToDate, clearUpToDate])

  // Agents in the order the person picked from the header control — newest first
  // unless they said otherwise (see hooks/terminalOrder.ts).
  const { account, anchor: accountAnchor, login } = useAccountControl(leftSidebarVisible)
  const accountMenuOpen = useStore((state) => state.accountMenuOpen)
  const settingsOpen = useStore((state) => state.settingsTab !== null)

  const { ordered, colorMap, sort } = useOrderedTerminals()
  const { leftTerminals, rightTerminals, colorMap: splitColorMap } = useSplitOrderedTerminals()

  // Compared against the sort the ordering resolved, not against raw `config.agentSort`:
  // one value with the default already applied, so the headings cannot describe a
  // grouping the list is not in. `useSplitOrderedTerminals` resolves the same value from
  // the same store field, so one flag is right for all three branches.
  const showRepoHeaders = sort === 'repository'

  // Drag & drop state for split zones
  const [dragOverZone, setDragOverZone] = useState<'left' | 'right' | null>(null)

  const handleSelectTerminal = useCallback((id: string, e?: React.MouseEvent) => {
    closeModal()
    if (isSplitMode && splitTerminalId) {
      const targetSecondary = (e && (e.metaKey || e.ctrlKey))
        ? focusedPane !== 'secondary'
        : focusedPane === 'secondary'

      if (targetSecondary) {
        if (id === activeTerminalId) {
          setSplitTerminalId(activeTerminalId)
          setActiveTerminal(splitTerminalId)
        } else {
          setSplitTerminalId(id)
        }
        setFocusedPane('secondary')
      } else {
        if (id === splitTerminalId) {
          setActiveTerminal(splitTerminalId)
          setSplitTerminalId(activeTerminalId)
        } else {
          setActiveTerminal(id)
        }
        setFocusedPane('primary')
      }
    } else {
      setActiveTerminal(id)
    }
  }, [closeModal, setActiveTerminal, isSplitMode, activeTerminalId, splitTerminalId, focusedPane, setSplitTerminalId, setFocusedPane])

  // Zone-specific select handlers for split mode
  const handleSelectLeftTerminal = useCallback((id: string) => {
    closeModal()
    setActiveTerminal(id)
    setFocusedPane('primary')
  }, [closeModal, setActiveTerminal, setFocusedPane])

  const handleSelectRightTerminal = useCallback((id: string) => {
    closeModal()
    setSplitTerminalId(id)
    setFocusedPane('secondary')
  }, [closeModal, setSplitTerminalId, setFocusedPane])

  // Drop handlers for split zones
  const handleDropOnZone = useCallback((pane: 'left' | 'right', e: React.DragEvent) => {
    e.preventDefault()
    setDragOverZone(null)
    const terminalId = e.dataTransfer.getData('terminal-id')
    if (terminalId) {
      moveTerminalToPane(terminalId, pane)
    }
  }, [moveTerminalToPane])

  const handleDragOverZone = useCallback((pane: 'left' | 'right', e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverZone(pane)
  }, [])

  const handleAgentDragStart = useCallback((id: string, e: React.DragEvent) => {
    e.dataTransfer.setData('terminal-id', id)
    e.dataTransfer.effectAllowed = 'move'
  }, [])

  // Detect platform for keyboard shortcut display
  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0
  const shortcutKey = isMac ? '⌘N' : 'Ctrl+N'
  const tasksShortcutKey = isMac ? '⌘J' : 'Ctrl+J'
  const plansShortcutKey = isMac ? '⌘T' : 'Ctrl+T'
  const settingsShortcutKey = isMac ? '⌘P' : 'Ctrl+P'

  // After the table above, because it is handed the accelerator it displays. It was the
  // account row; the account is in the title bar now and this opens the repositories.
  const accountEntry = useRepositoriesMenuEntry({ shortcutKey: settingsShortcutKey })
  // The sort control, as one action on the AGENTS header — a select, panel and all. A
  // hook for the same reason that row is one: the column draws its own controls.
  const sortAction = useAgentSortAction()

  // One listener for every page shortcut, not one per page: ⌘; / ⌘J / ⌘T all do the
  // same thing to a different modal, and a fourth copy of the same nine lines is a
  // table asking to be written. ⌘, stays out of the map: the settings window is not one
  // of the modals it names.
  //
  // EVERY ONE OF THEM TOGGLES. See `toggleModal` for what that does and does not mean;
  // the short of it is that the chord that opened a page is the chord that puts it away,
  // and that pressing a DIFFERENT page's chord still switches rather than dismissing.
  //
  // Which letter opens which page, and why they do not follow the menu below, is on
  // PAGE_SHORTCUTS.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) return
      // A CTRL chord aimed at a focused terminal belongs to the shell, not to us:
      // Ctrl+J *is* LF, and Ctrl+T, Ctrl+; and Ctrl+, all carry meaning in a
      // readline or an editor running in the pane. Swallowing them here would take
      // the keystroke away from the process the user is typing into. CMD chords are
      // left alone — nothing in the shell listens for them, and gating those on
      // focus would kill the shortcuts where they are actually used. Same guard,
      // and same reasoning, as WindowChrome.tsx's ⌘W handler.
      // (`.xterm` is the class the library puts on the element it is opened into.)
      if (!e.metaKey && e.target instanceof Element && e.target.closest('.xterm')) return
      // ⌘, IS THE SETTINGS WINDOW, on Application: the platform's own "preferences" chord.
      // It toggles, as the modal chords below do. Read off the store at press time so the
      // listener is not rebuilt each time the window opens.
      if (e.key === ',') {
        e.preventDefault()
        setSettingsTab(useStore.getState().settingsTab ? null : 'application')
        return
      }
      // Not in PAGE_SHORTCUTS for the reason given there: ⌘P is spelled out because
      // 'p' is a plain key and the map is indexed by `e.key`, so a letter that reads
      // as a route wrapper elsewhere in the app is worth seeing on its own line.
      if (e.key === 'p') {
        e.preventDefault()
        toggleModal('settings')
        return
      }
      // hasOwn, not a bare lookup: `e.key` is whatever the keyboard produced, and
      // an object literal answers to `constructor` and `toString` as readily as to
      // `j`. The guard is what keeps the map a map.
      if (!Object.hasOwn(PAGE_SHORTCUTS, e.key)) return
      const modal = PAGE_SHORTCUTS[e.key]
      e.preventDefault()
      toggleModal(modal)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleModal, setSettingsTab])

  /**
   * A terminal, as a row the column can draw — and the repository heading it opens.
   *
   * Group starts are read from THE LIST BEING DRAWN, never from one global pass: each
   * split pane gets its own filtered array, and a shared pass would leave the right
   * pane opening mid-group with no heading above it.
   *
   * The last group has no repository, so `colors['']` is undefined and the glyph
   * inherits the heading's muted ink. That is the intent, not an oversight: there is
   * no repository to be the colour of.
   */
  const toRows = useCallback((
    list: TerminalWithRepos[],
    activeId: string | null,
    colors: Record<string, string>,
  ): SidebarAgentRow[] => list.map((terminal, index) => {
    const groupKey = groupKeyOf(terminal)
    // A review the skill never named reads what its right column heads with.
    const name = terminal.metadata?.title || reviewerSessionTitle(terminal.metadata) || terminal.name
    const status = sessionStatus(terminal.metadata, terminal.state)
    const label = status && t(status.key, status.params)
    // WHAT IS MARKED: the loader of an agent at work, the bubble of one asking something, the
    // green tick of a prompt it has finished (the turn is theirs again), and a status
    // `marksTheRow` keeps (what waits on the person, and a pull request's every step, grey
    // while it waits on somebody else), which outranks the tick. A sleeping agent's zZ and
    // any other status draw nothing: they stay in the tooltip.
    const marked = marksTheRow(status)
    return {
      id: terminal.id,
      name,
      state: terminal.state,
      step: marked && status && label ? { label, tone: status.tone, mark: status.mark, count: status.count } : undefined,
      // The name first: in the compact column the tooltip is all the row says.
      title: [name, label, terminal.asleep ? t('sidebar.asleep') : undefined].filter(Boolean).join(' · '),
      active: activeId === terminal.id,
      kind: AGENT_KIND[terminal.metadata?.type ?? 'coder'],
      color: terminal.metadata?.color,
      heading: showRepoHeaders && isGroupStart(list, index)
        ? {
          label: groupKey ? repoLabel(groupKey) : t('sidebar.group.noRepository'),
          color: colors[groupKey],
        }
        : undefined,
    }
  }), [showRepoHeaders, t])

  /**
   * One list, or one per pane.
   *
   * TWO ONLY WHEN THERE IS SOMETHING TO SPLIT: with no agents at all the column shows
   * a single header and the empty line under it, rather than two headers over two
   * empty drop zones explaining where to put agents that do not exist.
   *
   * The pane chip is passed in BOTH cases and hidden in the single one, because it
   * holds its width open: the `+` sits flush against the right edge.
   */
  const lists = useMemo<SidebarList[]>(() => {
    const splitting = isSplitMode && terminals.length > 0
    const actions = [sortAction, {
      id: 'new',
      icon: Plus,
      title: t('sidebar.newAgentShortcut', { shortcut: shortcutKey }),
      // ⌘N (pages/Terminals) and the native File menu (App.tsx) dispatch this very
      // same event.
      onClick: () => window.dispatchEvent(new CustomEvent('new-terminal')),
    }]

    if (!splitting) {
      return [{
        id: 'agents',
        label: t('sidebar.agents'),
        pane: { label: t('sidebar.paneLeft'), visible: false },
        actions,
        attention: { label: t('sidebar.needsAttention'), count: attentionCount(ordered) },
        agents: toRows(ordered, activeTerminalId, colorMap),
        onSelectAgent: handleSelectTerminal,
      }]
    }

    return [
      {
        id: 'left',
        label: t('sidebar.agents'),
        pane: { label: t('sidebar.paneLeft') },
        actions,
        attention: { label: t('sidebar.needsAttention'), count: attentionCount(leftTerminals) },
        agents: toRows(leftTerminals, focusedPane === 'primary' ? activeTerminalId : null, splitColorMap),
        emptyHint: t('sidebar.dropAgents'),
        onSelectAgent: handleSelectLeftTerminal,
        draggable: true,
        onAgentDragStart: handleAgentDragStart,
        drop: {
          over: dragOverZone === 'left',
          onDragOver: (e) => handleDragOverZone('left', e),
          onDragLeave: () => setDragOverZone(null),
          onDrop: (e) => handleDropOnZone('left', e),
        },
      },
      {
        id: 'right',
        label: t('sidebar.agents'),
        pane: { label: t('sidebar.paneRight') },
        attention: { label: t('sidebar.needsAttention'), count: attentionCount(rightTerminals) },
        agents: toRows(rightTerminals, focusedPane === 'secondary' ? splitTerminalId : null, splitColorMap),
        // The right zone reports on the PANE and not on its own array: an agent moved
        // out of it leaves the pane empty, and the hint is how it says so.
        emptyHint: rightPaneTerminalIds.length === 0 ? t('sidebar.dropAgents') : undefined,
        onSelectAgent: handleSelectRightTerminal,
        draggable: true,
        onAgentDragStart: handleAgentDragStart,
        drop: {
          over: dragOverZone === 'right',
          onDragOver: (e) => handleDragOverZone('right', e),
          onDragLeave: () => setDragOverZone(null),
          onDrop: (e) => handleDropOnZone('right', e),
        },
      },
    ]
  }, [isSplitMode, terminals.length, sortAction, t, shortcutKey, ordered, activeTerminalId, colorMap, toRows, handleSelectTerminal, leftTerminals, rightTerminals, splitColorMap, focusedPane, splitTerminalId, rightPaneTerminalIds.length, dragOverZone, handleSelectLeftTerminal, handleSelectRightTerminal, handleAgentDragStart, handleDragOverZone, handleDropOnZone])

  /* THE ORDER IS THE ORDER THE WORK HAPPENS IN: you plan something, then you pick it up,
     and the repositories come last. */
  const platformAdmin = useStore((s) => s.platformAdmin)
  const menu = useMemo<MenuSidebarEntry[]>(() => [
    { id: 'plans', icon: NotebookPen, label: t('sidebar.plans'), shortcut: plansShortcutKey, onClick: () => openModal('plans') },
    { id: 'tasks', icon: ListTodo, label: t('sidebar.tasks'), shortcut: tasksShortcutKey, onClick: () => openModal('tasks') },
    accountEntry,
    ...(platformAdmin ? [{ id: 'backoffice', icon: ShieldCheck, label: t('backoffice.title'), onClick: () => openModal('backoffice') }] : []),
  ], [t, plansShortcutKey, tasksShortcutKey, openModal, accountEntry, platformAdmin])

  return (
    <>
      <SidebarColumn
        collapsed={!leftSidebarVisible}
        trafficLights={!fullScreen}
        compact={config?.sidebarCompact === true}
        menuAriaLabel={t('sidebar.menu.aria')}
        listsAriaLabel={t('sidebar.agents')}
        menu={menu}
        lists={lists}
        emptyLabel={t('sidebar.empty')}
        settings={{ title: `${t('accountMenu.settings')} ⌘,`, open: settingsOpen, onClick: () => setSettingsTab('application') }}
        version={update.version ? {
          label: upToDate ? t('accountMenu.upToDate') : `v${update.version}`,
          title: t('accountMenu.version', { version: update.version }),
          check: {
            title: t(update.checking ? 'accountMenu.checking' : 'sidebar.checkUpdates'),
            state: update.checking ? 'checking' : upToDate ? 'done' : 'idle',
            onClick: () => { void update.check() },
          },
        } : undefined}
        account={account && { ...account, open: accountMenuOpen }}
      />
      {leftSidebarVisible && <AccountMenu anchor={accountAnchor} />}
      <LoginScreen isOpen={login.open} onClose={login.onClose} />
    </>
  )
}
