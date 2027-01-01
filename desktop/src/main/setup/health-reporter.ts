import type { HealthReportSubmission, PrerequisiteStatus } from '../../types'
import type { HealthAnswer } from './health-check'
import { buildHealthReport, type HealthReportInputs } from './health-report'

/**
 * WHEN THIS MAC'S HEALTH REPORT IS SENT (#415). What it holds is health-report.ts.
 *
 * ── THE TWO THINGS THAT CAUSE ONE ────────────────────────────────────────────────
 *
 * - A finished run of the background setup check (`onAnswer`): at launch, every 30 minutes,
 *   and on the user's Check.
 * - The end of a skills update (`refresh`), whose errors are part of the report.
 *
 * Either one rebuilds the report and sends it ONLY IF IT DIFFERS from the last one this
 * account took. That last one is kept in memory and not on disk, so each launch sends once,
 * which is also what repairs a row deleted or lost on the other side.
 *
 * ── WHOSE REPORT IT IS ───────────────────────────────────────────────────────────
 *
 * The repositories come from the config, and the config is an account's. So a report is
 * built for one account and refused to any other:
 *
 * - It opens (`markReady`) after the machine setup, hence after hydration, and closes with
 *   the session (`reset`). A check that answers outside of that, or that STARTED before it,
 *   is dropped: it was asked about the default config. The setup check runs again after each
 *   machine setup, so a fresh answer always follows.
 * - Everything that takes time is followed by the same two questions: is this still the
 *   session it began under, and still the same account? The store asks again at the write.
 *
 * ── BEST EFFORT ──────────────────────────────────────────────────────────────────
 *
 * Nothing here rejects, blocks or shows anything. A failure is logged and the report is not
 * marked as sent, so the next answer tries again. Never the store's write-error handler: it
 * tells the user a change of theirs was lost, and they changed nothing.
 *
 * PURE OF ELECTRON, like health-check.ts. setup-handlers.ts wires the real deps.
 */

export interface HealthReporterDeps {
  /** The signed-in account, or null. */
  userId: () => string | null
  deviceId: () => string
  checkPrerequisites: () => Promise<PrerequisiteStatus[]>
  /** What is read on the spot: the versions, the skills, the repositories. */
  facts: () => Omit<HealthReportInputs, 'prerequisites' | 'health'>
  /** False when nothing was written (signed out, another account). May throw. */
  save: (submission: HealthReportSubmission) => Promise<boolean>
}

/** One session of one account. Compared by identity: signing in again makes another one. */
export interface ReporterSession {
  readonly userId: string
}

export interface HealthReporter {
  /** The machine setup starts for this account. Hand the result back to `markReady`. */
  beginSetup: (userId: string | null) => ReporterSession | null
  /** The machine setup is done. Does nothing if `reset` came in between. */
  markReady: (session: ReporterSession | null) => void
  /** Signed out: nothing is sent until the next machine setup. */
  reset: () => void
  /** A run of the setup check is over. */
  onAnswer: (answer: HealthAnswer) => void
  /** Rebuild, and send if it changed. Never rejects, resolves once nothing is left to send. */
  refresh: () => Promise<void>
}

export function createHealthReporter(deps: HealthReporterDeps): HealthReporter {
  let pending: ReporterSession | null = null
  let ready: ReporterSession | null = null
  let answer: HealthAnswer | null = null
  /** By account: coming back to one that is up to date sends nothing. */
  const sent = new Map<string, string>()

  let running: Promise<void> | null = null
  let again = false

  const send = async (): Promise<void> => {
    const session = ready
    if (!session || !answer) return
    const isCurrent = () => ready === session && deps.userId() === session.userId
    if (!isCurrent()) return

    const prerequisites = await deps.checkPrerequisites()
    // Seconds have passed. From here to the save there is no await, so the config read by
    // `facts` is the one of the account just checked.
    if (!isCurrent() || !answer) return

    const report = buildHealthReport({ ...deps.facts(), prerequisites, health: answer.snapshot })
    // The date is left out of it: a check that found the same thing is not news.
    const text = JSON.stringify(report)
    if (sent.get(session.userId) === text) return

    const saved = await deps.save({ userId: session.userId, deviceId: deps.deviceId(), checkedAt: answer.checkedAt, report })
    // True even if the session closed meanwhile: that account did get this report.
    if (saved) sent.set(session.userId, text)
  }

  /**
   * One at a time, and one more after it if anything asked meanwhile: two at once could land
   * in the wrong order and leave the older report in place, and a dropped one could be the
   * one that changed.
   */
  const refresh = (): Promise<void> => {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      do {
        again = false
        try {
          await send()
        } catch (error) {
          console.error('[health-report] not sent, will try again at the next check:', error)
        }
      } while (again)
      running = null
    })()
    return running
  }

  return {
    beginSetup: (userId) => {
      pending = userId ? { userId } : null
      return pending
    },
    markReady: (session) => {
      if (session && session === pending) ready = session
    },
    reset: () => {
      pending = null
      ready = null
      answer = null
    },
    onAnswer: (next) => {
      if (!ready || !next.afterSetup) return
      answer = next
      void refresh()
    },
    refresh,
  }
}
