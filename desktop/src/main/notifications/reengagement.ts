import type { OrgAgent, OrgAgentChange } from '../../types'
import { t } from '../i18n'
import { addOrgAgentChangeListener } from '../cloud/realtime'
import { readConfig } from '../config/config'
import { loadSession } from '../cloud/session-store'
import { getStore } from '../store/Store'
import { parsePRUrl } from '../github'
import { prReviewNotification } from './pr-review-message'

// ---------------------------------------------------------------------------
// Re-engagement notifications (main process).
//
// Subscribes to the org-agents realtime stream (via the fan-out listener added
// in cloud/realtime) and surfaces two OS notifications designed to bring the
// user back into the app — the "no daily trigger" adoption blocker (#128):
//
//   (a) a colleague picked up a ticket the current user also has an agent for;
//   (b) one of the current user's own PRs went to changes-requested.
//
// Both fire through the shared notificationCallback (which already guards on
// !window.isFocused and wires click → focus), with a per-key 5-minute cooldown
// mirroring the PRReviewWatcher. We deliberately do NOT attempt GitHub-login-
// targeted "your review" notifications — there is no GH-identity mapping.
// ---------------------------------------------------------------------------

const COOLDOWN_MS = 5 * 60 * 1000

export function setupReengagementNotifications(
  showNotification: (title: string, body: string) => void,
): () => void {
  // owner_id (auth.users id) of the signed-in user. Re-read on every event so a
  // sign-out / different user is picked up without re-wiring.
  let myId: string | undefined = loadSession()?.user?.id
  // Latest known roster keyed by DB row uuid, so we can (1) know which tickets
  // the current user owns and (2) detect transitions (e.g. → changes-requested).
  const roster = new Map<string, OrgAgent>()
  const lastNotifiedAt = new Map<string, number>()
  let seeded = false
  let seeding = false

  const cooldownOk = (key: string): boolean => {
    const now = Date.now()
    const last = lastNotifiedAt.get(key) ?? 0
    if (now - last < COOLDOWN_MS) return false
    lastNotifiedAt.set(key, now)
    return true
  }

  // Seed the roster once from the store so "a colleague picked up MY ticket" can
  // match the current user's existing agents even if they never emit a change.
  // Best-effort: retried on the first realtime event if it returned empty (the
  // backend may not be authed/hydrated yet at wiring time).
  const ensureSeeded = async (): Promise<void> => {
    // `seeding` guards against an event burst on realtime connect each firing its
    // own concurrent (fire-and-forget) load before the first resolves.
    if (seeded || seeding) return
    seeding = true
    try {
      const agents = await getStore().loadOrgAgents()
      for (const a of agents) if (!roster.has(a.id)) roster.set(a.id, a)
      if (agents.length > 0) seeded = true
    } catch {
      /* keep seeded=false so a later event retries */
    } finally {
      seeding = false
    }
  }
  void ensureSeeded()

  const ownsTicket = (ticketId: string, exceptRowId: string): boolean => {
    for (const a of roster.values()) {
      if (a.id === exceptRowId || a.type === 'reviewer') continue
      if (a.ownerId === myId && a.ticketId === ticketId) return true
    }
    return false
  }

  const unsubscribe = addOrgAgentChangeListener((change: OrgAgentChange) => {
    // Re-read per event, letting myId go undefined on sign-out (the !myId guard
    // below then short-circuits) — no stale fallback that would keep firing
    // under the former identity while the channel is briefly still connected.
    myId = loadSession()?.user?.id
    void ensureSeeded()
    if (!myId) return

    const prev = roster.get(change.id)

    if (change.eventType === 'DELETE') {
      roster.delete(change.id)
      return
    }

    const agent = change.agent
    if (!agent) return
    roster.set(agent.id, agent)

    // A reviewer is on somebody else's work: it neither picks the ticket up nor owns the PR.
    if (agent.type === 'reviewer') return

    // (a) A colleague picked up a ticket the current user is also on.
    if (agent.ownerId && agent.ownerId !== myId && agent.ticketId && ownsTicket(agent.ticketId, agent.id)) {
      const isNewPickup = !prev || prev.ownerId !== agent.ownerId || prev.ticketId !== agent.ticketId
      if (isNewPickup && cooldownOk(`pickup:${agent.ticketId}:${agent.ownerId}`)) {
        showNotification(
          t('notification.pickup.title', { ticket: agent.ticketId }),
          t('notification.pickup.body', { ticket: agent.ticketId }),
        )
      }
    }

    // (b) One of the current user's own PRs transitioned to changes-requested.
    if (agent.ownerId === myId && agent.prReviews) {
      for (const review of agent.prReviews) {
        if (review.status !== 'changes-requested') continue
        const wasAlreadyChanges = prev?.prReviews?.some(
          (p) => p.repo === review.repo && p.status === 'changes-requested',
        )
        if (wasAlreadyChanges) continue
        // Per-kind opt-out, read per event so Settings → Notifications takes
        // effect on the next realtime change with no re-wiring. Absent means
        // never chosen, which is ON — only an explicit false silences it.
        if (readConfig().notifications?.prChangesRequested === false) continue
        if (cooldownOk(`changes:${review.prUrl ?? review.repo}`)) {
          // Worded by the shared composer, so this and the local watcher say the
          // same sentence about the same event — they used to differ.
          const { title, body } = prReviewNotification(t, {
            status: 'changes-requested',
            reviewers: review.reviewers,
            label: agent.ticketId ?? agent.name,
            prNumber: review.prUrl ? parsePRUrl(review.prUrl)?.number : undefined,
          })
          showNotification(title, body)
        }
      }
    }
  })

  return unsubscribe
}
