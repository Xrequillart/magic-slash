import type { TerminalState } from '../../../types'

/**
 * How long an agent must stay at rest before its command counts as over. Not at once: a
 * command sent while Claude Code was busy is queued, and the turn before it ends a moment
 * before it starts.
 */
export const REST_MS = 2_000

/** How long a delivered command has to start the agent before we stop waiting for it. */
export const START_MS = 15_000

interface FollowRunInput {
  /** The agent's state now, or null once the agent is gone. */
  read: () => TerminalState | null
  /** Calls back on every change, and returns how to stop. */
  subscribe: (listener: () => void) => () => void
  onEnd: () => void
}

/**
 * Follows a command typed into an agent until the agent has finished with it.
 *
 * NOBODY REPORTS THE END OF A SLASH COMMAND, so it is read from the agent's own state: it goes
 * to work, perhaps stops to ask something (`waiting`, still the same command), then comes to
 * rest. A press of Escape brings it to rest too, so the caller is never left waiting.
 */
export function followRun({ read, subscribe, onEnd }: FollowRunInput): void {
  let started = false
  let ended = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const end = () => {
    if (ended) return
    ended = true
    clearTimeout(timer)
    unsubscribe()
    onEnd()
  }

  const check = () => {
    if (ended) return
    const state = read()
    if (state === null) return end()
    if (state === 'working' || state === 'waiting') {
      started = true
      clearTimeout(timer)
      timer = undefined
      return
    }
    timer ??= setTimeout(end, started ? REST_MS : START_MS)
  }

  const unsubscribe = subscribe(check)
  check()
}
