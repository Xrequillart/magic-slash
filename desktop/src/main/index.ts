import { app, BrowserWindow, Notification, ipcMain, dialog, Menu, shell, globalShortcut, powerMonitor } from 'electron'
import { join } from 'path'
import { setupConfigHandlers } from './ipc/config-handlers'
import { setupRepoHandlers } from './ipc/repo-handlers'
import { setupTerminalHandlers, cleanupTerminals, submitToTerminal, interruptTerminal } from './ipc/terminal-handlers'
import { setChatListener, setInterruptListener, watchTranscript } from './chat/transcript-watcher'
import { chatPush } from './chat/chat-push'
import { commandEnded, commandStarting } from './chat/command-diff'
import { startStatusServer, stopStatusServer, setStateCallback, setMetadataCallback, setCommandStartCallback, setCommandEndCallback, setCommandDiffCallback, setRepositoriesCallback, setUsageCallback, setSkillCallback, setQuestionCallback, setAskCallback, setClearQuestionCallback, setConfigProvider, setAgentProvider, setWorkflowProvider, setWorkflowNextProvider, setWorkflowActionProvider, setCustomSkillContextProvider, setUserPromptListener, setWorktreeFilesWriter, setPRUrlCallback, setSpecPathCallback, setPlanSpecCallback, setToVerifyCallback, setReviewSheetCallback, setPlanPathCallback, setPlanTicketsCallback, setReporterCheck } from './hooks/status-server'
import { ingestQuestionPayload, getPendingQuestion, clearPendingQuestion, setPendingQuestionListener, holdAsk, answerHeld, holdsTheTurn } from './questions/pending-questions'
import { answerPendingQuestion } from './questions/answer-question'
import { recordSkillInvocation } from './usage/skill-invocations'
import { installShellIntegration } from './hooks/shell-integration'
import { configureClaudeHooks, configureStatusLine } from './hooks/claude-hooks-config'
import { setStatusServerPort, setInnerStatusLine, updateTerminalStateFromHook, updateTerminalMetadataFromHook, updateTerminalUsageFromHook, updateTerminalRepositoriesFromHook, settleInterruptedTurn, writeToTerminal, getTerminalBuffer, isAgentClaude, getTerminal, startIdleSleep } from './pty/terminal-manager'
import type { MenuCommand, TerminalMetadata, TerminalUsage, TrayAnswerChoice, TrayAnswerResult, TrayState, TrayUpdate } from '../types'
import { setupAutoUpdater, setUpdaterMainWindow, checkForUpdatesOnStartup, checkForUpdates, isUpdating, getUpdateStatus } from './updater'
import { updateSkills } from './skills-updater'
import { listingEntries, setupSkillsHandlers } from './ipc/skills-handlers'
import { setupScriptHandlers } from './ipc/script-handlers'
import { healthReporter, setupHealth, setupSetupHandlers } from './ipc/setup-handlers'
import { setupConnectivityHandlers } from './ipc/connectivity-handlers'
import { setupAppearanceHandlers } from './ipc/appearance-handlers'
import { setStore } from './store/Store'
import { CloudStore } from './store/CloudStore'
import { recordPlanSession, schedulePlanSpecUpload, setPlanSessionListener, syncPlanTickets } from './store/plan-sync'
import { readConfig, writeConfig, updateRepositoryWorktreeFilesSettings } from './config/config'
import { archiveLegacyConfig } from './config/legacy-cleanup'
import { expandPath } from './config/validation'
import { resolveRepoIds } from '../repoMatch'
import { buildWorkflowPayload } from '../workflow/payload'
import { buildSkillContext } from '../workflow/skillContext'
import { applyActionPolicy, applyChainPolicy, buildWorkflowNext } from '../workflow/next'
import { ChainCounter } from '../workflow/chainCounter'
import { hasSkillIn } from './skill-copy'
import { resolveWorkflowSettings } from '../types'
import * as os from 'os'
import { workflowForRepo } from './workflow/workflows'
import { readAgents, rendererMetadataPatch } from './config/agents'
import { collectToVerify, refreshedToVerify } from './store/to-verify-file'
import { refreshedToReview } from './store/to-review-file'
import { reviewSheetUpdate } from './store/review-file'
import { readAgentPlan } from './store/plan-file'
import { TrayManager } from './tray/tray-manager'
import { AgentStateAggregator } from './tray/agent-state-aggregator'
import { destroyPopover, hidePopover, resizePopover } from './windows/popover-window'
import { hideQuickLaunch, resizeQuickLaunch, destroyQuickLaunch } from './windows/quick-launch-window'
import { followRemoteSpotlightChanges, reRegisterSpotlightShortcut } from './spotlight-shortcut'
import { initAppearance, applyZoom, onLanguageChanged, setZoomWindow, stepZoom, currentTheme, themeBackground, setThemedWindow } from './appearance'
import { t } from './i18n'
import { setupProfileHandlers } from './ipc/profile-handlers'
import { setupUsageHandlers } from './ipc/usage-handlers'
import { setupAuthHandlers } from './ipc/auth-handlers'
import { setupJiraHandlers } from './ipc/jira-handlers'
import { setupOrgHandlers } from './ipc/org-handlers'
import { setupAdminHandlers } from './ipc/admin-handlers'
import { setupPlansHandlers } from './ipc/plans-handlers'
import { setupTasksHandlers } from './ipc/tasks-handlers'
import { setupRemoteHandlers } from './ipc/remote-handlers'
import { stopOrgAgentsRealtime } from './cloud/realtime'
import { closePlanLive } from './cloud/plan-live'
import { notifyRemoteChat, notifyRemoteState, notifyRemoteUsage, setRemoteAnswerer, setRemoteCommandLister, setRemotePrompter, setRemoteStopper, stopRemoteRelay } from './remote/relay'
import { runRemotePrompt, runRemoteStop } from './remote/agent-control'
import type { CommandOutcome } from './remote/commands'
import { PRReviewWatcher } from './pr-review-watcher/watcher'
import { setupPRReviewHandlers } from './ipc/pr-review-handlers'
import { setupReengagementNotifications } from './notifications/reengagement'
import { DailyDigestScheduler } from './notifications/daily-digest'

let mainWindow: BrowserWindow | null = null
let isQuitting = false
let forceQuit = false
let trayManager: TrayManager | null = null
let aggregator: AgentStateAggregator | null = null
let prReviewWatcher: PRReviewWatcher | null = null
let dailyDigest: DailyDigestScheduler | null = null

// Electron derives userData from the app name, which both builds resolve to
// `magic-slash-desktop` (desktop/package.json's `name`; `build.productName` only names
// the .app bundle). So they share userData AND the instance lock it holds: without
// moving the dev build first, the lock below would turn `npm run desktop` into a no-op
// whenever the installed app is running. Must happen before the app is ready.
if (process.env.VITE_DEV_SERVER_URL) {
  app.setPath('userData', `${app.getPath('userData')}-dev`)
}

/**
 * One instance per build.
 *
 * Two of them hydrate the same session and restore the same agent roster, then write
 * it to the same rows — that is how agents ended up duplicated (issue #179). Claimed
 * here, at module scope, so the loser quits before whenReady() builds a store or opens
 * the status server. The dev build has its own userData (above) and so its own lock:
 * this never stops a developer from running dev alongside the installed app.
 */
const hasInstanceLock = app.requestSingleInstanceLock()
if (!hasInstanceLock) {
  app.quit()
} else {
  // A second launch means the user wants the window, not another process.
  app.on('second-instance', revealMainWindow)
}

function createMenu() {
  const isMac = process.platform === 'darwin'

  const template: Electron.MenuItemConstructorOptions[] = [
    // App menu (macOS only)
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              // Reveals the window first: the result lands in the sidebar's update
              // row, which is worth nothing behind a hidden window.
              {
                label: t('menu.checkUpdates'),
                click: () => { revealMainWindow(); void checkForUpdates() },
              },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const, accelerator: '' },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              // NOT `role: 'quit'`. That role's Cmd+Q never quit either — `before-quit`
              // turns it into a hide while the tray lives — so the role's label promised
              // something it did not do. These two split it in half and each says what
              // it does: close the window, or actually leave.
              {
                label: t('menu.closeWindow'),
                accelerator: 'CmdOrCtrl+Q',
                click: () => mainWindow?.close(),
              },
              {
                label: t('menu.quitApp'),
                click: () => { forceQuit = true; app.quit() },
              },
            ],
          },
        ]
      : []),
    // File menu — the destinations the sidebar offers, reachable from the
    // menu bar too. No accelerators on purpose: Cmd+N is already handled in the
    // renderer (Terminals/index.tsx), where it knows which pane has focus, and a
    // menu accelerator would swallow that keystroke and lose the split-view case.
    {
      label: t('menu.file'),
      submenu: [
        { label: t('menu.newAgent'), click: () => sendMenuCommand('new-agent') },
        { label: t('menu.archiveSession'), click: () => sendMenuCommand('archive-session') },
        { type: 'separator' as const },
        { label: t('menu.plans'), click: () => sendMenuCommand('plans') },
        { label: t('menu.tasks'), click: () => sendMenuCommand('tasks') },
        { label: t('menu.account'), click: () => sendMenuCommand('account') },
        ...(isMac
          ? []
          : [{ type: 'separator' as const }, { role: 'quit' as const }]),
      ],
    },
    // Edit menu
    {
      label: t('menu.edit'),
      submenu: [
        { role: 'undo' as const },
        { role: 'redo' as const },
        { type: 'separator' as const },
        { role: 'cut' as const },
        { role: 'copy' as const },
        { role: 'paste' as const },
        { role: 'selectAll' as const },
      ],
    },
    // View menu
    {
      label: t('menu.view'),
      submenu: [
        { role: 'reload' as const },
        { role: 'forceReload' as const },
        // Include toggleDevTools only in dev mode
        ...(process.env.VITE_DEV_SERVER_URL ? [{ role: 'toggleDevTools' as const }] : []),
        { type: 'separator' as const },
        // Not the built-in zoom roles: those change the factor behind the app's
        // back, so nothing would be saved and Settings would show a stale value.
        { label: t('menu.actualSize'), accelerator: 'CmdOrCtrl+0', click: () => applyZoom(1) },
        { label: t('menu.zoomIn'), accelerator: 'CmdOrCtrl+Plus', click: () => stepZoom(1) },
        { label: t('menu.zoomOut'), accelerator: 'CmdOrCtrl+-', click: () => stepZoom(-1) },
        { type: 'separator' as const },
        // No accelerators, as in the File menu: ⌘B and ⌘I are the renderer's.
        { label: t('menu.toggleSessions'), click: () => sendMenuCommand('toggle-sessions') },
        { label: t('menu.toggleInfo'), click: () => sendMenuCommand('toggle-info') },
        { type: 'separator' as const },
        { role: 'togglefullscreen' as const },
      ],
    },
    // Window menu
    {
      label: t('menu.window'),
      submenu: [
        { role: 'minimize' as const },
        { role: 'zoom' as const },
        ...(isMac
          ? [
              { type: 'separator' as const },
              { role: 'front' as const },
            ]
          : []),
      ],
    },
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

// The macOS window buttons, which leave with the left sidebar they stand over.
let windowButtonsVisible = true

function applyWindowButtons() {
  if (process.platform !== 'darwin' || !mainWindow || mainWindow.isDestroyed()) return
  mainWindow.setWindowButtonVisibility(windowButtonsVisible)
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    titleBarStyle: 'hidden',
    // LEAVE THIS ALONE. It was moved once, to centre the lights in a bar whose height
    // had been raised to meet them, and the result was wrong on sight: these are macOS's
    // own widgets and the corner they sit in is the one every other Mac app puts them
    // in. Vertical centring in whatever bar happens to be underneath is not a property
    // anybody was missing.
    trafficLightPosition: { x: 16, y: 12 },
    // OPAQUE, in the theme's own ground. It sat on macOS's blurred `fullscreen-ui`
    // vibrancy once, under a translucent wash per theme; every panel has since grown a
    // ground of its own, the blur showed through nowhere it helped, and it made the same
    // theme look different on every desktop picture. The colour is set here too, not
    // only by the page, so the window never flashes another one before the first paint.
    backgroundColor: themeBackground(currentTheme()),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
      // sandbox: false is required because the preload script needs access to
      // Node.js APIs (child_process, fs, path) for node-pty terminal management.
      // Security mitigations: contextIsolation=true prevents renderer from accessing
      // Node globals, nodeIntegration=false blocks require() in renderer, and all
      // IPC is mediated through contextBridge in preload/index.ts.
      sandbox: false,
    },
  })

  // The interface scale applies to this window only — the popover and quick
  // launch are sized for their content.
  setZoomWindow(mainWindow)
  setThemedWindow(mainWindow)

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  // In development, load from Vite dev server
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
    mainWindow.webContents.openDevTools()
  } else {
    // In production, load the built files
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // Close-to-tray: hide window instead of closing when tray is active
  mainWindow.on('close', (event) => {
    if (!isQuitting && trayManager) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // In native fullscreen macOS hides the traffic lights, so the room the left sidebar
  // keeps for them becomes a hole. The renderer closes it, and only the main process
  // knows when to.
  const sendFullScreen = (isFullScreen: boolean) => {
    mainWindow?.webContents.send('window:fullscreen-changed', isFullScreen)
  }
  mainWindow.on('enter-full-screen', () => sendFullScreen(true))
  mainWindow.on('leave-full-screen', () => {
    sendFullScreen(false)
    applyWindowButtons()
  })
  // A reloaded page starts over, and asks again once its left sidebar is known.
  mainWindow.webContents.on('did-start-navigation', (details) => {
    if (!details.isMainFrame || details.isSameDocument) return
    windowButtonsVisible = true
    applyWindowButtons()
  })


  // Intercept navigation to external URLs and open them in the default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // Open external URLs in the default browser
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  // Prevent navigation away from the app
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const appUrl = process.env.VITE_DEV_SERVER_URL || 'file://'
    if (!url.startsWith(appUrl)) {
      event.preventDefault()
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url)
      }
    }
  })
}

// Setup IPC handlers
function setupHandlers() {
  setupConfigHandlers()
  // Cloning an org repo into place — the other half of "bind a local folder",
  // for the invitee who does not have one yet.
  setupRepoHandlers()
  setupAppearanceHandlers()
  setupSkillsHandlers()
  setupScriptHandlers(() => mainWindow)
  // Machine setup (prerequisites, MCP servers, integrations) — what the install
  // script used to do. The automatic half runs from the connectivity gate, which is
  // where the hydrated config is available; these handlers serve the UI.
  setupSetupHandlers(() => mainWindow)
  // And its background check (#379), so the Connections page opens on what the servers last
  // answered. The first run waits for the machine setup (see connectivity-handlers.ts), with
  // a fallback for an app that never signs in; then every 30 minutes.
  setupHealth.start()
  setupProfileHandlers()
  setupUsageHandlers()
  // Cloud is MANDATORY: auth + organization + connectivity gate. The renderer
  // blocks the whole app behind these until the backend reports 'ok'.
  setupAuthHandlers(() => mainWindow)
  // The user's OWN Atlassian account, connected by SSO from Settings. Registers the
  // loopback `/jira/callback` route as well as the three channels: the flow finishes
  // in the browser, so the credential arrives long after `jira:connect` returned.
  setupJiraHandlers(() => mainWindow)
  setupOrgHandlers()
  setupAdminHandlers()
  // The Plans page's read of `/magic:plan` sessions. The list is pull-only: it reads on
  // open, and again when the reader retries a read that failed. ONE open plan is live
  // (#306, 20260929110000): the page asks for it through `plans:live:open`, and the
  // channels are joined on demand by `cloud/plan-live.ts`, so there is still nothing to
  // start here.
  setupPlansHandlers()
  // The Tasks page's backlog read. No poller behind it: the page reads on open and
  // on an explicit reload, so there is nothing to start here beyond the channel.
  setupTasksHandlers()
  // Remote access (#352): the settings page's switch, pairing and devices. The relay itself
  // is joined by the connectivity gate on 'ok', only while remote mode is on.
  setupRemoteHandlers(() => mainWindow)
  setupConnectivityHandlers(() => mainWindow)
  // Notification callback - only show when window is not focused.
  //
  // Also the master switch: every producer in the app (agent states, PR review
  // watcher, re-engagement, daily digest) funnels through here, so one check
  // silences all of them — including the kinds that have no switch of their own.
  // The config is re-read per notification rather than captured, so the switch
  // takes effect immediately and survives a remote settings change.
  const notificationCallback = (title: string, body: string) => {
    if (readConfig().notifications?.enabled === false) return
    if (Notification.isSupported() && mainWindow && !mainWindow.isFocused()) {
      const notification = new Notification({ title, body })
      notification.on('click', () => {
        if (mainWindow) {
          mainWindow.show()
          mainWindow.focus()
        }
      })
      notification.show()
    }
  }

  setupTerminalHandlers(
    () => mainWindow,
    notificationCallback,
    // Agent change callback - update tray state
    () => { if (aggregator) aggregator.update() },
    // Any runtime state change, a PTY exit included: the paired phones hear it at once.
    () => notifyRemoteState(),
  )
  // Agents left alone a quarter hour give their Claude Code's memory back (idle-sleep.ts).
  startIdleSleep()

  // Initialize PR review watcher and its IPC handlers
  prReviewWatcher = new PRReviewWatcher(
    () => mainWindow,
    notificationCallback,
  )
  setupPRReviewHandlers(prReviewWatcher)

  // Re-engagement notifications: subscribe to the org-agents realtime stream and
  // notify when a colleague picks up a shared ticket or one of the user's PRs
  // goes to changes-requested. Fires through the same focus-guarded callback.
  setupReengagementNotifications(notificationCallback)

  // Optional daily team digest (opt-in — Config.dailyDigest.enabled). Started
  // unconditionally; it re-reads the flag at fire time and no-ops when disabled.
  dailyDigest = new DailyDigestScheduler(notificationCallback)

  // Window control handlers
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize()
  })

  ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow?.maximize()
    }
  })

  ipcMain.handle('window:close', () => {
    mainWindow?.close()
  })

  ipcMain.handle('window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false
  })

  ipcMain.handle('window:setButtonsVisible', (_event, visible: boolean) => {
    windowButtonsVisible = visible === true
    applyWindowButtons()
  })

  ipcMain.handle('window:isFullScreen', () => {
    return mainWindow?.isFullScreen() ?? false
  })

  // Shell handlers
  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    await shell.openExternal(url)
  })

  ipcMain.handle('shell:openInVSCode', async (_event, path: string) => {
    const { spawn } = await import('child_process')
    if (process.platform === 'darwin') {
      // macOS: use 'open' command with VSCode app
      spawn('open', ['-a', 'Visual Studio Code', path], { detached: true, stdio: 'ignore' }).unref()
    } else if (process.platform === 'win32') {
      // Windows: use 'code' from typical install location or PATH
      spawn('cmd', ['/c', 'code', path], { detached: true, stdio: 'ignore' }).unref()
    } else {
      // Linux: use 'code' command
      spawn('code', [path], { detached: true, stdio: 'ignore' }).unref()
    }
  })

  // Dialog handlers
  ipcMain.handle('dialog:openFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory'],
      title: t('dialog.selectRepository')
    })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return result.filePaths[0]
  })

  // Tray IPC handlers
  setupTrayHandlers()

  // Quick Launch IPC handlers
  setupQuickLaunchHandlers()

  // Auto-start IPC handler
  ipcMain.handle('config:setAutoStart', async (_event, { enabled }: { enabled: boolean }) => {
    // `openAsHidden` is gone since Electron 31: macOS 13 had stopped honouring it anyway.
    app.setLoginItemSettings({ openAtLogin: enabled })
    const config = readConfig()
    config.autoStartAtLogin = enabled
    writeConfig(config)
    return config
  })

  ipcMain.handle('config:getAutoStart', async () => {
    const settings = app.getLoginItemSettings()
    return settings.openAtLogin
  })
}

/**
 * Bring the app back to the front, rebuilding the window if it is gone.
 *
 * The two ways a user asks for that — clicking the dock icon ('activate') and
 * relaunching an app that already holds the instance lock ('second-instance') —
 * want exactly the same thing, so they share this rather than each keeping their
 * own copy of "show it, or create it and re-point the updater at it".
 */
function revealMainWindow(): void {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    focusMainWindow()
    return
  }
  createWindow()
  // Terminal sessions are restored by the connectivity gate once the backend is
  // reachable + hydrated (see connectivity-handlers.ts), not here.
  if (mainWindow) setUpdaterMainWindow(mainWindow)
}

/**
 * Hand a menu item's intent to the renderer, which owns the state it acts on.
 *
 * Reveals the window first — the menu bar is reachable with the window hidden,
 * and opening Skills into a window nobody can see is not an outcome. When that
 * reveal had to build the window from scratch the renderer is not listening yet,
 * so the send waits for the load rather than firing into a page that will replace
 * itself a moment later.
 */
function sendMenuCommand(command: MenuCommand): void {
  revealMainWindow()
  const win = mainWindow
  if (!win || win.isDestroyed()) return

  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed()) win.webContents.send('menu:command', command)
    })
    return
  }
  win.webContents.send('menu:command', command)
}

/** Show and focus the main window, then run an optional callback. */
function focusMainWindow(callback?: (win: BrowserWindow) => void): void {
  if (!mainWindow) return
  mainWindow.show()
  mainWindow.focus()
  callback?.(mainWindow)
}

/** Collapse the updater's six states onto the ones the panel's header can show. */
function trayUpdate(): TrayUpdate {
  const status = getUpdateStatus()
  switch (status.type) {
    case 'checking': return { phase: 'checking' }
    // Folded into 'downloading' at 0%: with autoDownload on, a release being found
    // IS a transfer starting, so the spinner is the truth rather than the lie it
    // used to be back when the fetch waited on a click.
    case 'available': return { phase: 'downloading', percent: 0 }
    case 'downloading': return { phase: 'downloading', percent: Math.round(status.progress) }
    case 'downloaded': return { phase: 'ready', version: status.version }
    case 'error': return { phase: 'error' }
    default: return { phase: 'idle' }
  }
}

/**
 * Answer an agent's pending question: the one path the menu bar panel and the paired
 * iPhones (remote/relay.ts) share, so a phone's answer meets the same token check and the
 * same keystrokes as a click on the Mac.
 *
 * The decision itself lives in `answerPendingQuestion` so it can be unit-tested; this
 * only supplies the store and the PTY.
 */
async function answerQuestion(id: string, token: string, choice: TrayAnswerChoice): Promise<TrayAnswerResult> {
  // Awaited: the answer is typed one keypress at a time, spaced, because the TUI
  // drops all but one event out of a single burst — see answer-keys.ts.
  const result = await answerPendingQuestion(id, token, choice, {
    getQuestion: getPendingQuestion,
    answerHeld,
    write: writeToTerminal,
    clear: clearPendingQuestion,
  })
  // Refresh the tray immediately: the agent's state is hook-driven and will not
  // leave `waiting` on its own just because we typed.
  if (result.ok) aggregator?.update()
  return result
}

/**
 * A paired iPhone's verified `prompt` (remote/PROTOCOL.md §10): typed through the desktop
 * chat's own sequence, `submitToTerminal`, after the checks of `runRemotePrompt`.
 */
function promptFromRemote(id: string, text: string, stillWanted: () => boolean): Promise<CommandOutcome> {
  return runRemotePrompt(id, text, {
    state: (terminalId) => getTerminal(terminalId)?.state,
    hasQuestion: (terminalId) => getPendingQuestion(terminalId) !== undefined,
    submit: submitToTerminal,
  }, stillWanted)
}

/**
 * A paired iPhone's verified `stop` (§10): the chat's Stop button, `interruptTerminal`. A
 * prompt it took back goes to the chat's composer on the Mac, where the Stop button would
 * have put it.
 */
async function stopFromRemote(id: string): Promise<CommandOutcome> {
  const result = await runRemoteStop(id, {
    state: (terminalId) => getTerminal(terminalId)?.state,
    interrupt: interruptTerminal,
    clearQuestion: clearPendingQuestion,
    restoreDraft: (terminalId, text) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('terminal:restoredDraft', { id: terminalId, text })
    },
  })
  // As after an answer: the state is hook-driven and does not move just because we typed.
  if (result.ok) aggregator?.update()
  return result
}

function setupTrayHandlers() {
  // One call for everything the menu bar panel paints, because it polls: agents,
  // the version in its header, and the update state that turns that version into
  // a "restart to update" button. Auth is deliberately NOT in here — getStatus()
  // can refresh a token over the network, which has no business on a 2s poll; the
  // panel asks `auth:status` once when it opens.
  ipcMain.handle('tray:getState', async (): Promise<TrayState> => ({
    version: app.getVersion(),
    update: trayUpdate(),
    agents: (aggregator?.getAgentSummaries() ?? []).map(a => ({
      id: a.id,
      name: a.name,
      state: a.state,
      ticketId: a.ticketId,
      title: a.title,
      createdAt: a.createdAt.getTime(),
      // This .map() drops anything not listed, so a new field has to be added here
      // as well as to AgentSummary or the panel simply never sees it.
      pendingQuestion: a.pendingQuestion,
    })),
  }))

  /**
   * Answer a pending question from the panel, without activating the app.
   *
   * The token is the whole safety mechanism. Answer in the main window (or let the
   * agent move on) and the store is cleared, so a click on a card the panel has not
   * refreshed yet finds no match and writes NOTHING to the PTY — the alternative
   * being keystrokes landing in whatever the agent is doing now.
   *
   * `keysFor` returning null is the second gate: an unsupported question or an index
   * we cannot place is not approximated.
   *
   * The paired iPhones answer through the same `answerQuestion`.
   */
  // The chat view's first read of an agent's question; changes arrive as `terminal:question`.
  ipcMain.handle('terminal:getQuestion', async (_event, { id }: { id: unknown }) =>
    (typeof id === 'string' ? getPendingQuestion(id) ?? null : null))

  // The right column's first read of an agent's plan; changes arrive as `terminal:plan`.
  // Read from the file the agent's `planPath` names, on demand: nothing is kept in memory,
  // so this is also what a restart reads.
  ipcMain.handle('terminal:getPlan', async (_event, { id }: { id: unknown }) => {
    if (typeof id !== 'string') return null
    const agent = readAgents().find((a) => a.id === id)
    return readAgentPlan(agent?.metadata?.planPath, agent?.repositories?.map(expandPath))
  })

  ipcMain.handle('tray:answerQuestion', async (
    _event,
    payload: { id: string; token: string; choice: TrayAnswerChoice },
  ): Promise<TrayAnswerResult> => {
    // Guard the envelope BEFORE destructuring it. `answerPendingQuestion` validates
    // the three fields, but it never gets the chance if unpacking a null payload has
    // already thrown — and a TypeError crossing back over IPC rejects the renderer's
    // invoke() instead of giving it the documented `{ ok: false }`.
    if (typeof payload !== 'object' || payload === null) return { ok: false, reason: 'invalid' }
    const { id, token, choice } = payload
    return answerQuestion(id, token, choice)
  })
  // A paired iPhone's verified `answer` command (remote/PROTOCOL.md §10).
  setRemoteAnswerer(answerQuestion)
  // And its `prompt` and `stop`, through the desktop chat's own paths.
  setRemotePrompter(promptFromRemote)
  setRemoteStopper(stopFromRemote)
  // And the `/` commands it suggests, the chat menu's own listing (§13).
  setRemoteCommandLister(() => listingEntries().entries)

  ipcMain.handle('tray:resize', async (_event, { height }: { height: number }) => {
    resizePopover(height)
  })

  // Anything that brings the main window forward closes the panel first —
  // otherwise it lingers over the app until the blur lands.
  ipcMain.handle('tray:showWindow', async () => {
    hidePopover()
    focusMainWindow()
  })

  ipcMain.handle('tray:focusAgent', async (_event, id: string) => {
    hidePopover()
    focusMainWindow(win => win.webContents.send('tray:focusAgent', { id }))
  })

  ipcMain.handle('tray:openSettings', async () => {
    hidePopover()
    focusMainWindow(win => win.webContents.send('tray:openSettings'))
  })

  ipcMain.handle('tray:quit', async () => {
    forceQuit = true
    app.quit()
  })
}

function setupQuickLaunchHandlers() {
  ipcMain.handle('quicklaunch:dispatch', async (_event, { ticketId, action }: { ticketId: string; action: string }) => {
    hideQuickLaunch()
    // Settings → Quick Launch can keep the reader where they were: the agent starts in
    // the main window without it being brought forward, and the "agent waiting"
    // notification is what says it is ready. A window that does not exist yet has to be
    // opened either way, so that case still goes through the focus.
    if (readConfig().quickLaunchBackground === true && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('quicklaunch:dispatch', { ticketId, action })
      return
    }
    focusMainWindow(win => win.webContents.send('quicklaunch:dispatch', { ticketId, action }))
  })

  ipcMain.handle('quicklaunch:close', async () => {
    hideQuickLaunch()
  })

  ipcMain.handle('quicklaunch:resize', async (_event, { height }: { height: number }) => {
    resizeQuickLaunch(height)
  })
}

app.whenReady().then(async () => {
  // app.quit() above only schedules the exit; nothing here may run in the loser.
  if (!hasInstanceLock) return

  // Wire the single source of truth (Supabase). Config, agents and history are
  // hydrated from the DB after auth + connectivity are established (via the
  // connectivity gate). Nothing is persisted locally.
  setStore(new CloudStore())

  // Before any window: the stored theme drives the traffic lights and the window's
  // ground, which are decided at creation time.
  initAppearance()

  // Create custom menu (removes Cmd+W close window behavior)
  createMenu()

  // The native chrome is built from strings, so it has to be rebuilt when the
  // language changes — whether from Settings or from cloud hydration. The tray is
  // not in here: its panel is a renderer window and re-translates itself.
  onLanguageChanged(() => {
    createMenu()
  })

  // Setup auto-updater handlers
  setupAutoUpdater()

  // Setup IPC handlers first so renderer can communicate
  setupHandlers()

  // Create window immediately for faster perceived startup
  createWindow()

  // Connect updater to main window
  if (mainWindow) {
    setUpdaterMainWindow(mainWindow)
  }

  // Initialize tray icon and agent state aggregator
  aggregator = new AgentStateAggregator()
  // The panel it opens reaches the main window and quits the app through the
  // `tray:*` handlers above, so the manager itself needs neither.
  trayManager = new TrayManager(aggregator)
  trayManager.init()
  aggregator.startPolling()
  // An agent created, closed or renamed changes the phones' list too. Coalesced with any
  // state change of the same tick, and a no-op while the relay is not live.
  aggregator.on('change', () => notifyRemoteState())

  // Apply auto-start setting from config (only if it differs to avoid macOS notification spam)
  const config = readConfig()
  if (config.autoStartAtLogin !== undefined) {
    const current = app.getLoginItemSettings()
    if (current.openAtLogin !== config.autoStartAtLogin) {
      app.setLoginItemSettings({ openAtLogin: config.autoStartAtLogin })
    }
  }

  // Register global shortcut for Quick Launch (from config)
  reRegisterSpotlightShortcut()
  followRemoteSpotlightChanges()

  // Check for app updates on startup
  checkForUpdatesOnStartup()

  // Update skills in background (after app update check)
  updateSkills().catch(err => {
    console.error('Failed to update skills:', err)
  }).finally(() => {
    // The report of this Mac (#415) holds the skills and the errors of this run. Nothing is
    // sent before the first setup check has answered, and that one sends them too.
    void healthReporter.refresh()
  })

  // Initialize hooks and restore sessions in background (non-blocking)
  initializeHooksAndSessions().catch(err => {
    console.error('[Init] Failed to initialize hooks and sessions:', err)
  })

  app.on('activate', revealMainWindow)
})

// Deferred initialization - runs after window is shown
async function initializeHooksAndSessions() {
  try {
    const port = await startStatusServer()
    setStatusServerPort(port)

    // Retire the pre-cloud config.json so nothing reads settings from it any more
    const archived = archiveLegacyConfig()
    if (archived) console.log(`[LegacyCleanup] Archived the legacy config.json to ${archived}`)

    // Configure Claude Code hooks (deferred file I/O)
    configureClaudeHooks()

    // Configure the statusLine capture wrapper, preserving any user statusLine
    setInnerStatusLine(configureStatusLine())

    // Set up callbacks for status updates
    // Only the agent's own `claude` reports on it, not one it ran itself.
    setReporterCheck(isAgentClaude)
    setStateCallback((terminalId: string, state: string) => {
      // A question waiting on the person outranks the `working` its own PreToolUse reports
      // alongside it (`holdsTheTurn`). Its clear moves the agent on (below).
      if (state === 'working' && holdsTheTurn(terminalId)) return
      updateTerminalStateFromHook(terminalId, state)
      // The end of a turn re-reads the "to verify" list: the agent may have edited it.
      if (state === 'completed') refreshToVerify(terminalId)
      if (mainWindow) {
        mainWindow.webContents.send('terminal:state', {
          id: terminalId,
          state,
          previousState: null
        })
      }
      // Update tray icon state
      if (aggregator) {
        aggregator.update()
      }
      // The paired phones hear it through the terminal's own onStateChange (terminal-handlers).
    })

    // One path for every metadata write, whoever makes it: a skill through the hook, or
    // this process on the agent's behalf (the plan link below). Persisted, sent to the
    // renderer, and reflected in the tray, in that order.
    const applyMetadata = (terminalId: string, metadata: Partial<TerminalMetadata>) => {
      updateTerminalMetadataFromHook(terminalId, metadata)
      if (mainWindow) {
        mainWindow.webContents.send('terminal:metadata', {
          id: terminalId,
          metadata: rendererMetadataPatch(metadata)
        })
      }
      // Update tray (metadata changes may affect display)
      if (aggregator) {
        aggregator.update()
      }
    }
    setMetadataCallback(applyMetadata)

    // The planner's plan, as soon as its row exists: written back onto the agent so the
    // sidebar can link to it from the first minute. Only when it changes — the listener
    // hears every upsert, and most of them re-announce the same id.
    setPlanSessionListener((terminalId, plan) => {
      const agent = readAgents().find((a) => a.id === terminalId)
      if (!agent) return
      if (agent.metadata?.planId === plan.id && agent.metadata?.planNumber === plan.number) return
      applyMetadata(terminalId, { planId: plan.id, ...(plan.number !== undefined ? { planNumber: plan.number } : {}) })
    })

    // Usage stats from the statusLine wrapper — in-memory update + single metadata IPC.
    // Not persisted to disk (see updateTerminalUsageFromHook) since statusLine is high-frequency.
    setUsageCallback((terminalId: string, usage: TerminalUsage) => {
      // The session's transcript, for the chat view. A no-op when it is the same file.
      if (usage.transcriptPath) watchTranscript(terminalId, usage.transcriptPath)
      updateTerminalUsageFromHook(terminalId, usage)
      if (mainWindow) {
        mainWindow.webContents.send('terminal:metadata', {
          id: terminalId,
          metadata: { usage }
        })
      }
      // Throttled to one snapshot every 2 s by the relay: the status line fires far more often.
      notifyRemoteUsage()
    })

    setChatListener((terminalId, chat) => {
      if (mainWindow) mainWindow.webContents.send('terminal:chat', chatPush(terminalId, chat))
      // The paired phones reading this conversation get its new tail (remote/PROTOCOL.md §11).
      notifyRemoteChat(terminalId)
    })
    // What an agent's shell commands change on disk, shown under them in the chat.
    setCommandDiffCallback((phase, terminalId, body) =>
      phase === 'before' ? commandStarting(body) : commandEnded(terminalId, body))
    // Escape fires no hook: the transcript is what says the turn stopped, and whatever
    // question it was blocked on went with it.
    setInterruptListener((terminalId, at) => {
      if (settleInterruptedTurn(terminalId, at)) clearPendingQuestion(terminalId)
    })
    // The question the chat view draws over its composer, and the one the paired phones
    // show. The phones are told on every change: a question turning `unsupported` (the user
    // typed) or released from its hold moves no tray fingerprint, so nothing else would.
    setPendingQuestionListener((terminalId, question) => {
      if (mainWindow) mainWindow.webContents.send('terminal:question', { id: terminalId, question: question ?? null })
      notifyRemoteState()
    })

    // A question an agent is blocked on, from the capture hooks. The payload is
    // forwarded raw and parsed by the store; the buffer is handed over as a callback
    // so it is only read for the payloads that actually build a preview from it.
    setQuestionCallback((terminalId: string, body: string) => {
      const question = ingestQuestionPayload(terminalId, body, () => getTerminalBuffer(terminalId))
      // Only nudge the tray when something was actually stored: the fingerprint
      // now carries the question token, so this is what makes the panel repaint.
      if (question && aggregator) {
        aggregator.update()
      }
    })

    // Terminal or chat, as the renderer resolves it (renderer/utils/displayMode.ts):
    // the agent's own choice, else the account's default.
    const agentDisplayMode = (terminalId: string) =>
      readAgents().find((a) => a.id === terminalId)?.displayMode ?? readConfig().defaultDisplayMode ?? 'terminal'

    // The AskUserQuestion hook. Held while the agent is shown as a chat, which then
    // answers it through the hook; answered empty at once otherwise, so the terminal
    // asks as it always did. Held, the agent is waiting on the user, and says so.
    setAskCallback(async (terminalId: string, body: string) => {
      let payload: unknown
      try {
        payload = JSON.parse(body)
      } catch {
        return null
      }
      if (agentDisplayMode(terminalId) !== 'chat') {
        const question = ingestQuestionPayload(terminalId, body, () => getTerminalBuffer(terminalId))
        // Asked in the terminal, it is waiting on the person just the same.
        if (question) updateTerminalStateFromHook(terminalId, 'waiting')
        if (question && aggregator) aggregator.update()
        return null
      }
      const { question, reply } = holdAsk(terminalId, payload)
      if (question) {
        updateTerminalStateFromHook(terminalId, 'waiting')
        aggregator?.update()
      }
      return reply
    })

    setClearQuestionCallback((terminalId: string) => {
      clearPendingQuestion(terminalId)
      // Answered (or a new prompt): back at work. A `working` that landed while the question
      // stood was dropped, so nothing else would say it. A Stop's `completed` that landed
      // first is left alone: the state is no longer `waiting`.
      if (getTerminal(terminalId)?.state === 'waiting') updateTerminalStateFromHook(terminalId, 'working')
      if (aggregator) {
        aggregator.update()
      }
    })

    // Skill invocations from the PreToolUse hook. Telemetry only — nothing in the
    // UI reacts to it, so there is no IPC broadcast here. terminalId is undefined
    // for runs outside the app, which are logged without an agent.
    setSkillCallback((terminalId: string | undefined, skill: string) => {
      void recordSkillInvocation({ agentId: terminalId, skill })
    })

    // Set up callbacks for command start/end (shell hooks)
    setCommandStartCallback((terminalId: string, command: string) => {
      if (mainWindow) {
        mainWindow.webContents.send('terminal:commandStart', {
          id: terminalId,
          command
        })
      }
    })

    setCommandEndCallback((terminalId: string, exitCode: number) => {
      if (mainWindow) {
        mainWindow.webContents.send('terminal:commandEnd', {
          id: terminalId,
          exitCode
        })
      }
    })

    setRepositoriesCallback((terminalId: string, repositories: string[]) => {
      updateTerminalRepositoriesFromHook(terminalId, repositories)
      if (mainWindow) {
        mainWindow.webContents.send('terminal:repositories', {
          id: terminalId,
          repositories
        })
      }
    })

    // `/magic:plan` announcing where its spec will be, through the `/metadata` hook:
    // record the session NOW, with no spec content. That is what makes a plan survive
    // an agent closed before anything was written to the file.
    setSpecPathCallback((terminalId: string, specPath: string) => {
      recordPlanSession(terminalId, specPath)
    })

    // The spec was written (or rewritten). The renderer is told FIRST and
    // UNCONDITIONALLY: it renders the local file off this signal instead of watching
    // it, so the notification must survive everything the upload can decline to do —
    // the setting being off, the backend being unreachable, the debounce collapsing
    // this ping into the next one.
    setPlanSpecCallback((terminalId: string) => {
      const specPath = readAgents().find((a) => a.id === terminalId)?.metadata?.specPath
      if (mainWindow) {
        mainWindow.webContents.send('plan:specChanged', { id: terminalId, specPath })
      }
      if (specPath) schedulePlanSpecUpload(terminalId, specPath)
    })

    // /magic:start wrote what it could not verify itself to `.magic/to-verify.json` in
    // its worktree(s). Read from every worktree the agent holds, the user's ticks carried
    // over by text, and stored on the agent's metadata so the card survives a restart.
    // No worktree, or no usable file anywhere: nothing changes. The list of what to read again
    // (`.magic/to-review.json`) is written at the same moment and read on the same ping.
    setToVerifyCallback((terminalId: string) => {
      const agent = readAgents().find((a) => a.id === terminalId)
      if (!agent) return
      const worktrees = agent.repositories?.map(expandPath)
      const toVerify = collectToVerify(worktrees, agent.metadata?.toVerify)
      const toReview = refreshedToReview(worktrees, agent.metadata?.toReview)
      if (toVerify || toReview) applyMetadata(terminalId, { ...(toVerify && { toVerify }), ...(toReview && { toReview }) })
    })

    // The same lists, re-read at the end of each turn (the state callback above): an agent
    // asked to change it edits the file without pinging. Unchanged: no write.
    const refreshToVerify = (terminalId: string) => {
      const agent = readAgents().find((a) => a.id === terminalId)
      if (!agent) return
      const worktrees = agent.repositories?.map(expandPath)
      const toVerify = refreshedToVerify(worktrees, agent.metadata?.toVerify)
      const toReview = refreshedToReview(worktrees, agent.metadata?.toReview)
      if (toVerify || toReview) applyMetadata(terminalId, { ...(toVerify && { toVerify }), ...(toReview && { toReview }) })
    }

    // /magic:review wrote its sheet for one PR: read it into that PR's entry. A PR the agent
    // does not hold, or no usable file: nothing changes.
    setReviewSheetCallback((terminalId, prRepo, prUrl) => {
      const agent = readAgents().find((a) => a.id === terminalId)
      const update = agent && reviewSheetUpdate(agent.metadata, prRepo, prUrl, Date.now())
      if (update) applyMetadata(terminalId, update)
    })

    // /magic:start wrote or ticked its plan (`.magic/plan.json`), the path already bound
    // to one of the agent's repositories by the server. Read and pushed as is; an
    // unreadable file (a half-written tick, a bad edit) pushes nothing, so the renderer
    // keeps the last good plan rather than blanking the column.
    setPlanPathCallback((terminalId: string, planPath: string) => {
      const agent = readAgents().find((a) => a.id === terminalId)
      if (!agent) return
      const plan = readAgentPlan(planPath, agent.repositories?.map(expandPath))
      if (plan && mainWindow) mainWindow.webContents.send('terminal:plan', { id: terminalId, plan })
    })

    // The tickets that session created. The spec path is read from the agent for the
    // same reason the route carries no content: it is the session's identity, and the
    // app already has it.
    setPlanTicketsCallback((terminalId: string, tickets) => {
      const specPath = readAgents().find((a) => a.id === terminalId)?.metadata?.specPath
      // On the agent first: its column lists them, whatever the cloud does with them.
      applyMetadata(terminalId, { planTickets: tickets })
      if (!specPath) return
      void syncPlanTickets(terminalId, specPath, tickets)
    })

    // Read-back providers: let terminal-run skills read the live config/agent metadata
    // (served from the in-memory caches hydrated from the cloud store) and persist the
    // one config mutation they perform (worktreeFiles).
    setConfigProvider(() => readConfig())
    setAgentProvider((terminalId: string) => readAgents().find((a) => a.id === terminalId) ?? null)
    // The flow the calling skill's repository follows (#328). A worktree resolves to
    // its repo; a path matching none gets the default flow.
    // A skill's $PWD (a repo or one of its worktrees) → the repo's id and its KEY in the
    // config record, which is not always its name: two orgs can share a name, and the
    // second one's key is suffixed.
    const repoForPath = (path: string | null) => {
      const repositories = readConfig().repositories ?? {}
      const [repoId] = path ? resolveRepoIds([path], repositories, expandPath) : []
      const key = repoId ? Object.keys(repositories).find((k) => repositories[k].id === repoId) : undefined
      return { repositories, repoId: repoId ?? null, key }
    }
    setWorkflowProvider((path: string | null, skill: string | null) => {
      const { repoId, key } = repoForPath(path)
      return buildWorkflowPayload(key ?? null, workflowForRepo(repoId), skill)
    })
    // What a magic skill shows and chains into once it is done, in the repository's
    // discussion language: the rules of workflow/next.ts on the same flow as /workflow.
    //
    // Then the user's own settings (Settings → Workflow) on the chain: asked first, held
    // after a few in a row, or held or stepped over when its skill is not on this machine.
    const chains = new ChainCounter()
    setUserPromptListener((cwd) => chains.reset(cwd))
    setWorkflowNextProvider((path: string | null, skill: string | null, outcome: string, reason: string) => {
      const config = readConfig()
      const { repositories, repoId, key } = repoForPath(path)
      const lang = key && repositories[key].languages?.discussion === 'fr' ? 'fr' : 'en'
      const flow = workflowForRepo(repoId)
      const payloadOf = (name: string | null) => buildWorkflowPayload(key ?? null, flow, name)
      const settings = resolveWorkflowSettings(config.workflow)
      const repoPath = key && repositories[key].path ? expandPath(repositories[key].path) : null
      const next = applyChainPolicy(applyActionPolicy(buildWorkflowNext(payloadOf(skill), outcome, { reason, lang }), settings.runActions, lang), {
        confirm: settings.confirmChain,
        chained: path ? chains.count(path) : 0,
        limit: settings.chainLimit,
        missing: settings.missingSkill,
        // A magic skill ships with the app, a plugin's with its plugin: only a folder skill can be missing.
        installed: (name) => name.startsWith('magic-') || name.includes(':')
          || [os.homedir(), path, repoPath].some((root) => !!root && hasSkillIn(root, name)),
        payloadOf,
      }, lang)
      if (next.chain && path) chains.chained(path)
      return next
    })
    // One action of the repository's flow, for `magic-action`: the flow the skills are
    // served, so an action only a step turned off led to is still found (it is a card of
    // the flow, whatever reaches it). The repository's key comes along for the message.
    setWorkflowActionProvider((path: string | null, id: string) => {
      const { repoId, key } = repoForPath(path)
      const action = workflowForRepo(repoId).workflow.actions?.find((one) => one.id === id)
      return action ? { ...action, repository: key ?? null } : null
    })
    // The workflow context of a custom skill the model just invoked (#333): the same
    // lookup as /workflow above, from the skill's name alone, so a custom step finds its
    // node exactly as a magic skill does. A path matching no repository gets the default
    // flow, which has no custom step, so the answer there is null and the skill runs
    // untouched; so does a magic skill, which asks /workflow/next itself.
    setCustomSkillContextProvider((cwd: string, skill: string) => {
      const { repoId, key } = repoForPath(cwd)
      return buildSkillContext(buildWorkflowPayload(key ?? null, workflowForRepo(repoId), skill))
    })
    setWorktreeFilesWriter((files: string[], path: string | null, repo: string | null) => {
      const { repositories, repoId, key: keyForPath } = repoForPath(path)
      const key = repoId
        ? keyForPath
        : Object.keys(repositories).find((k) => k === repo || repositories[k].name === repo)

      if (!key) {
        console.warn(`[worktree-files] no configured repository matches path=${path} repo=${repo}`)
        return
      }
      updateRepositoryWorktreeFilesSettings(key, { worktreeFiles: files })
    })

    // Install shell integration hooks
    installShellIntegration()

    console.log(`Magic Slash hooks configured on port ${port}`)

    // NOTE: terminal sessions are NOT restored here. Under the hydrate-first
    // model the agents cache is empty until the backend is reachable + hydrated,
    // so restoration runs once behind the connectivity gate (connectivity-handlers.ts).

    // Start PR review watcher (default ON unless explicitly disabled)
    if (prReviewWatcher) {
      const cfg = readConfig()
      if (cfg.prReviews?.enabled !== false) {
        prReviewWatcher.start()
      }

      // On wake/unlock, kick an immediate tick (suspend is a no-op: the interval pauses naturally).
      powerMonitor.on('resume', () => prReviewWatcher?.onResume())
      powerMonitor.on('unlock-screen', () => prReviewWatcher?.onResume())

      // Coming back to the window is the moment a stale card is most visible.
      // Throttled inside the watcher (15 s) so alt-tabbing is not a poll storm.
      app.on('browser-window-focus', () => prReviewWatcher?.onFocus())

      // `/magic:pr` announcing a new PR URL through the `/metadata` hook: read
      // that one PR straight away instead of leaving the card empty until the
      // next scheduled tick.
      setPRUrlCallback((_terminalId, _repoPath, prUrl) => prReviewWatcher?.onPRUrlAnnounced(prUrl))
    }

    // Start the daily digest scheduler and re-arm it on wake/unlock (a slept
    // machine's setTimeout may be stale or overdue).
    if (dailyDigest) {
      dailyDigest.start()
      powerMonitor.on('resume', () => dailyDigest?.onResume())
      powerMonitor.on('unlock-screen', () => dailyDigest?.onResume())
    }

    // Trigger initial tray state update after agents are restored
    setTimeout(() => {
      if (aggregator) aggregator.update()
    }, 1000)
  } catch (error) {
    console.error('Failed to initialize hooks:', error)
  }
}

app.on('window-all-closed', () => {
  // On macOS with tray, don't quit when all windows are closed
  if (process.platform !== 'darwin' && !trayManager) {
    cleanupTerminals()
    app.quit()
  }
})

app.on('before-quit', async (event) => {
  // If tray is active and this isn't a force quit (from tray "Quit" button),
  // just hide the window and stay in the menu bar
  if (trayManager && !forceQuit && !isUpdating) {
    event.preventDefault()
    mainWindow?.hide()
    return
  }

  isQuitting = true
  if (isUpdating) return

  // Stop PR review watcher
  if (prReviewWatcher) {
    prReviewWatcher.stop()
    prReviewWatcher = null
  }

  // Stop the daily digest scheduler
  if (dailyDigest) {
    dailyDigest.stop()
    dailyDigest = null
  }

  // And the background setup check's timers
  setupHealth.stop()

  // Tear down the org-agents realtime channel
  void stopOrgAgentsRealtime()
  // And the open plan's: leaving it untracks the reader, so colleagues see them go now
  // rather than when the server notices the socket is dead.
  void closePlanLive()
  // And the relay: our presence leaves now, and the power blocker is let go.
  void stopRemoteRelay()

  // Cleanup global shortcuts
  globalShortcut.unregisterAll()

  // Destroy auxiliary windows
  destroyPopover()
  destroyQuickLaunch()

  // Stop aggregator polling
  if (aggregator) {
    aggregator.stopPolling()
    aggregator = null
  }

  // Destroy tray
  if (trayManager) {
    trayManager.destroy()
    trayManager = null
  }

  cleanupTerminals()
  await stopStatusServer()
})
