import { create } from 'zustand'
import type { UpdateStatus } from '../../preload'

/**
 * THE APP'S OWN UPDATE, SHARED: what the status panel's last row says (#380) and what the
 * title bar's badge counts with it.
 *
 * The update splash announces a downloaded release once; "Later" puts it away, and the
 * download then waits on disk for the next quit. This store keeps it in sight: the panel
 * reads it to show the version that is ready and offer the restart, with the sheet open or
 * shut.
 *
 * `status` is the updater's own word, pushed on `updater:status`; `version` is the one
 * running. `pending` is the release downloaded and waiting, kept apart from `status`: a
 * later check replaces `downloaded` with `checking`, then `error` if it fails, yet the
 * download is still on disk and still installs. In development a status pinned from the debug menu wins over the real one, the
 * same way it does in `UpdateModal`, and `simulated` says so: the restart then does nothing.
 */

export interface AppUpdateState {
  /** The installed version, or null until `getVersion()` answered. */
  version: string | null
  /** The updater's last status, or null until it answered. */
  status: UpdateStatus | null
  /** The release downloaded and not yet installed, whatever the checks said since. */
  pending: string | null
  /** A dev simulation is pinned: `status` is fake, and installing it must not be tried. */
  simulated: boolean
}

export const useAppUpdate = create<AppUpdateState>()(() => ({ version: null, status: null, pending: null, simulated: false }))

/** The real status and pending release, kept under a pinned simulation so unpinning goes back to them. */
let realStatus: UpdateStatus | null = null
let realPending: string | null = null

/**
 * Show a simulated status in place of the real one, or the real one again with null.
 * Dev only: `UpdateModal` walks its fake transfer through here, so the panel follows it.
 */
export function showSimulatedUpdate(status: UpdateStatus | null): void {
  if (!import.meta.env.DEV) return
  if (status) useAppUpdate.setState({ status, pending: status.type === 'downloaded' ? status.version : null, simulated: true })
  else if (useAppUpdate.getState().simulated) useAppUpdate.setState({ status: realStatus, pending: realPending, simulated: false })
}

/**
 * Install the downloaded release and restart, or nothing under a pinned dev simulation,
 * which has nothing on disk to install.
 */
export async function installAppUpdate(): Promise<void> {
  if (useAppUpdate.getState().simulated) return
  await window.electronAPI.updater.install()
}

function applyStatus(status: UpdateStatus): void {
  realStatus = status
  // Only a newer download replaces the pending release: nothing the updater says after
  // takes it off the disk.
  if (status.type === 'downloaded') realPending = status.version
  if (useAppUpdate.getState().simulated) return
  if (useAppUpdate.getState().pending !== realPending) useAppUpdate.setState({ pending: realPending })
  // A transfer's progress ticks many times a second and no reader of this store shows it:
  // keep the first `downloading`, so the title bar and the panel do not re-render per tick.
  if (status.type === 'downloading' && useAppUpdate.getState().status?.type === 'downloading') return
  useAppUpdate.setState({ status })
}

/**
 * Start following: listen first, then seed. The startup check can land before this mounts,
 * so the pushed event alone would miss it; the seed covers that gap, but loses to anything
 * the stream already delivered. Once for the window, from the title bar. Returns the teardown.
 */
export function startAppUpdateSync(): () => void {
  let streamed = false
  let cancelled = false
  const unsubscribe = window.electronAPI.updater.onStatus((status) => {
    streamed = true
    applyStatus(status)
  })
  void window.electronAPI.updater.getStatus()
    .then((status) => { if (!cancelled && !streamed) applyStatus(status) })
    .catch(() => undefined)
  void window.electronAPI.updater.getVersion()
    .then((version) => { if (!cancelled) useAppUpdate.setState({ version }) })
    .catch(() => undefined)

  return () => {
    cancelled = true
    unsubscribe()
  }
}
