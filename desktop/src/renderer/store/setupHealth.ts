import { create } from 'zustand'
import type { GhCliStatus, McpHealthReport, McpServerState, SetupHealthSnapshot, SetupStatus } from '../../types'
import { getSetupStatus, SETUP_SIMULATION_EVENT } from '../dev/simulatedSetup'

/**
 * THE MACHINE'S READINESS, SHARED — what the status panel shows and what the title bar's
 * badge counts (#379).
 *
 * It used to be `StatusPanelMenu`'s local state, read when the sheet opened and forgotten
 * when it closed. The badge needs it with the sheet shut, so it lives here, and both read
 * the same rows through `statusPanelModel`: the badge cannot count a fault the panel does
 * not show, nor miss one it does.
 *
 * TWO SOURCES, filled two ways:
 * - `mcp` and `gh` are the main process's background check (`setup:health`): seeded at
 *   mount, then every snapshot it pushes, whether a run started, a run ended or a repair
 *   changed the registry.
 * - `setup` is read HERE, through `dev/simulatedSetup`, the one door every verdict on the
 *   setup goes through, so the dev switch's broken machine shows on the badge too. Read at
 *   mount, after each background run, on the simulation event, and when the panel opens or
 *   repairs something.
 *
 * Its own store rather than fields of the app's: nothing here is persisted, and nothing
 * else in the app needs to re-render when a check lands.
 */

export interface SetupHealthState {
  /** Null until the first read answered. */
  setup: SetupStatus | null
  /** The setup read itself failed (no IPC answer), not "answered: something is missing". */
  setupFailed: boolean
  mcp: { servers: McpServerState[]; report: McpHealthReport | null } | null
  gh: GhCliStatus | null
  /** When the background check last finished, or null before it has. */
  checkedAt: number | null
  /** A background check is in flight in the main process. */
  running: boolean
}

const INITIAL: SetupHealthState = { setup: null, setupFailed: false, mcp: null, gh: null, checkedAt: null, running: false }

export const useSetupHealth = create<SetupHealthState>()(() => ({ ...INITIAL }))

/** Reads overlap (a repair, a run, the panel opening): only the latest one asked may land. */
let setupRead = 0

/** Read the setup again. Never rejects: a failure is `setupFailed`. */
export async function refreshSetup(): Promise<void> {
  const read = ++setupRead
  try {
    const setup = await getSetupStatus()
    if (read === setupRead) useSetupHealth.setState({ setup, setupFailed: false })
  } catch {
    if (read === setupRead) useSetupHealth.setState({ setupFailed: true })
  }
}

/**
 * Take a snapshot from the main process, pushed or returned. One older than what is here
 * (an invoke reply overtaken by a push) is dropped. The setup is read again when the
 * snapshot carries a run that just finished (a background run is also the badge's chance to
 * notice a tool that went away) or follows a repair (`setupChanged`): a repair made from
 * Settings or the wizard keeps the same `checkedAt`, and the badge must still drop its row.
 */
export function applyHealth(snapshot: SetupHealthSnapshot, { refresh = true }: { refresh?: boolean } = {}): void {
  const previous = useSetupHealth.getState().checkedAt
  if (previous !== null && (snapshot.checkedAt === null || snapshot.checkedAt < previous)) return
  useSetupHealth.setState({ mcp: snapshot.mcp, gh: snapshot.gh, checkedAt: snapshot.checkedAt, running: snapshot.running })
  const runFinished = snapshot.checkedAt !== null && snapshot.checkedAt !== previous
  if (refresh && (runFinished || snapshot.setupChanged)) void refreshSetup()
}

/**
 * Start following: seed, listen, follow the dev switch. Once for the window, from the
 * title bar, which is mounted for as long as the app is. Returns the teardown.
 */
export function startSetupHealthSync(): () => void {
  const unsubscribe = window.electronAPI.setup.onHealth((snapshot) => applyHealth(snapshot))
  // The seed reads the setup itself, below: no second read for the snapshot.
  void window.electronAPI.setup.getHealth()
    .then((snapshot) => applyHealth(snapshot, { refresh: false }))
    .catch(() => undefined)
  void refreshSetup()
  const onSimulation = () => { void refreshSetup() }
  window.addEventListener(SETUP_SIMULATION_EVENT, onSimulation)
  return () => {
    unsubscribe()
    window.removeEventListener(SETUP_SIMULATION_EVENT, onSimulation)
  }
}
