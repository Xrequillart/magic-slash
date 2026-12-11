import type { GhCliStatus, McpHealthReport, McpServerState, SetupHealthSnapshot } from '../../types'
import { ghCheckFailed } from './cli'
import { failedMcpReport } from './mcp'

/**
 * THE SETUP, CHECKED IN THE BACKGROUND, so a problem shows on the title bar before anyone
 * opens the status panel (#379).
 *
 * `claude mcp list` is the only check that sees an MCP server that needs signing in again,
 * and it used to run only when the user pressed Check: an Atlassian that had dropped its
 * sign-in went unnoticed until a skill failed on it. This runs it, with `gh auth status`,
 * on a schedule, and pushes the answer to the renderer, which badges the status button.
 *
 * ── WHEN IT RUNS ─────────────────────────────────────────────────────────────────
 *
 * - FIRST, once the machine setup is done (`afterMachineSetup`): before that the config is
 *   still the default one. A fallback timer covers an app that never gets there (signed
 *   out), so the badge still has a chance to show.
 * - THEN about every 30 minutes, NOT forced: a tick every 5 minutes (`HEALTH_TICK_MS`)
 *   runs only when the last answer is older than 30 minutes, so runs land 30 to 35 minutes
 *   apart. Ticking at the TTL itself would drift to an hour: the first run comes a little
 *   after launch, so the first tick finds an answer just under 30 minutes old and skips.
 *   A run the user caused in between (Check, a panel opened on a stale answer) counts, so
 *   a background run never follows one within 30 minutes.
 * - ON THE USER'S ACTION: Check forces a run. Opening the panel reruns only when the last
 *   answer is older than 30 minutes (`ensureFresh`).
 *
 * NEVER TWICE AT ONCE. A run in flight is joined, forced or not: Check pressed during the
 * background run waits for that run instead of starting a second `claude mcp list`, which
 * would ask every server again for an answer that is seconds away.
 *
 * ── A CHECK THAT FAILED IS NOT A FAULT ───────────────────────────────────────────
 *
 * A runner that throws becomes a failed answer (`ok: false`, `checkFailed`), never a
 * rejected promise: the schedule must survive it, and the panel says the check could not
 * run rather than painting the servers red. What counts as an error is the panel's rows'
 * call (statusRows.ts), not this file's.
 *
 * PURE OF ELECTRON: the runners, the clock, the timers and `send` are injected, so the root
 * suite runs it in node. setup-handlers.ts wires the real ones.
 */

/** Half an hour: the TTL of an answer, so the shortest gap between two background runs. */
export const HEALTH_TTL_MS = 30 * 60 * 1000

/** How often the background check looks at the TTL: well under it, so a run is at most this late. */
export const HEALTH_TICK_MS = 5 * 60 * 1000

/** How long to wait for the machine setup before running anyway (a signed-out app never gets there). */
export const HEALTH_FALLBACK_MS = 10_000

type Timer = ReturnType<typeof setTimeout>

export interface HealthCheckDeps {
  runMcp: () => Promise<McpHealthReport>
  runGh: () => Promise<GhCliStatus>
  /** The servers to show for a report: the registry and the config, read at each snapshot. */
  servers: (report: McpHealthReport | null) => McpServerState[]
  /** To the renderer. A throw here is swallowed: a closed window is not a failed check. */
  send: (snapshot: SetupHealthSnapshot) => void
  now?: () => number
  ttlMs?: number
}

export interface HealthCheck {
  /** The last answer, instantly. */
  current: () => SetupHealthSnapshot
  /** A user's Check: runs now, or joins the run in flight. */
  checkNow: () => Promise<SetupHealthSnapshot>
  /** Runs only if the last answer is older than the TTL (or there is none); joins a run in flight. */
  ensureFresh: () => Promise<SetupHealthSnapshot>
  /**
   * Sends the current snapshot again, with the servers re-read: after a repair changed the
   * registry. `setupChanged` tells the renderer to read the setup again too: a repair keeps
   * the same `checkedAt`, so nothing else would make it notice the row it just fixed.
   */
  push: (options?: { setupChanged?: boolean }) => void
  /** Starts the fallback timer and the periodic tick (every `HEALTH_TICK_MS`, a run only when stale). */
  start: (options?: { fallbackMs?: number; intervalMs?: number }) => void
  /** The machine setup is done: the first run, if it has not happened yet; else a fresh push. */
  afterMachineSetup: () => void
  stop: () => void
}

export function createHealthCheck(deps: HealthCheckDeps): HealthCheck {
  const now = deps.now ?? Date.now
  const ttl = deps.ttlMs ?? HEALTH_TTL_MS

  let report: McpHealthReport | null = null
  let gh: GhCliStatus | null = null
  let checkedAt: number | null = null
  let inFlight: Promise<SetupHealthSnapshot> | null = null
  let started = false
  let fallback: Timer | null = null
  let interval: ReturnType<typeof setInterval> | null = null

  const snapshot = (): SetupHealthSnapshot => {
    let servers: McpServerState[] | null
    try {
      servers = deps.servers(report)
    } catch (error) {
      console.error('[setup-health] could not read the MCP servers:', error)
      servers = null
    }
    return { checkedAt, running: inFlight !== null, mcp: servers ? { servers, report } : null, gh }
  }

  const send = (current: SetupHealthSnapshot = snapshot()) => {
    try {
      deps.send(current)
    } catch (error) {
      console.error('[setup-health] could not send the snapshot:', error)
    }
  }

  const run = (force: boolean): Promise<SetupHealthSnapshot> => {
    started = true
    if (inFlight) return inFlight
    if (!force && checkedAt !== null && now() - checkedAt < ttl) return Promise.resolve(snapshot())

    inFlight = (async () => {
      const [mcp, cli] = await Promise.allSettled([deps.runMcp(), deps.runGh()])
      report = mcp.status === 'fulfilled' ? mcp.value : failedMcpReport(now())
      gh = cli.status === 'fulfilled' ? cli.value : ghCheckFailed(now())
      if (mcp.status === 'rejected') console.error('[setup-health] claude mcp list failed:', mcp.reason)
      if (cli.status === 'rejected') console.error('[setup-health] gh check failed:', cli.reason)
      checkedAt = now()
    })().then(() => {
      inFlight = null
      const result = snapshot()
      send(result)
      return result
    })
    // `running: true` out first, so the panel spins for a run it did not start.
    send()
    return inFlight
  }

  const clearFallback = () => {
    if (fallback) clearTimeout(fallback)
    fallback = null
  }

  return {
    current: snapshot,
    checkNow: () => run(true),
    ensureFresh: () => run(false),
    push: ({ setupChanged = false } = {}) => send(setupChanged ? { ...snapshot(), setupChanged: true } : snapshot()),
    start: ({ fallbackMs = HEALTH_FALLBACK_MS, intervalMs = HEALTH_TICK_MS } = {}) => {
      if (fallback || interval) return
      // unref'd: a pending check must never keep the process alive on quit.
      fallback = setTimeout(() => {
        fallback = null
        if (!started) void run(false)
      }, fallbackMs)
      fallback.unref?.()
      interval = setInterval(() => { void run(false) }, intervalMs)
      interval.unref?.()
    },
    afterMachineSetup: () => {
      clearFallback()
      // The first run, or, when the fallback already made it, the same answer with the
      // servers re-read against the hydrated config: no second `claude mcp list`.
      if (!started) void run(false)
      else send()
    },
    stop: () => {
      clearFallback()
      if (interval) clearInterval(interval)
      interval = null
    },
  }
}
