import { useEffect, useState } from 'react'
import type { TrayQuestion } from '../../types'

/**
 * A per-agent value the main process pushes: seeded with `get`, then replaced by every push
 * `subscribe` delivers for this agent. Reset as soon as the agent changes, so a switch never
 * shows the previous agent's value for the length of a read. An empty id reads nothing.
 */
export function useAgentPush<T>(
  terminalId: string,
  get: (id: string) => Promise<T | null>,
  subscribe: (onPush: (id: string, value: T | null) => void) => () => void,
): T | null {
  const [value, setValue] = useState<T | null>(null)
  useEffect(() => {
    setValue(null)
    if (!terminalId) return
    let live = true
    let pushed = false
    const unsubscribe = subscribe((id, next) => {
      if (id !== terminalId) return
      pushed = true
      setValue(next)
    })
    get(terminalId).then((initial) => {
      // A push that landed first is newer than this read.
      if (live && !pushed) setValue(initial)
    }).catch(() => {})
    return () => {
      live = false
      unsubscribe()
    }
    // `get` and `subscribe` are module-level functions: the id is the only input.
  }, [terminalId])
  return value
}

const getQuestion = (id: string) => window.electronAPI.terminal.getQuestion(id)
const onQuestion = (onPush: (id: string, value: TrayQuestion | null) => void) =>
  window.electronAPI.terminal.onQuestion(({ id, question }) => onPush(id, question))

/**
 * The question the agent is blocked on, kept current by `terminal:question`.
 *
 * SHARED by the agent pane (the chat's question card) and the right column (the plan's
 * Approve / Edit buttons, #395), so both read the same question and its token: an answer from
 * either clears it for the other through the same push.
 *
 * An empty id reads nothing: the column calls this for every agent, a non-coder included.
 */
export function usePendingQuestion(terminalId: string): TrayQuestion | null {
  return useAgentPush(terminalId, getQuestion, onQuestion)
}
