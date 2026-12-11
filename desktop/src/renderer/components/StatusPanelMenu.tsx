import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StatusPanel, TITLE_BAR_HEIGHT, type RepairAction, type StatusPanelGroup } from '@ds/desktop'
import { Download } from '@ds/desktop/icons'
import type { GhCliStatus, McpHealthReport, McpServerId, McpServerState, PrerequisiteId, SetupStatus } from '../../types'
import { useLocale, useT } from '../i18n'
import { useStore } from '../store'
import { getSetupStatus, SETUP_SIMULATION_EVENT } from '../dev/simulatedSetup'
import { showToast } from './Toast'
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
 * ── WHAT RUNS WHEN ───────────────────────────────────────────────────────────────
 *
 * OPENING asks the three quick sources at once: the setup (through `dev/simulatedSetup`,
 * the one door every verdict on the setup goes through, so the dev switch's broken
 * machine shows here too), the MCP servers as last checked, and `gh`. `claude mcp list`
 * takes seconds, so it only follows when there has never been a report: once one exists,
 * the rows say when it was taken and "Check" is the way to a newer one.
 *
 * "CHECK" runs all three again, `claude mcp list` included, with the verdict spinning and
 * the repairs disabled until it is back.
 *
 * ── THE READINGS GO WITH THE SHEET, THE REPAIRS DO NOT ───────────────────────────
 *
 * Closing resets the copied label, and every reading that lands after the sheet closed is
 * dropped: `epoch` counts the openings and closings, and a reply belongs to the one that
 * asked for it (`live`). Opening again starts from nothing rather than from a verdict
 * computed before an install the user may have run in a terminal since.
 *
 * A repair is different: the installer keeps running when the sheet closes. Its busy
 * state and its log survive the closing, so a reopened sheet cannot start a second one,
 * and its completion reads the machine again for whichever sheet is up by then.
 *
 * The open state is the store's (`statusPanelOpen`), read here rather than passed down, so
 * the title bar's re-renders, which are many, do not run this one.
 */

type McpAnswer = { servers: McpServerState[]; report: McpHealthReport | null }

export const StatusPanelMenu = memo(function StatusPanelMenu() {
  const t = useT()
  const locale = useLocale()
  const open = useStore((s) => s.statusPanelOpen)
  const setOpen = useStore((s) => s.setStatusPanelOpen)
  const [setup, setSetup] = useState<SetupStatus | null>(null)
  /** The setup check itself failed (no IPC answer), not "answered: something is missing". */
  const [setupFailed, setSetupFailed] = useState(false)
  const [mcp, setMcp] = useState<McpAnswer | null>(null)
  const [gh, setGh] = useState<GhCliStatus | null>(null)
  const [checking, setChecking] = useState(false)
  /** The id of the row whose repair runs (`tool:<id>`, `mcp:<id>`, `skills`), if any. */
  const [running, setRunning] = useState<string | null>(null)
  /** Live installer output: an install can be silent for a minute. */
  const [log, setLog] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const epoch = useRef(0)
  /** Whether a reply that was asked for at `at` still belongs to the sheet on screen. */
  const live = (at: number) => epoch.current === at
  /**
   * The repair under way, mirrored for the async code that outlives a render. A repair is
   * not the sheet's: an installer keeps running when the sheet closes, so its busy state
   * survives the closing, and its completion refreshes whichever sheet is up by then.
   */
  const runningRef = useRef<string | null>(null)
  const setRun = (id: string | null) => {
    runningRef.current = id
    setRunning(id)
  }

  const loadSetup = useCallback(async (at: number) => {
    try {
      const status = await getSetupStatus()
      if (!live(at)) return
      setSetup(status)
      setSetupFailed(false)
    } catch {
      if (live(at)) setSetupFailed(true)
    }
  }, [])

  const loadGh = useCallback(async (at: number) => {
    try {
      const status = await window.electronAPI.setup.checkGhCli()
      if (live(at)) setGh(status)
    } catch {
      // No row rather than a guess: the prerequisite row still says whether gh is there.
    }
  }, [])

  const checkMcp = useCallback(async (at: number) => {
    try {
      const answer = await window.electronAPI.setup.checkMcpHealth()
      if (live(at)) setMcp(answer)
    } catch {
      // The last answer stays: a check that did not come back says nothing new.
    }
  }, [])

  // OPEN: ask. CLOSE: forget. One effect, so the two cannot drift apart.
  useEffect(() => {
    epoch.current += 1
    const at = epoch.current
    // A repair still running keeps its busy button and its log: reopening must not offer
    // a second installer while the first one works.
    if (!runningRef.current) setLog('')
    setCopied(null)
    setChecking(open)
    // The answers stay on a closing sheet, which is still fading out: emptied now, it
    // would flash an empty verdict on its way up. The next opening clears them.
    if (!open) return
    setSetup(null)
    setSetupFailed(false)
    setMcp(null)
    setGh(null)

    void (async () => {
      const [, , answer] = await Promise.all([
        loadSetup(at),
        loadGh(at),
        window.electronAPI.setup.getMcpServers().catch(() => null),
      ])
      if (!live(at)) return
      if (answer) setMcp(answer)
      if (!answer?.report) await checkMcp(at)
      if (live(at)) setChecking(false)
    })()
  }, [open, loadSetup, loadGh, checkMcp])

  const check = useCallback(async () => {
    const at = epoch.current
    setChecking(true)
    await Promise.all([loadSetup(at), checkMcp(at), loadGh(at)])
    if (live(at)) setChecking(false)
  }, [loadSetup, checkMcp, loadGh])

  // The dev menu's broken machine, flipped while the sheet is down.
  useEffect(() => {
    if (!open) return
    const onSimulation = () => { void loadSetup(epoch.current) }
    window.addEventListener(SETUP_SIMULATION_EVENT, onSimulation)
    return () => window.removeEventListener(SETUP_SIMULATION_EVENT, onSimulation)
  }, [open, loadSetup])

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
    // The sheet up now, which may not be the one the click came from.
    const at = epoch.current
    // `claude` installed is a `claude mcp list` that can run, and `gh` installed is a GitHub
    // server whose token can be read and a `gh` that can be signed in to: the rows they
    // fed are read again too, not only the prerequisite.
    await Promise.all([
      loadSetup(at),
      id === 'claude' || id === 'gh' ? checkMcp(at) : null,
      id === 'gh' ? loadGh(at) : null,
    ])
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
    const at = epoch.current
    if (!result.ok) {
      showToast(
        result.error === 'claude-missing' ? t('settings.connections.mcp.claudeMissing') : (result.error ?? t('toast.settingUpdateFailed')),
        'error',
      )
    }
    // The registry is all that changed, and the check's answer carries it.
    await checkMcp(at)
    setRun(null)
  }

  const reinstallSkills = async () => {
    setRun('skills')
    try {
      await window.electronAPI.setup.reinstallSkills()
    } catch {
      // Same as above: the setup read again says what is still missing.
    }
    await loadSetup(epoch.current)
    setRun(null)
  }

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text)
    setCopied(text)
    setTimeout(() => setCopied((current) => (current === text ? null : current)), 1500)
  }

  const say = (text: StatusText) => t(text.key, text.vars)

  // One repair at a time, and none while a check is reading the machine under it.
  const locked = checking || running !== null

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
      case 'copy':
        return { kind: 'copy', command: action.command, copiedLabel: t('common.copied'), copied: copied === action.command, onCopy: copy }
      case 'open':
        return { kind: 'open', label: t(action.label), onOpen: () => { void window.electronAPI.shell.openExternal(action.url) } }
    }
  }

  // Kept across the installer's chunks, which re-render the sheet for the log alone.
  const model = useMemo(() => statusPanelModel({ setup, setupFailed, mcp, gh }), [setup, setupFailed, mcp, gh])
  const groups: StatusPanelGroup[] = model.groups.map((group) => ({
    id: group.id,
    label: t(group.label),
    rows: group.rows.map((row) => ({
      id: row.id,
      label: row.label,
      status: { label: t(row.state), tone: row.tone },
      detail: row.detail ? say(row.detail) : undefined,
      action: row.action ? toRepair(row.action) : undefined,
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
      state={checking ? 'checking' : model.verdict}
      message={checking ? t('statusPanel.checking') : say(model.message)}
      note={note}
      // The installer's own output while it works, and only then.
      log={running?.startsWith('tool:') ? log : undefined}
      check={{ label: t('statusPanel.check'), onClick: () => { void check() } }}
      groups={groups}
    />
  )
})
