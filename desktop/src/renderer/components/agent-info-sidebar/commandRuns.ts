import { create } from 'zustand'
import { useStore } from '../../store'
import type { Translate } from '../../i18n'
import { followRun } from './followRun'
import { runSkill } from './runSkill'

/**
 * The commands the column's buttons have launched and that are not over yet: what keeps the
 * button that launched one turning until its command is done.
 *
 * ITS OWN STORE, not the column's state: the column shows one agent at a time, and a command
 * goes on in an agent nobody is looking at. In memory only; after a restart no button turns.
 *
 * `key` NAMES THE BUTTON, not the command. The step's button puts its step in it, so a new
 * step, whose button is another one, is never held by the command that led to it.
 */
interface CommandRuns {
  runs: Record<string, true>
}

const useCommandRuns = create<CommandRuns>()(() => ({ runs: {} }))

const runId = (agentId: string, key: string) => `${agentId}:${key}`

const forget = (id: string) =>
  useCommandRuns.setState(({ runs }) => {
    const { [id]: _over, ...rest } = runs
    return { runs: rest }
  })

/** Whether a button of this agent is still waiting for its command. */
export function useIsRunning(agentId: string): (key: string) => boolean {
  const runs = useCommandRuns((state) => state.runs)
  return (key) => runId(agentId, key) in runs
}

/** `runSkill`, then follows the command to its end. A second press in between does nothing. */
export async function runCommand(agentId: string, key: string, text: string, t: Translate, name?: string): Promise<void> {
  const id = runId(agentId, key)
  if (id in useCommandRuns.getState().runs) return
  useCommandRuns.setState(({ runs }) => ({ runs: { ...runs, [id]: true } }))
  if (!(await runSkill(agentId, text, t, name))) return forget(id)
  followRun({
    read: () => useStore.getState().terminals.find((terminal) => terminal.id === agentId)?.state ?? null,
    subscribe: useStore.subscribe,
    onEnd: () => forget(id),
  })
}
