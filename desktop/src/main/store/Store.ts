import type { WorkflowOverlay } from '../../workflow/overlay'
import type { AccountSettings, AppInstallationInfo, Config, Agent, HealthReportSubmission, HistoryEntry, OrgActivity, OrgSharedConfig, OrgAgent, PlanSession, PlanSessionRef, PlanSpecInput, PlanTicketsInput, SkillCounts, SkillHours, SkillInvocationInput, SkillRunEndInput, UsageEventInput, UsageStats, StoredRepository, RepositoryIdentity, UserProfile } from '../../types'

/**
 * Result of a backend reachability probe.
 *  - 'ok'           reachable + authenticated.
 *  - 'unauthorized' no valid session (logged out, or the refresh token was
 *                   rejected) — the app must fall back to the auth wall.
 *  - 'unreachable'  the backend could not be reached (offline / network error) —
 *                   the app must block with a "connection lost" screen. No grace
 *                   period, no offline mode.
 *  - 'disabled'     Supabase is not configured (isCloudEnabled() === false) —
 *                   the app must show the "cloud not configured" blocking screen.
 */
export type ConnectivityStatus = 'ok' | 'unauthorized' | 'unreachable' | 'disabled'

/**
 * How claiming a handle turned out.
 *
 * Three of the four outcomes are things the USER does something about, which is why
 * they are values rather than exceptions: `taken` means type another one, `invalid`
 * means the shape was refused by the column (and `validateUsername` should have said
 * so first — see `setUsername`), and `offline` means there is no session to write
 * through, which the card reports rather than silently swallowing. A transport failure
 * is none of those and still throws.
 */
export type UsernameWriteOutcome =
  | { ok: true }
  | { ok: false; reason: 'taken' | 'invalid' | 'offline' }

/**
 * How writing (or clearing) the profile photo turned out.
 *
 * ONE REASON, and it is `UsernameWriteOutcome`'s: there is no session to write
 * through. The photo has no equivalent of `taken` or `invalid` — a payload the bytes
 * rules refuse never reaches a session at all, it throws out of `parseAvatarDataUrl`
 * long before — so this is a two-state answer and not a three-state one.
 *
 * IT EXISTS BECAUSE `Promise<void>` COULD NOT SAY IT. Both writes used to return
 * nothing and simply stop when there was no session, which the IPC layer above had no
 * way to tell apart from a completed upload: it reported `{ ok: true }`, and the
 * Account tab then published the bytes it was holding to every surface that draws a
 * face. The change looked saved, in the card and in the sidebar, and was gone at the
 * next read — nothing had been written and nothing had failed. A write that did not
 * happen has to be sayable, which is all this type does.
 *
 * A transport failure is still NOT one of these. Like `setUsername`, the values here
 * are the outcomes a user acts on; everything else throws and is reported as an error.
 */
export type AvatarWriteOutcome =
  | { ok: true }
  | { ok: false; reason: 'offline' }

/**
 * A `repository_workflows` row as loaded. `revision` is its `updated_at`, verbatim as
 * the backend wrote it: an opaque token that a save hands back to say which version it
 * was based on, never parsed or compared as a date.
 */
export interface StoredWorkflow {
  definition: unknown
  revision: string
}

/**
 * The single persistence contract for config, agents and history. The Supabase
 * database is the single source of truth — there is deliberately NO local JSON
 * persistence behind any implementation of this interface. Callers keep an
 * in-memory cache (hydrated via the load methods) and write through via the
 * save/append methods.
 */
export interface Store {
  loadConfig(): Promise<Config | null>
  saveConfig(config: Config): Promise<void>

  // Repositories are first-class rows (personal or team), separate from the
  // config blob. Identity lives org-wide; the local path is per-user.
  /** Repos visible to the caller (own personal + active-org team), with the caller's own path. */
  listRepositories(): Promise<StoredRepository[]>
  /**
   * Create a repo row (owner = caller). `id` is client-generated; binds `path`
   * when provided. Returns the owner it stamped — the caller's user id — so the
   * in-memory config can hold it right away instead of waiting for the next
   * hydration. Ownership decides who may still edit a repo once it is shared,
   * so a null there would read as "not mine". Null when there is no session.
   */
  createRepository(repo: StoredRepository): Promise<string | null>
  /** Update a repo's shared identity (and org_id when sharing). Never changes owner. */
  updateRepository(id: string, patch: Partial<RepositoryIdentity>): Promise<void>
  /** Delete a repo row (owner or org admin, enforced by RLS). */
  deleteRepository(id: string): Promise<void>
  /**
   * Fill in the repo's shared clone address, if it has none yet.
   *
   * Separate from updateRepository because the capture is done by whoever binds
   * a local folder — typically a plain member, whom the update policy rejects.
   * The backend accepts it only while the column is null. Returns whether it wrote.
   */
  setRepositoryRemoteUrl(id: string, url: string): Promise<boolean>
  /** Set (or clear, when null) the caller's own local path binding for a repo. */
  setRepositoryPath(id: string, path: string | null): Promise<void>
  /**
   * The custom workflows of the repos visible to the caller, repo id → the stored
   * definition, unvalidated (main/workflow/workflows.ts decides whether it is usable),
   * and the row's revision. A repo absent from the record follows the default flow.
   * Never rejects: a failed read is `null`, kept apart from `{}` (no rows), so a
   * refresh that fails leaves the last loaded flows alone.
   */
  loadRepositoryWorkflows(): Promise<Record<string, StoredWorkflow> | null>
  /**
   * Store a repo's workflow overlay (workflow/overlay.ts), or delete it when null, which
   * puts the repo back on the default flow. Resolves to the row's new revision (null
   * once there is no row).
   *
   * OPTIMISTIC: `expectedRevision` is the revision the editor started from (null: it saw
   * no row, the default flow). A row that moved since, created, edited or deleted by
   * someone else, rejects with a StoreConflictError instead of being overwritten; the
   * one exception is a delete finding the row already gone, which is what it wanted.
   * Who may write is RLS's call (the repo's owner, or an admin of its org): a refusal
   * rejects with a StoreForbiddenError, any other failure with a plain Error. Unlike
   * the reads, this one does reject, because the editor that called it has to tell a
   * saved flow from one that is not.
   */
  saveRepositoryWorkflow(repoId: string, overlay: WorkflowOverlay | null, expectedRevision: string | null): Promise<string | null>

  loadAgents(): Promise<Agent[]>
  /** Upsert the caller's agents. Never destructive: an absent agent is left alone. */
  saveAgents(agents: Agent[]): Promise<void>

  /**
   * Soft-delete ONE agent (the user closed it). Never a hard delete: the row is
   * kept so its activity, usage and skill-invocation events keep their agent
   * link — a deleted row would null those FKs and orphan the history.
   *
   * Idempotent: closing an already-closed agent succeeds and changes nothing. NOT a
   * no-op for an agent the store never loaded, which it used to be — the id→uuid
   * binding is process-local, so "never loaded" describes a cold cache far more
   * often than a nonexistent agent, and returning quietly there is how a close came
   * back as a live agent after the next launch. An implementation must either
   * archive the row, defer the write durably, or reject — never report a write that
   * matched nothing as done. (NOOP_STORE stays a no-op: it persists nothing at all,
   * so it has nothing to lose.)
   */
  archiveAgent(appId: string): Promise<void>

  /** Org-wide agents roster (all members) for the team dashboard. Read-only. */
  loadOrgAgents(): Promise<OrgAgent[]>

  // `/magic:plan` sessions. Upserts, not appends: a session is ONE row per spec
  // file, rewritten as the spec fills in — see main/store/plan-sync.ts, the only
  // caller, which is also where the user's opt-out is enforced.
  /**
   * Upsert ONE plan session from its spec. Creates the row when the spec is still
   * a promise (no file yet), which is what records a plan whose agent was closed
   * before anything was written.
   *
   * Resolves to the session's id and short number, which is what links the planner to
   * its plan — or to nothing when there is no signed-in user to write as.
   */
  savePlanSpec(input: PlanSpecInput): Promise<PlanSessionRef | null>
  /**
   * Upsert the tickets ONE plan session created, resolving the session from the
   * spec path. Creates the session first when there is none — the tickets exist
   * in the tracker either way, so dropping them would be the worse loss.
   */
  savePlanTickets(input: PlanTicketsInput): Promise<void>
  /**
   * When each of the caller's own plan sessions last received its spec — the
   * projection the launch reconcile compares file mtimes against. Read-only.
   *
   * `specOversize` rides along because a spec past the ceiling never stamps
   * `specSyncedAt`, so the timestamp alone can never say "already known, and
   * unchanged" about one. See `reconcilePlanSpecs`.
   */
  loadPlanSyncState(): Promise<Pick<PlanSession, 'specKey' | 'specSyncedAt' | 'specOversize'>[]>

  /**
   * Append ONE activity event (append-only, fire-and-forget). Write-only: the
   * personal History feed that used to read these rows back is gone, and the Team
   * page reads the org-wide aggregate through loadOrgActivity instead.
   */
  appendHistory(entry: HistoryEntry): Promise<void>

  /** Append ONE aggregated usage snapshot at session end (append-only, fire-and-forget). */
  appendUsage(event: UsageEventInput): Promise<void>

  /**
   * OPEN ONE skill run (append-only, fire-and-forget). Driven by the PreToolUse
   * hook, so it fires on every run — including repeats that leave the agent's
   * status unchanged and therefore write nothing to the activity feed.
   */
  recordSkillInvocation(input: SkillInvocationInput): Promise<void>

  /**
   * CLOSE the most recent open run of a skill, recording when and how it ended.
   *
   * The other half of recordSkillInvocation. Sent by the skill's own final step,
   * which is the only thing that knows the workflow finished — so it can legitimately
   * never arrive, and a run left open reads as abandoned rather than as missing.
   * Returns whether a matching open run was found; false is a normal outcome (a run
   * started before this existed, or one whose start was never recorded), not an error.
   */
  closeSkillRun(input: SkillRunEndInput): Promise<boolean>

  /** Org-wide usage rows (all members) for the dashboard, aggregated client-side. Read-only. */
  loadOrgUsageStats(): Promise<UsageStats>

  /**
   * Run count per skill for ONE org, for the Team page. Read-only, open to any member
   * of that org.
   *
   * Aggregated by the DATABASE, unlike loadOrgUsageStats which pulls raw rows and sums
   * them here: skill_invocations gets one row per skill run and an active team reaches
   * thousands, of which the page needs eight numbers. The org is an explicit argument
   * rather than the resolved active one, because the Team page has a tab per org and
   * asks for whichever is open.
   */
  loadOrgSkillCounts(orgId: string): Promise<SkillCounts>

  /**
   * Run count per skill for the CALLER's own work outside any organization — the
   * Team page's Personal tab.
   *
   * Takes no org, and must not: these are the rows with a null org_id, readable by
   * their author alone. A separate method from loadOrgSkillCounts rather than a
   * nullable argument, because the two answer questions of different KINDS (a whole
   * team's work versus one person's) and a lost id would otherwise silently swap one
   * for the other.
   */
  loadPersonalSkillCounts(): Promise<SkillCounts>

  /**
   * How long the CALLER has spent inside the skills — every scope, all time plus the
   * current week.
   *
   * Takes no org and has no org variant, unlike the two rollups above: the RPC scopes
   * itself to the caller, which is what makes this a person's own figure rather than a
   * tab's. `null` means the read FAILED — an empty history is a resolved row of zeros,
   * and the two are shown differently.
   */
  loadSkillHours(): Promise<SkillHours | null>

  /**
   * Org-wide activity events (all members). Read-only, and open to any org
   * member — the RLS select policy is scoped by org, not by user. The only read
   * of activity_events left: nothing reads back the caller's own events.
   */
  loadOrgActivity(sinceMs: number, limit: number): Promise<OrgActivity>

  /** Admin-only: push the org's shared config (languages/commit/pullRequest/repoKeywords). */
  setOrgSharedConfig(orgId: string, shared: OrgSharedConfig): Promise<void>

  // Per-user profile (who the human is) — org-independent. Cloud is the source
  // of truth; the desktop mirrors it to ~/.config/magic-slash/profile.md so the
  // /magic:* skills can read it.
  loadProfile(): Promise<UserProfile | null>
  saveProfile(profile: UserProfile): Promise<void>

  // The ACCOUNT fields, which are not profile fields either — off load/saveProfile for
  // the photo's reason, and readable for a user whose profile is too incomplete for
  // loadProfile to return at all.
  /**
   * The handle, when the password last changed, and when the account was created —
   * everything the account card draws that is not already in `AuthStatus`.
   *
   * ONE CALL because the first two are two columns of one row. Never throws: each
   * field is separately nullable and each null is a state the card draws.
   */
  getAccountSettings(): Promise<AccountSettings>
  /**
   * Is `candidate` free for the caller to take? Their own current handle counts as
   * free, so re-saving it — or only changing its capitalisation — is not a collision.
   *
   * ADVISORY. It answers for the instant it ran and reserves nothing; the unique
   * index is what decides, at `setUsername`. An implementation that cannot find out
   * answers `true` rather than blocking a user out of a handle that may well be
   * theirs.
   */
  isUsernameAvailable(candidate: string): Promise<boolean>
  /**
   * Claim a handle. `username` is UNTRUSTED — it crosses the preload bridge — so a
   * caller validates its shape with `validateUsername` (desktop/src/username.ts)
   * first; the database states the same rule and an implementation reports a
   * violation as `invalid` rather than throwing.
   *
   * A handle somebody else holds is a RESULT and not a failure: the user acts on it
   * by typing another one. Everything that is not one of the three outcomes throws.
   */
  setUsername(username: string): Promise<UsernameWriteOutcome>

  // The profile PHOTO, which is not a profile field: the bytes live in the
  // `avatars` Storage bucket and only the path is on the row. Kept off
  // load/saveProfile deliberately — saveProfile rewrites every optional column
  // as `?? null`, and the photo must survive a profile edit (and a profile that
  // is too incomplete for loadProfile to return at all).
  /**
   * Store a WebP data URL as the caller's photo and point their row at it.
   *
   * `dataUrl` is UNTRUSTED — it crosses the preload bridge — so an implementation
   * validates it (prefix, base64, decoded size against AVATAR_MAX_BYTES, WebP
   * container) before it allocates or uploads anything, and throws when it will
   * not. `parseAvatarDataUrl` in desktop/src/avatar.ts is that check.
   *
   * Answers whether it WROTE, rather than returning nothing — see `AvatarWriteOutcome`.
   * An implementation with no session reports `offline`; it must never resolve as a
   * success it did not perform.
   */
  setAvatar(dataUrl: string): Promise<AvatarWriteOutcome>
  /**
   * Delete the caller's photo — the Storage object and the row's pointer.
   *
   * Same contract as `setAvatar`: a removal that could not be performed says so.
   */
  removeAvatar(): Promise<AvatarWriteOutcome>
  /** The caller's photo as a data URL, or null when there is none (or it cannot be read). */
  getAvatarDataUrl(): Promise<string | null>
  /**
   * Teammates' photos, keyed by user id: `{ <userId>: <storage object path> }` in,
   * `{ <userId>: 'data:image/webp;base64,…' }` out.
   *
   * Separate from getAvatarDataUrl rather than a loop around it, because the two ask
   * different questions of the database. That one starts from `auth.uid()` and reads
   * the pointer itself; these pointers are not readable here at all — `profiles` is
   * own-rows only — so they arrive from `list_org_members`, whose SECURITY DEFINER
   * window is the one place a member learns anything about a co-member. The caller
   * supplies them; this only fetches bytes.
   *
   * A user whose download fails is OMITTED from the result rather than mapped to null:
   * a photo that cannot be read right now is displayed as the generic-icon fallback,
   * which is what an absent key already means. Never throws — a roster must render
   * with no faces rather than not at all.
   */
  loadAvatarDataUrls(pathsByUserId: Record<string, string>): Promise<Record<string, string>>

  /**
   * Record which app version this machine runs, in `app_installations` (upsert on
   * (user_id, device_id)). Called once per launch after auth is established, so
   * the DB is refreshed at every start and after every auto-update.
   */
  recordAppInstallation(info: AppInstallationInfo): Promise<void>

  /**
   * Overwrite this machine's row in `machine_health_reports` (upsert on
   * (user_id, device_id)). True only when the row was written: false when there is no
   * session, or when the signed-in account is no longer `submission.userId`, the one the
   * report was built for. Throws when the backend refuses, like `recordAppInstallation`.
   */
  saveHealthReport(submission: HealthReportSubmission): Promise<boolean>

  /** Lightweight authed reachability probe used by the connectivity gate. */
  ping(): Promise<ConnectivityStatus>

  /** Remember which org subsequent reads/writes target (set on org switch). */
  setActiveOrgId(orgId: string | undefined): void
}

// ---------------------------------------------------------------------------
// Active store registry (dependency injection point)
// ---------------------------------------------------------------------------

/**
 * A write the backend refused on permission grounds (RLS, or a guard trigger), rather
 * than one that failed. Recognised by `code`, which survives where `instanceof` may not
 * (a mocked module, a re-thrown copy): see isStoreForbidden.
 */
export class StoreForbiddenError extends Error {
  readonly code = 'forbidden'
  constructor(message: string) {
    super(message)
    this.name = 'StoreForbiddenError'
  }
}

export function isStoreForbidden(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { code?: unknown }).code === 'forbidden'
}

/**
 * A write that lost a race: the row it was based on changed since it was read (an
 * optimistic save, see Store.saveRepositoryWorkflow). Nothing was written. Recognised
 * by `code`, like StoreForbiddenError: see isStoreConflict.
 */
export class StoreConflictError extends Error {
  readonly code = 'conflict'
  constructor(message: string) {
    super(message)
    this.name = 'StoreConflictError'
  }
}

export function isStoreConflict(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { code?: unknown }).code === 'conflict'
}

/**
 * A do-nothing store used before the real store is wired and in unit tests. It
 * keeps every persistence call a safe no-op and reports the backend as
 * unauthorized so nothing accidentally believes it is connected.
 */
export const NOOP_STORE: Store = {
  async loadConfig() { return null },
  async saveConfig() { /* no-op */ },
  async listRepositories() { return [] },
  async createRepository() { return null },
  async updateRepository() { /* no-op */ },
  async deleteRepository() { /* no-op */ },
  async setRepositoryRemoteUrl() { return false },
  async setRepositoryPath() { /* no-op */ },
  async loadRepositoryWorkflows() { return {} },
  async saveRepositoryWorkflow() { return null },
  async loadAgents() { return [] },
  async saveAgents() { /* no-op */ },
  async archiveAgent() { /* no-op */ },
  async loadOrgAgents() { return [] },
  async savePlanSpec() { return null },
  async savePlanTickets() { /* no-op */ },
  async loadPlanSyncState() { return [] },
  async appendHistory() { /* no-op */ },
  async appendUsage() { /* no-op */ },
  async recordSkillInvocation() { /* no-op */ },
  async closeSkillRun() { return false },
  async loadOrgUsageStats() { return { rows: [], capped: false } },
  async loadOrgSkillCounts() { return {} },
  async loadPersonalSkillCounts() { return {} },
  async loadSkillHours() { return null },
  async loadOrgActivity() { return { events: [], capped: false, since: new Date(0).toISOString() } },
  async setOrgSharedConfig() { /* no-op */ },
  async loadProfile() { return null },
  async saveProfile() { /* no-op */ },
  async getAccountSettings() {
    return { username: null, passwordChangedAt: null, accountCreatedAt: null, avatarUpdatedAt: null }
  },
  // Nothing is stored, so nothing is taken.
  async isUsernameAvailable() { return true },
  async setUsername() { return { ok: false as const, reason: 'offline' as const } },
  // `offline` and not a no-op, for the reason the two lines above already take: this
  // store persists nothing, so reporting a write it never made is the one answer it
  // must not give.
  async setAvatar() { return { ok: false as const, reason: 'offline' as const } },
  async removeAvatar() { return { ok: false as const, reason: 'offline' as const } },
  async getAvatarDataUrl() { return null },
  async loadAvatarDataUrls() { return {} },
  async recordAppInstallation() { /* no-op */ },
  // False: nothing was kept, and a caller told otherwise would not send it again.
  async saveHealthReport() { return false },
  async ping() { return 'unauthorized' },
  setActiveOrgId() { /* no-op */ },
}

let activeStore: Store = NOOP_STORE

/** Wire the concrete store (CloudStore in production; a fake in tests). */
export function setStore(store: Store): void {
  activeStore = store
}

/** The currently active store. Falls back to a safe no-op store. */
export function getStore(): Store {
  return activeStore
}

// ---------------------------------------------------------------------------
// Write-through failure reporting
// ---------------------------------------------------------------------------
// The cache modules (config/agents) write through to the store asynchronously and
// keep a synchronous read API. When a write-through fails the in-memory cache
// would silently diverge from the DB, so we surface the failure through a handler
// wired in the main process (emits an IPC event + re-hydrates). The append-only
// event tables (activity/usage/skills) are NOT reported here: they back no cache,
// so a lost write diverges nothing and would trigger a pointless rehydrate.

/** Which cache write failed to persist to the DB. */
export type StoreWriteKind = 'config' | 'agents'

type WriteErrorHandler = (kind: StoreWriteKind, error: unknown) => void

let writeErrorHandler: WriteErrorHandler | null = null

/** Wire the handler invoked whenever a write-through to the store fails. */
export function setWriteErrorHandler(handler: WriteErrorHandler | null): void {
  writeErrorHandler = handler
}

/** Report a write-through failure to the wired handler (no-op if none). */
export function reportWriteError(kind: StoreWriteKind, error: unknown): void {
  writeErrorHandler?.(kind, error)
}
