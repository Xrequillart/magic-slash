import { useEffect, useMemo } from 'react'
import { resolveAgentType } from './agent-info-sidebar/utils'
import { AppTitleBar, type TitleBarTitle } from '@ds/desktop'
import { useStore, selectInfoSidebarOpen } from '../store'
import { startAppUpdateSync, useAppUpdate } from '../store/appUpdate'
import { startSetupHealthSync, useSetupHealth } from '../store/setupHealth'
import { statusPanelModel } from './statusPanel/statusRows'
import { useIsFullScreen } from '../hooks/useIsFullScreen'
import { useT } from '../i18n'
import { AccountMenu, useAccountTitleBarControl } from './AccountMenu'
import { StatusPanelMenu } from './StatusPanelMenu'
import { LoginScreen } from './LoginScreen'
import { Activity, BellOff, MessageSquare, SquareTerminal } from '@ds/desktop/icons'
import { useConfig } from '../hooks/useConfig'
import { useZoom } from '../hooks/useZoom'
import { useSessionHistory } from '../hooks/useSessionHistory'
import { resolveDisplayMode } from '../utils/displayMode'
import { DEFAULT_ZOOM } from '../../types'

/**
 * THE BAR IS `AppTitleBar` NOW — `@ds/desktop/AppTitleBar.tsx` — and what is left here is
 * the wiring: the store, the translator, the fullscreen probe and ⌘W.
 *
 * The drawing that used to live here went whole, four inline SVGs included. Those SVGs
 * are gone rather than moved: a panel with three rules down one edge was a custom vector
 * standing in for a state, and the component says the same thing with lucide's own
 * `PanelLeftOpen`/`PanelLeftClose` pair — the chevron points at the edge the panel would
 * fold into, so the mark announces what the CLICK does instead of what the panel is.
 * `ButtonIcon`'s `active` carries the state that the old icon was also trying to carry.
 *
 * The showcase site's `AppWindowMockup` had copied those SVGs path for path. It renders
 * the component now, so the drawing and the app cannot disagree again.
 *
 * THE VIEW SWITCH IS GONE from the bar too: the split view is turned on by ⌘/ and by the
 * switch on Settings → Split view, both of which turn it on outright rather than only
 * allowing it.
 *
 * THE CODER/PLANNER SWITCH IS GONE from the bar — the product's call, it earned nothing
 * there. What a new agent is now answers in Settings → Application, and `canChangeAgentType`,
 * the gate the bar's switch read, went with the last surface that called it.
 */

export function TitleBar() {
  const t = useT()
  const { terminals, activeTerminalId, leftSidebarVisible, toggleInfoSidebar, toggleLeftSidebar, openCloseAgentModal, isSplitMode, splitTerminalId, focusedPane } = useStore()
  // Per AGENT, not per window: the toggle reports the inspected agent's own state,
  // so switching agents moves this button with them.
  const infoSidebarOpen = useStore(selectInfoSidebarOpen)
  const setDisplayMode = useStore((s) => s.setDisplayMode)
  const isFullScreen = useIsFullScreen()
  // Absent means never chosen, which is on — the reading the main process makes.
  const { config } = useConfig()
  const notificationsOff = config?.notifications?.enabled === false
  const activeTerminal = terminals.find((t) => t.id === activeTerminalId)
  const splitTerminal = terminals.find((t) => t.id === splitTerminalId)

  // The agent the close button acts on is the one being INSPECTED, which in split
  // mode is whichever pane has focus — the same rule the info sidebar uses, so the
  // button and the panel never disagree about which agent is on screen. AT ANY STEP:
  // archiving is never gated on the workflow's status, the confirmation dialog is the
  // only guard.
  const inspectedTerminal = isSplitMode && focusedPane === 'secondary' ? splitTerminal : activeTerminal
  const closeableTerminal = inspectedTerminal ?? null
  // The info sidebar's header has the archive button for a coder. The bar keeps it for when
  // that header is not there: the panel folded away, or a planner, whose column has none.
  const archiveInSidebar = infoSidebarOpen && resolveAgentType(inspectedTerminal?.metadata?.type) === 'coder'

  // ⌘W lives here rather than in the sidebar now that the button does: it used to be
  // gated on the info sidebar being open, which meant the shortcut silently did
  // nothing with the sidebar collapsed even though the agent was perfectly closeable.
  useEffect(() => {
    if (!closeableTerminal) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'w' || !(e.metaKey || e.ctrlKey)) return
      // Ctrl+W inside a terminal is readline's delete-previous-word, and the terminal
      // is where this app spends most of its focus. A window-level handler that
      // preventDefaults it would take that keystroke away from the shell and put an
      // archive dialog in its place — so a CTRL chord aimed at xterm is left to xterm.
      // ⌘W is not: nothing in the shell listens for it, and gating it on focus killed
      // the shortcut everywhere it was actually used.
      // (`.xterm` is the class the library puts on the element it is opened into.)
      if (!e.metaKey && e.target instanceof Element && e.target.closest('.xterm')) return
      e.preventDefault()
      openCloseAgentModal({
        terminalId: closeableTerminal.id,
        terminalName: closeableTerminal.name,
      })
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closeableTerminal, openCloseAgentModal])

  // THE SETTINGS WINDOW is the store's: ⌘, opens it from a window-level listener in
  // `Sidebar`, ⇧⌘A below and the "Notifications off" notice open it from here.
  const setSettingsTab = useStore((s) => s.setSettingsTab)

  // THE STATUS SHEET is the store's, beside the account dropdown (see `setStatusPanelOpen`).
  const statusPanelOpen = useStore((s) => s.statusPanelOpen)
  const setStatusPanelOpen = useStore((s) => s.setStatusPanelOpen)

  // ITS BADGE (#379): the rows the sheet would show in red or orange, counted with the
  // sheet shut. The readings follow the main process's background check from here, the
  // one component mounted for as long as the window is; `statusPanelModel` decides what
  // counts, so the badge and the panel cannot disagree.
  useEffect(() => startSetupHealthSync(), [])
  // The app's own update counts too (#380): a release downloaded and postponed stays in sight.
  useEffect(() => startAppUpdateSync(), [])
  const healthSetup = useSetupHealth((s) => s.setup)
  const healthSetupFailed = useSetupHealth((s) => s.setupFailed)
  const healthMcp = useSetupHealth((s) => s.mcp)
  const healthGh = useSetupHealth((s) => s.gh)
  const appVersion = useAppUpdate((s) => s.version)
  const appStatus = useAppUpdate((s) => s.status)
  const appPending = useAppUpdate((s) => s.pending)
  const statusIssues = useMemo(
    () => statusPanelModel({
      setup: healthSetup,
      setupFailed: healthSetupFailed,
      mcp: healthMcp,
      gh: healthGh,
      app: { version: appVersion, status: appStatus, pending: appPending },
    }).issues,
    [healthSetup, healthSetupFailed, healthMcp, healthGh, appVersion, appStatus, appPending],
  )

  // THE ACCOUNT — the label at the far right, the element its dropdown hangs from, and
  // the login overlay the signed-out label needs. Closing the dropdown when the settings
  // window opens is the store's, not this file's, so a surface that opens the window
  // from somewhere else cannot forget to.
  const { account, anchor: accountAnchor, login } = useAccountTitleBarControl()

  // THE INTERFACE SCALE, shown only while it is not 100%: a window nobody resized has
  // nothing to say about it. Rounded the way Settings → Appearance prints it, which also
  // absorbs a factor that arrives as 0.9999. The click puts it back.
  const { zoom, set: setZoom } = useZoom()

  // ⌘E FLIPS THE INSPECTED AGENT between its chat and its terminal, the view switch's own
  // click. ⇧⌘A opens the settings window on the account, and puts it away again. Ctrl
  // aimed at a terminal is the shell's (Ctrl+E is end-of-line in readline), the same
  // guard as ⌘W above.
  const settingsTab = useStore((s) => s.settingsTab)
  const viewTerminal = inspectedTerminal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) return
      if (!e.metaKey && e.target instanceof Element && e.target.closest('.xterm')) return
      const key = e.key.toLowerCase()
      if (key === 'e' && !e.shiftKey && !e.altKey && viewTerminal) {
        e.preventDefault()
        setDisplayMode(viewTerminal.id, resolveDisplayMode(viewTerminal, config) === 'chat' ? 'terminal' : 'chat')
        return
      }
      if (key === 'a' && e.shiftKey && !e.altKey) {
        e.preventDefault()
        setSettingsTab(settingsTab ? null : 'account')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [viewTerminal, config, setDisplayMode, settingsTab, setSettingsTab])

  // The agent's Claude Code sessions, beside its view switch: one of them resumed in place.
  const history = useSessionHistory(inspectedTerminal?.id)
  const zoomPercent = Math.round(zoom * 100)

  // One title normally, two when the window is split: the component draws a rule between
  // the pair and dims whichever is not being typed into.
  const titles: TitleBarTitle[] = []
  if (activeTerminal) {
    titles.push({
      id: activeTerminal.id,
      label: activeTerminal.metadata?.title || activeTerminal.name,
      focused: focusedPane === 'primary',
    })
  }
  if (isSplitMode && splitTerminal) {
    titles.push({
      id: splitTerminal.id,
      label: splitTerminal.metadata?.title || splitTerminal.name,
      focused: focusedPane === 'secondary',
    })
  }

  return (
    <>
    <AppTitleBar
      // In native fullscreen the traffic lights are gone, and their gutter with them.
      trafficLightGutter={!isFullScreen}
      left={{
        open: leftSidebarVisible,
        title: t('titlebar.toggleAgentsList'),
        onToggle: () => toggleLeftSidebar(),
      }}
      // THE VIEW SWITCH IS GONE FROM THE BAR: ⌘/ toggles the split from `App.tsx`, and
      // Settings → Split view has the switch.
      titles={titles}
      // The agent's view, beside its archive: the mark is where the click takes you.
      history={history}
      view={inspectedTerminal ? (resolveDisplayMode(inspectedTerminal, config) === 'chat'
        ? { icon: SquareTerminal, title: `${t('chat.mode.toTerminal')} ⌘E`, onClick: () => setDisplayMode(inspectedTerminal.id, 'terminal') }
        : { icon: MessageSquare, title: `${t('chat.mode.toChat')} ⌘E`, onClick: () => setDisplayMode(inspectedTerminal.id, 'chat') }
      ) : undefined}
      action={closeableTerminal && !archiveInSidebar ? {
        label: t('agentInfo.closeAgent'),
        title: `${t('agentInfo.closeAgent')} ⌘W`,
        onClick: () => openCloseAgentModal({
          terminalId: closeableTerminal.id,
          terminalName: closeableTerminal.name,
        }),
      } : undefined}
      // The info panel's toggle is the one control here that depends on there being an
      // agent at all: with an empty window there is nothing for it to show.
      right={terminals.length > 0 ? {
        open: infoSidebarOpen,
        title: t('titlebar.info'),
        onToggle: () => toggleInfoSidebar(),
      } : undefined}
      // Standing while notifications are off, and pressing it opens Settings on the page
      // that holds the switch.
      notice={notificationsOff ? {
        label: t('controlCenter.notificationsOff'),
        title: t('controlCenter.notificationsOff'),
        icon: BellOff,
        onClick: () => setSettingsTab('notifications'),
      } : undefined}
      // Where the quick settings' sliders stood, and where the platform keeps its own
      // Control Center: the machine's readiness for the skills. The sheet it pulls down
      // is `StatusPanelMenu`, portalled to the body and starting UNDER the bar, so this
      // button is still there to put it away. ⌘, stays on Settings.
      settings={{
        open: statusPanelOpen,
        title: t('statusPanel.title'),
        icon: Activity,
        onToggle: () => setStatusPanelOpen(!statusPanelOpen),
        // Nothing drawn at zero: the component's rule.
        badge: { count: statusIssues, label: t('statusPanel.badge') },
      }}
      zoom={zoomPercent !== 100 ? {
        label: `${zoomPercent}%`,
        title: t('settings.appearance.zoomReset'),
        onClick: () => setZoom(DEFAULT_ZOOM),
      } : undefined}
      // Last in the bar, where the platform keeps its own account: the person, and the
      // sheet of everything they are signed in to.
      account={account}
    />
    <StatusPanelMenu />
    <AccountMenu anchor={accountAnchor} />
    {/* Signed out with the cloud on, the label is a way in — see `useAccountTitleBarControl`.
        Rendered here because the hook hands back state, not overlays. */}
    <LoginScreen isOpen={login.open} onClose={login.onClose} />
    </>
  )
}
