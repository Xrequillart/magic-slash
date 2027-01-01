import { app, ipcMain, BrowserWindow } from 'electron'
import type { GhCliStatus, McpHealthReport, McpServerId, McpServerState, PrerequisiteId, SetupHealthSnapshot, SetupStatus } from '../../types'
import { getSetupStatus } from '../setup/status'
import { checkMcpHealth, failedMcpReport, mcpServerStates, provisionMcpServer, removeMcpServer } from '../setup/mcp'
import { createHealthCheck } from '../setup/health-check'
import { createHealthReporter } from '../setup/health-reporter'
import { readRepositoryFolders, readSkillFiles } from '../setup/health-facts'
import { checkPrerequisites } from '../setup/prerequisites'
import { installPrerequisite } from '../setup/installers'
import { checkGhCli, ghCheckFailed } from '../setup/cli'
import { lastSkillsUpdate, updateSkills } from '../skills-updater'
import { computeDeviceId } from '../app-installation'
import { loadSession } from '../cloud/session-store'
import { getStore } from '../store/Store'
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

/**
 * THE HEALTH REPORT OF THIS MAC (#415), sent to the cloud when a check answers something
 * new. connectivity-handlers.ts opens and closes it with the session. See
 * setup/health-reporter.ts for when, and setup/health-report.ts for what.
 */
export const healthReporter = createHealthReporter({
  userId: () => loadSession()?.user?.id ?? null,
  deviceId: computeDeviceId,
  checkPrerequisites,
  // Read at each report: an update of the skills or a change of repository moves them.
  facts: () => ({
    macosVersion: process.getSystemVersion(),
    appVersion: app.getVersion(),
    skillFiles: readSkillFiles(),
    skillsUpdate: lastSkillsUpdate(),
    repositories: readRepositoryFolders(readConfig().repositories),
  }),
  save: (submission) => getStore().saveHealthReport(submission),
})

/**
 * THE ONE BACKGROUND CHECK (#379): `claude mcp list` and `gh`, at launch, every 30 minutes
 * and on the Config cards' Check, one run at a time: a Check joins a run in flight rather
 * than start a second one. See setup/health-check.ts.
 */
export const setupHealth = createHealthCheck({
  runMcp: checkMcpHealth,
  runGh: checkGhCli,
  // Re-read at each snapshot: the registry and the integration choice change under it.
  servers: (report) => mcpServerStates(readConfig().integrations, report),
  onAnswer: healthReporter.onAnswer,
})

/** What `getMcpServers` and `checkMcpHealth` answer, out of a snapshot. No list when the registry could not be read. */
function mcpAnswer(snapshot: SetupHealthSnapshot): { servers: McpServerState[]; report: McpHealthReport | null } {
  return snapshot.mcp ?? { servers: [], report: null }
}

export function setupSetupHandlers(getMainWindow: () => BrowserWindow | null) {
  ipcMain.handle('setup:getStatus', async (): Promise<SetupStatus> => getSetupStatus())

  ipcMain.handle('setup:provisionMcp', async (_event, { id }: { id: McpServerId }) => {
    // Validate against the known set: the id reaches a shell command downstream.
    if (!MCP_IDS.includes(id)) return { ok: false, error: `unknown MCP server: ${id}` }
    return provisionMcpServer(id)
  })

  ipcMain.handle('setup:removeMcp', async (_event, { id }: { id: McpServerId }) => {
    if (!MCP_IDS.includes(id)) return { ok: false, error: `unknown MCP server: ${id}` }
    return removeMcpServer(id)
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

  /**
   * Install a prerequisite, streaming its output to the panel.
   *
   * The renderer gets progress on a channel rather than in the return value, so a
   * five-minute install shows what it is doing instead of freezing a button.
   */
  ipcMain.handle('setup:installPrerequisite', async (_event, { id }: { id: PrerequisiteId }) => {
    if (!PREREQUISITE_IDS.includes(id)) return { ok: false, output: '', error: `unknown prerequisite: ${id}` }
    return installPrerequisite(id, (chunk) => {
      getMainWindow()?.webContents.send('setup:installProgress', { id, chunk })
    })
  })

  /** Re-download the skills. Same path as the launch-time update, on demand. */
  ipcMain.handle('setup:reinstallSkills', async () => {
    const result = await updateSkills()
    // Not awaited: the button answers for the skills, not for the report. Never rejects.
    void healthReporter.refresh()
    return result
  })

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

    return getSetupStatus()
  })
}
