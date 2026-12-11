import { ipcMain, BrowserWindow } from 'electron'
import type { GhCliStatus, McpHealthReport, McpServerId, McpServerState, PrerequisiteId, SetupHealthSnapshot, SetupStatus } from '../../types'
import { getSetupStatus, onLateClaudeLatest } from '../setup/status'
import { checkMcpHealth, failedMcpReport, mcpServerStates, provisionMcpServer, removeMcpServer } from '../setup/mcp'
import { createHealthCheck } from '../setup/health-check'
import { installPrerequisite } from '../setup/installers'
import { checkGhCli, ghCheckFailed } from '../setup/cli'
import { updateSkills } from '../skills-updater'
import { readConfig, setIntegration } from '../config/config'
import { configureClaudeHooks } from '../hooks/claude-hooks-config'

/**
 * The setup surface: read the machine's state, and repair it on request.
 *
 * Everything here is idempotent and safe to call twice — the settings panel and the
 * first-run wizard both drive it, and a user who clicks a repair button while the
 * launch-time provisioning is still running must not end up with a broken config.
 */

const MCP_IDS: McpServerId[] = ['atlassian', 'github', 'slack']
const PREREQUISITE_IDS: PrerequisiteId[] = ['claude', 'node', 'git', 'jq', 'gh']

/** The window the snapshots go to: whichever main window exists when one is sent. */
let getHealthWindow: () => BrowserWindow | null = () => null

/**
 * THE ONE BACKGROUND CHECK (#379): `claude mcp list` and `gh`, at launch, every 30 minutes
 * and on Check, one run at a time. See setup/health-check.ts. The Config cards' Check and
 * the status panel's both go through it, so they join a run in flight rather than start a
 * second one.
 */
export const setupHealth = createHealthCheck({
  runMcp: checkMcpHealth,
  runGh: checkGhCli,
  // Re-read at each snapshot: the registry and the integration choice change under it.
  servers: (report) => mcpServerStates(readConfig().integrations, report),
  send: (snapshot) => {
    const window = getHealthWindow()
    if (window && !window.isDestroyed()) window.webContents.send('setup:health', snapshot)
  },
})

/**
 * Every repair pushes the snapshot again once done: the registry it changed is read at each
 * snapshot, and `setupChanged` has the renderer read the setup again, so the badge drops a
 * row repaired from Settings or the wizard without waiting for the next run.
 */
async function thenPush<T>(work: Promise<T>): Promise<T> {
  const result = await work
  setupHealth.push({ setupChanged: true })
  return result
}

/** What `getMcpServers` and `checkMcpHealth` answer, out of a snapshot. No list when the registry could not be read. */

function mcpAnswer(snapshot: SetupHealthSnapshot): { servers: McpServerState[]; report: McpHealthReport | null } {
  return snapshot.mcp ?? { servers: [], report: null }
}

export function setupSetupHandlers(getMainWindow: () => BrowserWindow | null) {
  getHealthWindow = getMainWindow
  // A latest claude version that came in after the setup answered without it (#382): the
  // renderer reads the setup again and finds it in the cache.
  onLateClaudeLatest(() => setupHealth.push({ setupChanged: true }))

  ipcMain.handle('setup:getStatus', async (): Promise<SetupStatus> => getSetupStatus())

  // Every repair below goes through `thenPush`, so the badge follows without waiting for
  // the next run.
  ipcMain.handle('setup:provisionMcp', async (_event, { id }: { id: McpServerId }) => {
    // Validate against the known set: the id reaches a shell command downstream.
    if (!MCP_IDS.includes(id)) return { ok: false, error: `unknown MCP server: ${id}` }
    return thenPush(provisionMcpServer(id))
  })

  ipcMain.handle('setup:removeMcp', async (_event, { id }: { id: McpServerId }) => {
    if (!MCP_IDS.includes(id)) return { ok: false, error: `unknown MCP server: ${id}` }
    return thenPush(removeMcpServer(id))
  })

  /**
   * The servers of the Connections tab (Atlassian and GitHub when their integration is on,
   * then Slack), with the health the last check found. Instant: it reads the registry and
   * the cached report, never `claude mcp list`.
   */
  ipcMain.handle('setup:getMcpServers', async (): Promise<{ servers: McpServerState[]; report: McpHealthReport | null }> =>
    mcpAnswer(setupHealth.current()))

  /**
   * The user's Check, from a Config card: a forced run of the background check, or the run
   * already in flight. It asks `gh` too, which costs nothing next to `claude mcp list`.
   */
  ipcMain.handle('setup:checkMcpHealth', async (): Promise<{ servers: McpServerState[]; report: McpHealthReport }> => {
    const answer = mcpAnswer(await setupHealth.checkNow())
    // A finished run always has a report; the fallback only satisfies the type.
    return { servers: answer.servers, report: answer.report ?? failedMcpReport() }
  })

  /** Is `gh` installed and logged in: the GitHub MCP server signs in with its token. Same run as above. */
  ipcMain.handle('setup:checkGhCli', async (): Promise<GhCliStatus> => {
    const { gh } = await setupHealth.checkNow()
    return gh ?? ghCheckFailed()
  })

  /** The last background check, instantly: what the renderer seeds its badge with. */
  ipcMain.handle('setup:getHealth', async (): Promise<SetupHealthSnapshot> => setupHealth.current())

  /** The status panel opening: a new run only when the last answer is older than 30 minutes. */
  ipcMain.handle('setup:ensureFreshHealth', async (): Promise<SetupHealthSnapshot> => setupHealth.ensureFresh())

  /** The status panel's Check: a forced run, or the one in flight. */
  ipcMain.handle('setup:checkHealth', async (): Promise<SetupHealthSnapshot> => setupHealth.checkNow())

  /**
   * Install a prerequisite, streaming its output to the panel.
   *
   * The renderer gets progress on a channel rather than in the return value, so a
   * five-minute install shows what it is doing instead of freezing a button.
   */
  ipcMain.handle('setup:installPrerequisite', async (_event, { id }: { id: PrerequisiteId }) => {
    if (!PREREQUISITE_IDS.includes(id)) return { ok: false, output: '', error: `unknown prerequisite: ${id}` }
    return thenPush(installPrerequisite(id, (chunk) => {
      getMainWindow()?.webContents.send('setup:installProgress', { id, chunk })
    }))
  })

  /** Re-download the skills. Same path as the launch-time update, on demand. */
  ipcMain.handle('setup:reinstallSkills', async () => thenPush(updateSkills()))

  /**
   * Record the integration choice.
   *
   * Three things follow from it, and all three have to happen here or the choice is
   * cosmetic: the config (which the skills read), the permission allowlist (which
   * must not grant Jira tools to a GitHub-only user), and the MCP registry.
   *
   * Turning Atlassian OFF removes its server. That is a real deletion, so it is only
   * ever reached from an explicit choice in the UI — never from a default.
   */
  ipcMain.handle('setup:setIntegrations', async (_event, { atlassian }: { atlassian: boolean }) => {
    // setIntegration, not a hand-rolled write: it already knows github is the literal
    // `true` in the schema, and it writes through the cloud store like every other
    // config mutation.
    setIntegration('atlassian', atlassian)

    configureClaudeHooks({ atlassian })

    if (atlassian) {
      await provisionMcpServer('atlassian')
    } else {
      await removeMcpServer('atlassian')
    }
    // Atlassian joins or leaves the servers the badge counts.
    setupHealth.push()

    return getSetupStatus()
  })
}
