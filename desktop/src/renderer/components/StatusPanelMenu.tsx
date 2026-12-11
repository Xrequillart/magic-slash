import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StatusPanel, TITLE_BAR_HEIGHT, type RepairAction, type StatusPanelGroup } from '@ds/desktop'
import { Download, RotateCw } from '@ds/desktop/icons'
import type { McpServerId, PrerequisiteId } from '../../types'
import { useLocale, useT } from '../i18n'
import { useStore } from '../store'
import { installAppUpdate, useAppUpdate } from '../store/appUpdate'
import { applyHealth, refreshSetup, useSetupHealth } from '../store/setupHealth'
import { showToast } from './Toast'
import { formatReset } from './agent-info-sidebar/LimitGauge'
import { latestUsage } from './usage/latestUsage'
import { statusPanelModel, type StatusRowAction, type StatusText } from './statusPanel/statusRows'

/**
 * MAGIC SLASH STATUS, wired — what comes down when the title bar's status button is
 * pressed.
 *
 * The drawing is `StatusPanel` in `@ds/desktop` and the reading is `statusRows.ts`, pure
 * and tested; this file is the IPC, the clicks and the translator, the same split
 * `TitleBar` makes with `AppTitleBar`. Nothing here knows how a row is laid out or which
 * tone a fault wears.
 *
 * ── THE READINGS ARE SHARED NOW (#379) ───────────────────────────────────────────
 *
 * The setup, the MCP servers and `gh` live in `store/setupHealth`, not here: the title
 * bar's badge counts the same rows with the sheet shut, from the main process's
 * background check. So opening the sheet shows what is already known at once, and closing
 * it forgets nothing.
 *
 * ── WHAT RUNS WHEN ───────────────────────────────────────────────────────────────
 *
 * OPENING reads the setup again (through `dev/simulatedSetup`, via the store) and asks
 * the main process for a fresh check only when the last one is older than 30 minutes
 * (`ensureFreshHealth`): `claude mcp list` takes seconds, and the background already ran it.
 *
 * "CHECK" is the user's: a forced run, or the one already in flight, joined rather than
 * doubled. The verdict spins and the repairs are disabled while any run is reading the
 * machine, the background's included.
 *
 * ── THE COPIED LABEL GOES WITH THE SHEET, THE REPAIRS DO NOT ─────────────────────
 *
 * Closing resets the copied label. A repair is different: the installer keeps running when
 * the sheet closes. Its busy state and its log survive the closing, so a reopened sheet
 * cannot start a second one, and its completion refreshes the shared readings, so the
 * badge follows whether the sheet is up or not.
 *
 * The open state is the store's (`statusPanelOpen`), read here rather than passed down, so
 * the title bar's re-renders, which are many, do not run this one.
 *
 * ── THE QUOTA (#381) ─────────────────────────────────────────────────────────────
 *
 * The Claude plan limits come from where the sidebar usage card reads them, the last
 * statusLine an agent reported (`latestUsage`), and their countdowns are formatted the
 * way the Claude Code tab formats them. The selector returns the stored object itself, so
 * an agent's every other metadata change does not re-render the sheet; the 30s clock
 * that keeps "resets in 2h14" honest ticks only while the sheet is down.
 */

export const StatusPanelMenu = memo(function StatusPanelMenu() {
  const t = useT()
  const locale = useLocale()
  const open = useStore((s) => s.statusPanelOpen)
  const setOpen = useStore((s) => s.setStatusPanelOpen)
  const setup = useSetupHealth((s) => s.setup)
  const setupFailed = useSetupHealth((s) => s.setupFailed)
  const mcp = useSetupHealth((s) => s.mcp)
  const gh = useSetupHealth((s) => s.gh)
  /** The main process's check is in flight, whoever started it. */
  const healthRunning = useSetupHealth((s) => s.running)
  /** The app's own update: the last row, with its restart once a release is downloaded. */
  const appVersion = useAppUpdate((s) => s.version)
  const appStatus = useAppUpdate((s) => s.status)
  const appPending = useAppUpdate((s) => s.pending)
  /** The Claude plan quota, as the sidebar usage card reads it. Undefined before any agent ran. */
  const usage = useStore((s) => latestUsage(s.terminals))
  // "resets in 2h14" goes stale: restamped every 30s, and only while anyone can read it.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!open) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [open])
  /** The setup is being read for this opening or this Check. */
  const [reading, setReading] = useState(false)
  /** The id of the row whose repair runs (`tool:<id>`, `mcp:<id>`, `skills`, `update`), if any. */
  const [running, setRunning] = useState<string | null>(null)
  /** Live installer output: an install can be silent for a minute. */
  const [log, setLog] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  /**
   * The repair under way, mirrored for the async code that outlives a render. A repair is
   * not the sheet's: an installer keeps running when the sheet closes, so its busy state
   * survives the closing.
   */
  const runningRef = useRef<string | null>(null)
  const setRun = (id: string | null) => {
    runningRef.current = id
    setRunning(id)
  }

  /** A forced run of the background check, or the one in flight. Its answer lands in the store. */
  const checkHealth = useCallback(async () => {
    try {
      applyHealth(await window.electronAPI.setup.checkHealth(), { refresh: false })
    } catch {
      // The last answer stays: a check that did not come back says nothing new.
    }
  }, [])

  // OPEN: read the setup, and the servers if the last check is stale. CLOSE: reset the label.
  useEffect(() => {
    // A repair still running keeps its busy button and its log: reopening must not offer
    // a second installer while the first one works.
    if (!runningRef.current) setLog('')
    setCopied(null)
    if (!open) return
    let current = true
    setReading(true)
    void (async () => {
      await Promise.all([
        refreshSetup(),
        window.electronAPI.setup.ensureFreshHealth()
          .then((snapshot) => applyHealth(snapshot, { refresh: false }))
          .catch(() => undefined),
      ])
      if (current) setReading(false)
    })()
    return () => { current = false }
  }, [open])

  const [checking, setChecking] = useState(false)
  const check = useCallback(async () => {
    setChecking(true)
    await Promise.all([refreshSetup(), checkHealth()])
    setChecking(false)
  }, [checkHealth])

  // Listening for as long as the menu is mounted, not the sheet: an install outlives a
  // closing, and its log is there again when the sheet comes back.
  useEffect(() => {
    const unsubscribe = window.electronAPI.setup.onInstallProgress(({ chunk }) => {
      // Tail only: the verdict shows progress, not a build log.
      setLog((previous) => (previous + chunk).slice(-2000))
    })
    return () => { unsubscribe() }
  }, [])

  const install = async (id: PrerequisiteId) => {
    setRun(`tool:${id}`)
    setLog('')
    try {
      await window.electronAPI.setup.installPrerequisite(id)
    } catch {
      // The row says what is still missing once the setup is read again below.
    }
    // `claude` installed is a `claude mcp list` that can run, and `gh` installed is a GitHub
    // server whose token can be read and a `gh` that can be signed in to: the rows they
    // fed are read again too, not only the prerequisite.
    await Promise.all([refreshSetup(), id === 'claude' || id === 'gh' ? checkHealth() : null])
    setRun(null)
  }

  /**
   * Register the server, then ask `claude mcp list` again, with the button busy all the
   * way: the row goes from "Not registered" to what the server answers in one step. GitHub
   * then reads connected. A freshly registered Atlassian reads "Sign-in needed", which is
   * the truth: its OAuth is Claude Code's to run, and the row now offers `/mcp`.
   */
  const provision = async (id: McpServerId) => {
    setRun(`mcp:${id}`)
    const result = await window.electronAPI.setup.provisionMcp(id).catch(() => ({ ok: false, error: undefined }))
    if (!result.ok) {
      showToast(
        result.error === 'claude-missing' ? t('settings.connections.mcp.claudeMissing') : (result.error ?? t('toast.settingUpdateFailed')),
        'error',
      )
    }
    // The registry is all that changed, and the check's answer carries it.
    await checkHealth()
    setRun(null)
  }

  const reinstallSkills = async () => {
    setRun('skills')
    try {
      await window.electronAPI.setup.reinstallSkills()
    } catch {
      // Same as above: the setup read again says what is still missing.
    }
    await refreshSetup()
    setRun(null)
  }

  const restart = async () => {
    setRun('update')
    await installAppUpdate().catch(() => undefined)
    setRun(null)
  }

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text)
    setCopied(text)
    setTimeout(() => setCopied((current) => (current === text ? null : current)), 1500)
  }

  const say = (text: StatusText) => t(text.key, text.vars)

  // The verdict spins while anything is reading the machine: this opening, the user's
  // Check, or a background run that happened to be under way.
  const busy = open && (reading || checking || healthRunning)
  // One repair at a time, and none while a check is reading the machine under it.
  const locked = busy || running !== null

  const toRepair = (action: StatusRowAction): RepairAction => {
    switch (action.kind) {
      case 'install': {
        const busy = running === `tool:${action.prerequisite}`
        return {
          kind: 'fix',
          label: t(busy ? 'settings.application.setup.installing' : 'settings.application.setup.install'),
          icon: Download,
          busy,
          disabled: locked,
          onClick: () => { void install(action.prerequisite) },
        }
      }
      case 'provision': {
        const busy = running === `mcp:${action.server}`
        return {
          kind: 'fix',
          label: t(busy
            ? 'statusPanel.action.registering'
            : action.verb === 'migrate' ? 'settings.application.setup.mcp.migrate' : 'statusPanel.action.register'),
          busy,
          disabled: locked,
          onClick: () => { void provision(action.server) },
        }
      }
      case 'reinstallSkills': {
        const busy = running === 'skills'
        return {
          kind: 'fix',
          label: t(busy ? 'statusPanel.action.reinstalling' : 'settings.application.setup.skills.reinstall'),
          busy,
          disabled: locked,
          onClick: () => { void reinstallSkills() },
        }
      }
      // The window goes away with the install, so the busy label is the last thing drawn.
      // Not held by a check under way: reading the machine does not concern the restart.
      case 'installUpdate': {
        const busy = running === 'update'
        return {
          kind: 'fix',
          label: t(busy ? 'statusPanel.action.restarting' : 'statusPanel.action.restart'),
          icon: RotateCw,
          busy,
          disabled: running !== null,
          onClick: () => { void restart() },
        }
      }
      case 'copy':
        return { kind: 'copy', command: action.command, copiedLabel: t('common.copied'), copied: copied === action.command, onCopy: copy }
      case 'open':
        return { kind: 'open', label: t(action.label), onOpen: () => { void window.electronAPI.shell.openExternal(action.url) } }
    }
  }

  // Kept across the installer's chunks, which re-render the sheet for the log alone.
  const model = useMemo(
    () => statusPanelModel({
      setup,
      setupFailed,
      mcp,
      gh,
      app: { version: appVersion, status: appStatus, pending: appPending },
      quota: { usage },
    }),
    [setup, setupFailed, mcp, gh, appVersion, appStatus, appPending, usage],
  )
  const groups: StatusPanelGroup[] = model.groups.map((group) => ({
    id: group.id,
    label: t(group.label),
    rows: group.rows.map((row) => ({
      id: row.id,
      label: row.label,
      status: { label: t(row.state), tone: row.tone },
      detail: row.detail ? say(row.detail) : undefined,
      action: row.action ? toRepair(row.action) : undefined,
      // The model hands over raw seconds; the words and the clock are this file's, and
      // the sentence is the Claude Code tab's, so the two read the same countdown.
      limits: row.limits?.map((limit) => ({
        label: t(limit.id === 'session' ? 'usage.session' : 'usage.weekly'),
        percent: limit.percent,
        resets: typeof limit.resetsAt === 'number' ? t('usage.resetsIn', { time: formatReset(limit.resetsAt, now, t) }) : undefined,
      })),
      brand: row.brand,
      items: row.items?.map((item) => ({
        id: item.id,
        label: item.label,
        status: { label: t(item.state), tone: item.tone },
        detail: item.detail ? say(item.detail) : undefined,
      })),
      itemsLabel: row.items ? t('statusPanel.skills.details') : undefined,
    })),
  }))

  const note = model.mcpCheckedAt !== null
    ? t('statusPanel.checkedAt', {
        time: new Date(model.mcpCheckedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
      })
    : mcp
      ? t('statusPanel.notChecked')
      : undefined

  return (
    <StatusPanel
      open={open}
      onClose={() => setOpen(false)}
      top={TITLE_BAR_HEIGHT}
      title={t('statusPanel.title')}
      state={busy ? 'checking' : model.verdict}
      message={busy ? t('statusPanel.checking') : say(model.message)}
      note={note}
      // The installer's own output while it works, and only then.
      log={running?.startsWith('tool:') ? log : undefined}
      check={{ label: t('statusPanel.check'), onClick: () => { void check() } }}
      groups={groups}
    />
  )
})
