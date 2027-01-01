import { app, ipcMain, type BrowserWindow } from 'electron'
import type { ConnectivityStatus, StoreWriteKind } from '../store/Store'
import { getStore, setWriteErrorHandler } from '../store/Store'
import { ensureHydrated, rehydrate, resetHydration } from '../store/hydrate'
import { flushOutbox } from '../store/outbox'
import { reconcilePlanSpecs } from '../store/plan-sync'
import { flushPendingArchives } from '../store/pending-archives'
import { drainSkillSpool } from '../usage/skill-spool'
import { migrateConfig } from '../config/migrate'
import { applyRemoteSettingsRow, refreshWorkflows, scheduleRemoteRefresh, setRemoteSyncEmitters } from '../config/remote-sync'
import { notifyWorkflowsChanged } from '../workflow/notify'
import { recordAppInstallation } from '../app-installation'
import { validateAllRepoPaths } from '../config/repo-validation'
import { readConfig } from '../config/config'
import { completeMachineSetup } from '../setup/bootstrap'
import { healthReporter, setupHealth } from './setup-handlers'
import { restoreAgents } from './terminal-handlers'
import {
  startOrgAgentsRealtime,
  stopOrgAgentsRealtime,
  isOrgAgentsRealtimeActive,
  setRealtimeEmitters,
} from '../cloud/realtime'
import { loadSession } from '../cloud/session-store'
import {
  getActiveSyncUserId,
  setUserSyncHandlers,
  startUserSyncRealtime,
  stopUserSyncRealtime,
} from '../cloud/settings-realtime'
import { resumePlanLive, setPlanLiveEmitters, suspendPlanLive } from '../cloud/plan-live'
import { resumeRemoteRelay, suspendRemoteRelay } from '../remote/relay'

let restoredOnce = false

/**
 * The gate probe, captured at setup so other IPC paths can drive it. Null until
 * setupConnectivityHandlers() has run.
 */
let runCheck: (() => Promise<ConnectivityStatus>) | null = null

/**
 * Re-run the gate probe NOW and push the result to the renderer.
 *
 * The renderer only polls `connectivity:check` every 20s (and on window focus),
 * so an auth transition triggered from inside the app — signing out from
 * Settings, deleting the account — would otherwise leave the app rendering as if
 * still signed in until the next poll. Calling this makes the renderer's gate
 * flip immediately (and runs the same 'unauthorized' teardown as any other
 * probe). No-op before the handlers are set up.
 */
export async function refreshConnectivity(): Promise<void> {
  await runCheck?.()
}

/**
 * Connectivity + hydration gate for the main process. The renderer polls
 * `connectivity:check` (on an interval, on window focus, and before mutating
 * calls); the whole app is blocked in the renderer until this reports 'ok'.
 *
 *  - 'ok'           → hydrate caches from the store, normalize config, restore
 *                     agents once, and surface any invalid repo paths.
 *  - 'unauthorized' → reset caches + hydration so the next user starts clean.
 *  - 'unreachable'/'disabled' → the renderer shows the corresponding block.
 */
export function setupConnectivityHandlers(getMainWindow: () => BrowserWindow | null): void {
  const emitInvalidRepos = () => {
    const invalid = validateAllRepoPaths()
    getMainWindow()?.webContents.send('repos:invalid', invalid)
  }

  // Forward org-agents realtime events + channel health to the renderer (team
  // dashboard + live indicator). Wired once; the realtime module holds the
  // channel lifecycle.
  setRealtimeEmitters(
    (change) => getMainWindow()?.webContents.send('org:agentsChanged', change),
    (status) => getMainWindow()?.webContents.send('org:realtimeStatusChanged', status),
  )

  // The open plan's channels (#306): who else is on it, a nudge to re-read it, and their
  // health. The renderer asks for a plan with `plans:live:open`; what the channels say
  // comes back here, so the renderer never holds a socket of its own.
  setPlanLiveEmitters({
    presence: (presence) => getMainWindow()?.webContents.send('plans:live:presence', presence),
    changed: (change) => getMainWindow()?.webContents.send('plans:live:changed', change),
    status: (status) => getMainWindow()?.webContents.send('plans:live:status', status),
  })

  // Same wiring for the user-scoped channels: a setting or a repository changed
  // on the web app (or on another machine) is adopted by remote-sync, then the
  // renderer is handed the new config so the interface follows without a restart.
  setRemoteSyncEmitters({
    onConfigChanged: (config) => getMainWindow()?.webContents.send('config:changed', config),
    onRepositoriesReloaded: () => emitInvalidRepos(),
    // Sent to every window, like a save from this app (config:saveRepositoryWorkflow).
    onWorkflowsChanged: (repoIds) => notifyWorkflowsChanged(repoIds),
  })

  setUserSyncHandlers({
    onSettingsRow: (row) => applyRemoteSettingsRow(row),
    onRepositoriesChanged: () => scheduleRemoteRefresh(),
    // A flow saved elsewhere. Its own reload: the config reload would find the config
    // unchanged and stop there. A repository reload refreshes the flows too, since
    // sharing a repo changes which of them are visible.
    onWorkflowsChanged: () => void refreshWorkflows(),
    // A (re)subscription is the only hint that events were missed: nothing is
    // replayed, so a sleep, a network drop or a token refresh leaves the local
    // copy silently behind. This also covers the FIRST join, which is not waste:
    // hydration runs before the channels open, and a change landing in that gap
    // would otherwise go unseen until the next launch. Every channel joining at
    // once collapses into one reload via the debounce, and that reload covers the
    // flows as well.
    onResubscribed: () => scheduleRemoteRefresh(),
  })

  const check = async (): Promise<ConnectivityStatus> => {
    const status = await getStore().ping()

    if (status === 'ok') {
      try {
        // Whose config the lines below are about to load, for the health report: read before,
        // so that a session changing meanwhile cannot put it under the next account's name.
        const hydratedFor = loadSession()?.user?.id ?? null
        // BEFORE hydrating, and awaited: a close whose stamp never landed is
        // replayed here, so the roster this hydration reads already excludes it
        // through the store's own `archived_at is null` filter. Flushing after
        // would leave the agent in the cache — and restored, with a live PTY —
        // until the next hydration. Never rejects; an entry it cannot deliver
        // stays for the next tick.
        await flushPendingArchives()
        await ensureHydrated()
        // migrateConfig only ever changes data on the first post-upgrade pass;
        // run it (and restoreAgents) once rather than on every 20s poll/focus.
        if (!restoredOnce) {
          restoredOnce = true
          migrateConfig(app.getVersion())
          restoreAgents()
          // Record this launch's app version for this machine. Fire-and-forget:
          // it is telemetry and must never delay or break the gate.
          void recordAppInstallation(app.getVersion())
          // Finish the machine setup the install script used to do. HERE and not on
          // the launch path because both halves need the hydrated config: the
          // permission allowlist must reflect the user's real integration choice
          // (pre-hydration it is still the default), and so must the set of MCP
          // servers to register. Fire-and-forget, for the same reason as above.
          //
          // The background setup check (#379) follows it: `claude mcp list` then sees the
          // servers this just registered, and they are read against the real
          // integration choice. completeMachineSetup never rejects.
          //
          // And the health report (#415) opens just before that check, so that its answer is
          // the first one sent. The opening is taken out now and handed back then: a sign-out
          // in between voids it, and this late `then` opens nothing for the next account.
          const opening = healthReporter.beginSetup(hydratedFor)
          void completeMachineSetup(readConfig().integrations).then(() => {
            healthReporter.markReady(opening)
            setupHealth.afterMachineSetup()
          })
          // Plan specs whose upload never landed — the app was offline or shut down
          // when the skill pinged, and a ping is fire-and-forget by design. HERE
          // rather than in restoreAgents(), which returns early as soon as a
          // terminal is already running (the normal case), so a reconcile hung
          // there would almost never run. After ensureHydrated: it walks the agents
          // cache. Fire-and-forget, like the two calls above.
          void reconcilePlanSpecs()
        }
        emitInvalidRepos()
        // The backend is reachable and authed — the one condition under which
        // queued events can land. Fire-and-forget for the same reason as the
        // installation record: a backlog must never delay or break the gate. The
        // flush self-guards on an empty queue, so the common case costs nothing.
        //
        // Ordered: the spool hands its runs to recordSkillInvocation, which queues
        // them in the outbox if the write fails, so draining first gives them a
        // chance to go out in this same tick rather than waiting for the next.
        void drainSkillSpool().then(() => flushOutbox())
        // Start the agents realtime subscription once the backend is reachable
        // + authed. It spans every org the user belongs to (RLS scopes the
        // socket), so there is no org to resolve first.
        if (!isOrgAgentsRealtimeActive()) {
          void startOrgAgentsRealtime().catch((error) =>
            console.error('[connectivity] failed to start realtime:', error),
          )
        }
        // The settings/repositories channels are USER-scoped: no org is resolved
        // for them, which is deliberate — preferences belong to the account, so
        // they must sync for a user with no membership too, and an org switch must
        // not interrupt them.
        if (!getActiveSyncUserId()) {
          const uid = loadSession()?.user?.id
          if (uid) {
            void startUserSyncRealtime(uid).catch((error) =>
              console.error('[connectivity] failed to start settings realtime:', error),
            )
          }
        }
        // A plan still open on the page whose channels went down — a join that missed its
        // deadline, a sign-in after a sign-out, an open made offline — is joined again here,
        // and asks the page to re-read on its first join: nothing is replayed. A no-op when
        // no plan is wanted or the wanted one is already joined, which it checks itself.
        void resumePlanLive().catch((error) =>
          console.error('[connectivity] failed to resume plan realtime:', error),
        )
        // The relay to paired phones (#352): joined only while remote mode is on, which it
        // checks itself. Also the place an account switch is noticed: a different session
        // user leaves the previous account's channel and identity before anything is joined.
        void resumeRemoteRelay().catch((error) =>
          console.error('[connectivity] failed to resume the remote relay:', error),
        )
      } catch (error) {
        console.error('[connectivity] hydration failed:', error)
      }
    } else if (status === 'unauthorized') {
      restoredOnce = false
      resetHydration()
      // No report until the next account's own machine setup.
      healthReporter.reset()
      // Session gone → tear down the realtime channels so the next user starts clean.
      void stopOrgAgentsRealtime()
      void stopUserSyncRealtime()
      // Suspended rather than closed: the page may still be mounted behind the sign-in
      // gate, and the plan it holds is joined again on the next 'ok'. The page's own
      // unmount is what closes it for good.
      void suspendPlanLive()
      // The relay leaves its channel and forgets the account's identity and phones from
      // memory: the next account must not seal for this one's devices. Remote mode stays as
      // it was, and the next 'ok' joins again for whoever signed in.
      void suspendRemoteRelay()
    }

    getMainWindow()?.webContents.send('connectivity:statusChanged', status)
    return status
  }

  runCheck = check

  ipcMain.handle('connectivity:check', async (): Promise<ConnectivityStatus> => check())

  // Report configured repositories whose path is missing or not a git repo.
  ipcMain.handle('repos:getInvalid', async () => validateAllRepoPaths())

  // A write-through to the store failed: the in-memory cache may have diverged
  // from the DB. Tell the renderer (toast) and re-sync the caches from the DB so
  // they converge back rather than staying diverged (the failed change is lost —
  // the user is told so they can retry).
  setWriteErrorHandler((kind: StoreWriteKind, error: unknown) => {
    getMainWindow()?.webContents.send('store:writeError', { kind })
    void rehydrate()
      .then(() => emitInvalidRepos())
      .catch((rehydrateError) => console.error('[connectivity] rehydrate after write error failed:', rehydrateError))
    console.error(`[connectivity] store write failed (${kind}):`, error)
  })
}
