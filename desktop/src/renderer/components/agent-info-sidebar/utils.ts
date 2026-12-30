import type { Translate } from '../../i18n'
import type { AgentType, TerminalMetadata, ToVerifyItem } from '../../../types'
import { JIRA_KEY, normalizeTicketId } from '../../utils/taskAgents'

// Format a timestamp (ms) to compact relative time (now, 5min, 2h, 3d, 1w, 2mo, 1y).
// The translator is a parameter rather than a hook call: this stays a pure
// function, callable from a node-environment test and from a non-component path.
export function formatTimestamp(tsCreate: number, now: number | undefined, t: Translate): string {
  const current = now ?? Date.now()
  const diffMs = current - tsCreate
  if (diffMs < 60_000) return t('relative.now')

  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return t('relative.minutes', { count: minutes })

  const hours = Math.floor(diffMs / 3_600_000)
  if (hours < 24) return t('relative.hours', { count: hours })

  const days = Math.floor(diffMs / 86_400_000)
  if (days < 7) return t('relative.days', { count: days })

  const weeks = Math.floor(days / 7)
  if (weeks < 5) return t('relative.weeks', { count: weeks })

  const months = Math.floor(days / 30)
  if (months < 12) return t('relative.months', { count: months })

  const years = Math.floor(days / 365)
  return t('relative.years', { count: years })
}

// git's relative dates arrive as English prose ("2 hours ago", "1 month, 2 weeks
// ago") whatever the interface language, because that is what the CLI emits. Only
// the unit is ours to translate, so the number is parsed out and re-rendered
// through the catalogue: "3 weeks ago" → "3w" in English, "3 sem" in French.
const RELATIVE_UNIT_KEYS = {
  second: 'relative.seconds',
  minute: 'relative.minutes',
  hour: 'relative.hours',
  day: 'relative.days',
  week: 'relative.weeks',
  month: 'relative.months',
  year: 'relative.years',
} as const

// Format relative date to short format (15min, 3h, 1d, 15d, 1mo5d, etc.)
export function formatRelativeDate(relativeDate: string, t: Translate): string {
  // Parse git's relative date format (e.g., "2 hours ago", "3 days ago", "1 month, 2 weeks ago")
  const match = relativeDate.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s*(?:,\s*(\d+)\s+(day|week)s?)?/i)
  if (!match) return relativeDate

  const value = parseInt(match[1])
  const unit = match[2].toLowerCase() as keyof typeof RELATIVE_UNIT_KEYS
  const subValue = match[3] ? parseInt(match[3]) : 0
  const subUnit = match[4]?.toLowerCase() as keyof typeof RELATIVE_UNIT_KEYS | undefined

  const unitKey = RELATIVE_UNIT_KEYS[unit]
  let result = unitKey ? t(unitKey, { count: value }) : `${value}${unit}`

  // Add sub-unit if present (e.g., "1 month, 5 days" -> "1mo5d")
  if (subValue && subUnit) {
    const subKey = RELATIVE_UNIT_KEYS[subUnit]
    result += subKey ? t(subKey, { count: subValue }) : `${subValue}${subUnit}`
  }

  return result
}

/**
 * Which tracker a ticket ID belongs to, read from its shape alone.
 *
 * GitHub accepts the `#` or no `#`: `/magic:start` takes `^#?\d+$` from the person
 * and then uses the ID verbatim for the worktree directory and the branch name
 * (`magic-slash-196`, `feature/magic-slash-196-…`), so what it writes to
 * `/metadata` is the bare number. Requiring the `#` here is what left issues 196
 * and 197 with no mark and no link while Jira tickets beside them worked. The `#`
 * cannot simply be added upstream either: unencoded in a URL it opens a fragment,
 * so curl would drop it along with every parameter after it.
 *
 * Pure digits are unambiguous — a Jira key always carries its `ABC-` prefix.
 *
 * Returns null for anything else: a hand-typed reference is still a valid ticket
 * ID, and a wrong mark next to it would be worse than none.
 *
 * The id goes through `normalizeTicketId` first, and the Jira shape is `JIRA_KEY` —
 * both shared with the Tasks card rather than restated here. Sharing the pattern
 * alone was not enough: that function trims and drops a leading `#` BEFORE testing
 * the shape, so testing the raw value here still disagreed with it on ` #PROJ-123 `
 * — folded to a Jira key there, `null` here, the ticket losing its mark and link in
 * the sidebar while the card marked it. What the two must share is the whole
 * question "what ticket is this", not just the last step of answering it.
 *
 * `\d+` needs no `#?` for the same reason: the normaliser has already removed it.
 */
export function detectTicketProvider(ticketId: string | undefined): 'github' | 'jira' | null {
  const id = normalizeTicketId(ticketId)
  if (!id) return null
  if (/^\d+$/.test(id)) return 'github'
  if (JIRA_KEY.test(id)) return 'jira'
  return null
}

/**
 * The tracker URL for a ticket ID, or null when none can be built — the ID is not
 * recognised, or the tracker it belongs to has no base URL configured.
 *
 * Deliberately separate from `detectTicketProvider`: the mark shows on shape alone,
 * so an unlinkable ID still says which tracker it came from.
 *
 * The path segment is the NORMALISED id, which is what makes the widened detection
 * safe: now that ` #PROJ-123 ` is recognised, appending it raw would have produced a
 * URL carrying a space and a `#` — and everything after the `#` is a fragment, so
 * the link would have opened the tracker's home page instead of the ticket. The
 * normaliser strips both, and its trailing `#` comment above still holds: that
 * character is display sugar and never part of a path.
 */
export function buildTicketLink(
  ticketId: string | undefined,
  urls: { jiraUrl?: string; githubIssuesUrl?: string },
): string | null {
  const id = normalizeTicketId(ticketId)
  const provider = detectTicketProvider(id)
  if (!id || !provider) return null

  const base = provider === 'github' ? urls.githubIssuesUrl : urls.jiraUrl
  if (!base) return null

  return `${base.replace(/\/+$/, '')}/${id}`
}

/**
 * Resolve an agent's kind, applying the default an absent one means.
 *
 * Absent is common and is not an error: every agent created before the type existed
 * has none, and so does one whose skill has not announced yet. `coder` is what all of
 * those were, so that is what absent reads as — never `planner`, which would put a
 * spec panel in front of someone writing code.
 *
 * Takes `string` rather than `AgentType` on purpose: a newer build can persist a kind
 * this one has never heard of, and that must fall back rather than render as itself.
 */
export function resolveAgentType(type: string | undefined): AgentType {
  return type === 'planner' || type === 'reviewer' || type === 'global' ? type : 'coder'
}

/**
 * Does this agent's sidebar show the live spec instead of the ticket card?
 *
 * Keyed on the agent's TYPE, not on its status. It used to read the status —
 * `planning`/`planned` meant a spec panel — which meant a planner had no layout until
 * its first status arrived, and that renaming either value silently disabled the
 * panel for everyone. The type is declared at creation, so the layout is right from
 * the first render.
 */
export type SpecPanelMode = 'replace' | 'hidden'

export function getSpecPanelMode(type: string | undefined): SpecPanelMode {
  return resolveAgentType(type) === 'planner' ? 'replace' : 'hidden'
}

/**
 * The statuses each kind of agent can be in, in workflow order.
 *
 * EXHAUSTIVE BY TYPE across the three lists put together, and that is the point: this is
 * the whole contract between the statuses the skills write and the ones the picker
 * offers. Renaming a status in `TerminalMetadata` (desktop/src/types.ts) is a compile
 * error here rather than a value that quietly disappears from every menu.
 *
 * `''` — no status — belongs to a coder and a planner: it is where they start. A reviewer
 * never was without one: the type and `reviewing` arrive in the same call.
 */
export const STATUSES_BY_TYPE: Record<AgentType, readonly NonNullable<TerminalMetadata['status']>[]> = {
  planner: ['', 'planning', 'planned'],
  coder: [
    '',
    'in progress',
    'committed',
    'ready for PR',
    'PR created',
    'CI green',
    'in review',
    'changes requested',
    'Review addressed',
    'PR merged',
    'done',
  ],
  reviewer: ['reviewing', 'reviewed'],
  // A global session has no workflow: no status to pick.
  global: [''],
}

/**
 * Split an ABSOLUTE spec path into the `(repoPath, filePath)` pair `config:readFile`
 * takes.
 *
 * Written with string operations rather than node's `path`: this runs in the
 * renderer bundle, where the builtin is not available, and in the node-environment
 * test suite, where importing it would hide that.
 *
 * The pair looks redundant — dirname plus basename is just the path again — and that
 * is exactly why it is NOT a security boundary. `config:readFile` resolves
 * `path.resolve(repoPath, filePath)` and checks the result sits under `repoPath`,
 * which a directory and its own child satisfy by construction: passing the pair this
 * way makes that check succeed for any path at all. It is a formatting helper, not an
 * authorization gate, and it must never be read as one.
 *
 * What actually constrains the path is `isSpecPath` in `main/store/spec-file.ts`,
 * applied by the `/metadata` route before `specPath` is ever stored — that route is
 * the only untrusted entry point, since it is a loopback server any local process can
 * call. No repo root is involved here, and none could be: an agent can hold several
 * repositories and the spec need not live inside any of them.
 *
 * Returns null for an empty or relative path — `TerminalMetadata.specPath` is
 * documented absolute, so anything else is a writer bug and guessing a root for it
 * would read some unrelated file.
 */
export function splitSpecPath(specPath: string | undefined): { repoPath: string; filePath: string } | null {
  if (!specPath) return null
  const trimmed = specPath.trim()
  if (!trimmed.startsWith('/')) return null

  const lastSlash = trimmed.lastIndexOf('/')
  const filePath = trimmed.slice(lastSlash + 1)
  // A path that ends on its separator names a directory, not a spec.
  if (!filePath) return null

  return { repoPath: lastSlash === 0 ? '/' : trimmed.slice(0, lastSlash), filePath }
}

/**
 * Has the reader scrolled the spec away from its top?
 *
 * The spec panel opens at the TOP — a spec is read from its first line, not tailed
 * like a log — so the only scroll question left is whether to offer the way back up.
 *
 * Takes the number rather than an `Element` on purpose: the suite runs on node with
 * no DOM, so a signature that named `HTMLElement` would be untestable — and this
 * threshold is exactly the part worth testing.
 *
 * The tolerance absorbs sub-pixel scroll positions and the elastic overscroll macOS
 * reports: a strict `> 0` would flash the control on a touchpad twitch.
 */
export const SPEC_SCROLL_TOLERANCE_PX = 32

export function hasScrolledFromTop(metrics: { scrollTop: number }): boolean {
  return metrics.scrollTop > SPEC_SCROLL_TOLERANCE_PX
}

/**
 * The agent's "to test by you" list with one point ticked or unticked.
 *
 * A NEW ARRAY, and the untouched items kept by reference: the store compares by identity,
 * and the list is written back whole to the agent's metadata. An index past either end
 * changes nothing (the same array comes back), so a click that raced a re-send from the
 * agent cannot tick a point that is no longer there.
 */
export function toggleToVerify(items: ToVerifyItem[], index: number, checked: boolean): ToVerifyItem[] {
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return items
  // An answer settles what was reported before it: a point that works has no problem left.
  return items.map((item, i) => {
    if (i !== index) return item
    const { problem: _settled, ...rest } = item
    return { ...rest, checked }
  })
}

/** The longest report kept on a point. What is sent to the agent is the whole of it. */
export const MAX_TO_VERIFY_PROBLEM = 1000

/** The list with the point at `index` reported as broken, and in the agent's hands. */
export function reportToVerify(items: ToVerifyItem[], index: number, text: string): ToVerifyItem[] {
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return items
  const problem = { text: text.trim().slice(0, MAX_TO_VERIFY_PROBLEM), state: 'fixing' as const }
  return items.map((item, i) => (i === index ? { ...item, checked: false, problem } : item))
}

/**
 * One id per row, stable while the list is replaced around it: its worktree, its text, and
 * which occurrence of that pair it is. What the card opens and drafts is remembered by it.
 */
export function listRowIds(items: readonly { source?: string; text: string }[]): string[] {
  const seen = new Map<string, number>()
  return items.map(({ source = '', text }) => {
    const base = `${source}\u0000${text}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return `${base}\u0000${n}`
  })
}

/** Every point is ticked: nothing left to test. An empty list has nothing to have tested. */
export function isToVerifyDone(items: readonly ToVerifyItem[]): boolean {
  return items.length > 0 && items.every((item) => item.checked)
}

/** The reader's last press on the chevron, and whether the list was all ticked at that moment. */
export interface ToVerifyFold {
  open: boolean
  done: boolean
}

/**
 * Whether the list is out: while there is something left to test, until the reader says
 * otherwise. Their choice holds only for the state it was made in, so ticking the last
 * point folds a list opened by hand, and a point unticked or a new list brings it back.
 */
export function isToVerifyOpen(fold: ToVerifyFold | undefined, done: boolean): boolean {
  return fold && fold.done === done ? fold.open : !done
}

/**
 * Whether the test list is out when the reader has said nothing: only on the step that asks
 * for the tests ("Code done", before the commit), and while something is left to tick. While
 * the commits are written, on the pull request and after, it is folded: the tests are behind.
 */
export function toVerifyOutByDefault(stage: string, committing: boolean, done: boolean): boolean {
  return stage === 'commit' && !committing && !done
}

/** The reader's last press on the commits card's chevron, and what the default was then. */
export interface CommitsFold {
  open: boolean
  byDefault: boolean
}

/**
 * Whether the commits are out when the reader has said nothing: until the pull request is
 * open, and again while more of them are being written. Never while there is none: the card
 * would only say so, and it stays folded on its heading until the first one lands.
 */
export function commitsOutByDefault(hasPullRequest: boolean, committing: boolean, count: number): boolean {
  return count > 0 && (!hasPullRequest || committing)
}

/**
 * Whether the review comments are out when the reader has said nothing: while some are left
 * to handle, and when they could not be read, so the reason shows. While they are being read the
 * section holds itself shut, whatever this says.
 */
export function reviewCommentsOutByDefault(toHandle: number, loaded: boolean): boolean {
  return !loaded || toHandle > 0
}

/**
 * Whether Claude's review is out when the reader has said nothing: while it is a draft, the
 * moment Claude asks what to post. Once posted, or kept back, it folds on its heading, which
 * still says how many went out; a new draft brings it back.
 */
export function reviewResultOutByDefault(state: 'draft' | 'posted' | 'not-posted'): boolean {
  return state === 'draft'
}

/** As `isToVerifyOpen`: the reader's choice holds until the default itself changes. */
export function isCommitsOpen(fold: CommitsFold | undefined, byDefault: boolean): boolean {
  return fold && fold.byDefault === byDefault ? fold.open : byDefault
}
