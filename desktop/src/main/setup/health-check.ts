import type { GhCliStatus, McpHealthReport, McpServerState, SetupHealthSnapshot } from '../../types'
import { ghCheckFailed } from './cli'
import { failedMcpReport } from './mcp'

/**
 * THE SETUP, CHECKED IN THE BACKGROUND (#379), so the Connections page opens on what the
 * MCP servers last answered rather than on what the registry declares.
 *
 * `claude mcp list` is the only check that sees an MCP server that needs signing in again,
 * and it takes seconds. This runs it, with `gh auth status`, on a schedule, and keeps the
 * answer.
 *
 * ── WHEN IT RUNS ─────────────────────────────────────────────────────────────────
 *
 * - FIRST, once the machine setup is done (`afterMachineSetup`): before that the config is
 *   still the default one. A fallback timer covers an app that never gets there (signed
 *   out).
 * - AGAIN after a machine setup that comes later than a run (#415): the app was offline or
 *   signed out at launch and the fallback ran, or another account signed in. That run read
 *   the servers against a config that was not this account's, so it is done over, whatever
 *   its age. A run in flight is waited for, then followed by this one.
 * - THEN about every 30 minutes: a tick every 5 minutes (`HEALTH_TICK_MS`) runs only when
 *   the last answer is older than 30 minutes, so runs land 30 to 35 minutes apart. Ticking
 *   at the TTL itself would drift to an hour: the first run comes a little after launch, so
 *   the first tick finds an answer just under 30 minutes old and skips. A run the user
 *   caused in between counts, so a background run never follows one within 30 minutes.
 * - ON THE USER'S CHECK, which forces a run.
 *
 * NEVER TWICE AT ONCE. A run in flight is joined, forced or not: Check pressed during the
 * background run waits for that run instead of starting a second `claude mcp list`, which
 * would ask every server again for an answer that is seconds away.
 *
 * A runner that throws becomes a failed answer (`ok: false`, `checkFailed`), never a
 * rejected promise: the schedule must survive it. The same goes for `onAnswer`.
 *
 * EVERY FINISHED RUN IS HANDED TO `onAnswer`, with whether it started after the last machine
 * setup: the health report (health-reporter.ts) sends only those that did.
 *
 * PURE OF ELECTRON: the runners, the clock and the timers are injected, so the root suite
 * runs it in node. setup-handlers.ts wires the real ones.
 */

/** Half an hour: the TTL of an answer, so the shortest gap between two background runs. */
export const HEALTH_TTL_MS = 30 * 60 * 1000

/** How often the background check looks at the TTL: well under it, so a run is at most this late. */
export const HEALTH_TICK_MS = 5 * 60 * 1000

/** How long to wait for the machine setup before running anyway (a signed-out app never gets there). */
export const HEALTH_FALLBACK_MS = 10_000

type Timer = ReturnType<typeof setTimeout>

/** A finished run. */
export interface HealthAnswer {
  snapshot: SetupHealthSnapshot
  /** Epoch ms, when the run finished. */
  checkedAt: number
  /** The run STARTED after the last machine setup, so it asked about this account's setup. */
  afterSetup: boolean
}

export interface HealthCheckDeps {
  runMcp: () => Promise<McpHealthReport>
  runGh: () => Promise<GhCliStatus>
  /** The servers to show for a report: the registry and the config, read at each snapshot. */
  servers: (report: McpHealthReport | null) => McpServerState[]
  /** Called after each run, whoever asked for it. Not awaited, and free to throw. */
  onAnswer?: (answer: HealthAnswer) => void
  now?: () => number
  ttlMs?: number
}

export interface HealthCheck {
  /** The last answer, instantly. */
  current: () => SetupHealthSnapshot
  /** A user's Check: runs now, or joins the run in flight. */
  checkNow: () => Promise<SetupHealthSnapshot>
  /** Starts the fallback timer and the periodic tick (every `HEALTH_TICK_MS`, a run only when stale). */
  start: (options?: { fallbackMs?: number; intervalMs?: number }) => void
  /** The machine setup is done: the first run, or a fresh one if a run came before it. */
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
  /** How many machine setups are done. Each run keeps the count it started with. */
  let setups = 0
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
    return { mcp: servers ? { servers, report } : null, gh }
  }

  const run = (force: boolean): Promise<SetupHealthSnapshot> => {
    started = true
    if (inFlight) return inFlight
    if (!force && checkedAt !== null && now() - checkedAt < ttl) return Promise.resolve(snapshot())

    const setupsAtStart = setups
    inFlight = (async () => {
      const [mcp, cli] = await Promise.allSettled([deps.runMcp(), deps.runGh()])
      report = mcp.status === 'fulfilled' ? mcp.value : failedMcpReport(now())
      gh = cli.status === 'fulfilled' ? cli.value : ghCheckFailed(now())
      if (mcp.status === 'rejected') console.error('[setup-health] claude mcp list failed:', mcp.reason)
      if (cli.status === 'rejected') console.error('[setup-health] gh check failed:', cli.reason)
      checkedAt = now()
      return checkedAt
    })().then((finishedAt) => {
      inFlight = null
      const answer = snapshot()
      try {
        deps.onAnswer?.({ snapshot: answer, checkedAt: finishedAt, afterSetup: setupsAtStart > 0 && setupsAtStart === setups })
      } catch (error) {
        console.error('[setup-health] the answer could not be handed over:', error)
      }
      return answer
    })
    return inFlight
  }

  const clearFallback = () => {
    if (fallback) clearTimeout(fallback)
    fallback = null
  }

  return {
    current: snapshot,
    checkNow: () => run(true),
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
      setups += 1
      // `run` would join a run in flight, and that one started too early. Chained on it
      // instead: several chained ones join each other, so there are still never two at once.
      if (inFlight) void inFlight.then(() => run(true))
      else void run(true)
    },
    stop: () => {
      clearFallback()
      if (interval) clearInterval(interval)
      interval = null
    },
  }
}
