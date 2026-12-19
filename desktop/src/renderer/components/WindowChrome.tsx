import { useEffect } from 'react'
import { useStore } from '../store'
import { startAppUpdateSync } from '../store/appUpdate'
import { startSetupHealthSync } from '../store/setupHealth'
import { useConfig } from '../hooks/useConfig'
import { resolveDisplayMode } from '../utils/displayMode'
import { StatusPanelMenu } from './StatusPanelMenu'

/**
 * What belongs to the window rather than to a page, with no bar to carry it: the app has no
 * title bar. The window is dragged by the top of the left sidebar and by the discussion's
 * header, and the macOS buttons stand over that sidebar.
 *
 * It draws only the Magic Slash status sheet. The rest is effects: the macOS buttons that
 * leave with the left sidebar, the background readings behind the status button's badge, and
 * the shortcuts that act on the window's agent (⌘W, ⌘E, ⇧⌘A).
 */
export function WindowChrome() {
  const terminals = useStore((s) => s.terminals)
  const activeTerminalId = useStore((s) => s.activeTerminalId)
  const isSplitMode = useStore((s) => s.isSplitMode)
  const splitTerminalId = useStore((s) => s.splitTerminalId)
  const focusedPane = useStore((s) => s.focusedPane)
  const leftSidebarVisible = useStore((s) => s.leftSidebarVisible)
  // The file drawer floats over the whole window, the buttons' corner included.
  const drawerOpen = useStore((s) => s.review !== null || s.selectedFile !== null)
  const openCloseAgentModal = useStore((s) => s.openCloseAgentModal)
  const setDisplayMode = useStore((s) => s.setDisplayMode)
  const settingsTab = useStore((s) => s.settingsTab)
  const setSettingsTab = useStore((s) => s.setSettingsTab)
  const { config } = useConfig()

  // The agent being INSPECTED: in split mode, whichever pane has focus, the rule the info
  // sidebar uses too.
  const inspectedId = isSplitMode && focusedPane === 'secondary' ? splitTerminalId : activeTerminalId
  const inspected = terminals.find((terminal) => terminal.id === inspectedId)

  // Put back on the way out: a screen with no left sidebar (setup, sign-in) keeps its buttons.
  // Hidden too while the file drawer is open: its sheet covers the corner they stand in.
  useEffect(() => {
    void window.electronAPI.window.setButtonsVisible(leftSidebarVisible && !drawerOpen)
    return () => { void window.electronAPI.window.setButtonsVisible(true) }
  }, [leftSidebarVisible, drawerOpen])

  // Here because this is mounted for as long as the window is: the status button's badge
  // counts the app's setup and its own update (#379, #380) with the sheet shut.
  useEffect(() => startSetupHealthSync(), [])
  useEffect(() => startAppUpdateSync(), [])

  // ⌘W, and the File menu's "Archive session".
  useEffect(() => {
    if (!inspected) return
    const archive = () => openCloseAgentModal({ terminalId: inspected.id, terminalName: inspected.name })
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'w' || !(e.metaKey || e.ctrlKey)) return
      // Ctrl+W inside a terminal is readline's delete-previous-word, so a CTRL chord aimed at
      // xterm is left to it. ⌘W is not: nothing in the shell listens for it.
      // (`.xterm` is the class the library puts on the element it is opened into.)
      if (!e.metaKey && e.target instanceof Element && e.target.closest('.xterm')) return
      e.preventDefault()
      archive()
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('archive-session', archive)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('archive-session', archive)
    }
  }, [inspected, openCloseAgentModal])

  // ⌘E flips the inspected agent between its chat and its terminal, the discussion header's
  // own switch. ⇧⌘A opens the settings window on the account, and puts it away again. Ctrl
  // aimed at a terminal is the shell's, the same guard as ⌘W above.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) return
      if (!e.metaKey && e.target instanceof Element && e.target.closest('.xterm')) return
      const key = e.key.toLowerCase()
      if (key === 'e' && !e.shiftKey && !e.altKey && inspected) {
        e.preventDefault()
        setDisplayMode(inspected.id, resolveDisplayMode(inspected, config) === 'chat' ? 'terminal' : 'chat')
        return
      }
      if (key === 'a' && e.shiftKey && !e.altKey) {
        e.preventDefault()
        setSettingsTab(settingsTab ? null : 'account')
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [inspected, config, setDisplayMode, settingsTab, setSettingsTab])

  return <StatusPanelMenu />
}
