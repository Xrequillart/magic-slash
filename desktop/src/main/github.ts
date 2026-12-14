import { execFileSync } from 'child_process'
// These shapes are the shared contract (`src/types.ts`), not this module's own —
// they used to be declared here as well, and every importer now takes them from
// there directly.
import type { AggregatedPRStatus, AggregatedReviewStatus, PRStatusError, PRStatusSnapshot } from '../types'
import { fetchPRStatusGraphQL } from './github-graphql'
import { runInLoginShellSync } from './setup/shell-exec'
import { getCommonPaths } from './utils/paths'

/**
 * Runs a `gh` subcommand the way the USER's terminal would.
 *
 * An app launched from the Finder or the Dock inherits launchd's environment, where
 * PATH is roughly /usr/bin:/bin:/usr/sbin:/sbin — and Homebrew's `gh` lives in
 * /opt/homebrew/bin. A bare execFileSync('gh', ...) therefore fails with ENOENT on a
 * machine whose terminal runs `gh auth token` fine, and the watcher reported "no
 * GitHub token" to someone who was perfectly logged in.
 *
 * Two steps, cheapest first: the common install prefixes cover Homebrew, nvm, volta
 * and ~/.local/bin without spawning a shell; the login-shell fallback sources the
 * user's profile, which is the only way to see a `gh` managed by mise, asdf or an
 * exotic npm prefix. Returns null when both come up empty — "not logged in" and
 * "not installed" are the same answer to every caller here.
 */
function runGh(args: string[]): string | null {
  const env = { ...process.env, PATH: [...getCommonPaths(), process.env.PATH || ''].join(':') }
  try {
    return execFileSync('gh', args, { env, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch {
    const { ok, stdout } = runInLoginShellSync(`gh ${args.join(' ')}`)
    return ok ? stdout : null
  }
}

/**
 * The `gh auth token` result, memoised for the process lifetime.
 *
 * `execFileSync` spawns a subprocess, and this used to run on EVERY request — three
 * spawns per watched PR per tick. Only a real token is memoised: a null means "not
 * logged in yet", and someone who runs `gh auth login` while the app is open must be
 * picked up without a restart. Invalidated by `clearGitHubTokenCache()`, which the
 * GraphQL layer calls on a 401 so a rotated/revoked token is re-read once.
 */
let cachedToken: string | null = null

export function getGitHubToken(): string | null {
  if (cachedToken) return cachedToken
  cachedToken = runGh(['auth', 'token'])?.trim() || null
  return cachedToken
}

/** Drops the memoised token, so the next read re-runs `gh auth token`. */
export function clearGitHubTokenCache(): void {
  cachedToken = null
}

/** Extract the account handle from `gh auth status` output (either format). */
function parseGhAccount(text: string): string | undefined {
  return text.match(/account\s+(\S+)/i)?.[1] || text.match(/Logged in to \S+ as (\S+)/i)?.[1]
}

/**
 * Detects GitHub CLI auth status for DISPLAY only — no token is ever stored.
 * Parses `gh auth status`, which writes to stderr and includes a line like
 * "✓ Logged in to github.com account <user> (...)". Returns { loggedIn } and,
 * when available, the detected account handle.
 */
export function getGitHubAuthStatus(): { loggedIn: boolean; account?: string } {
  // runGh returns null when gh exits non-zero — not logged in, OR stored credentials
  // that are invalid/expired. Either way the login is unusable, so report disconnected
  // even if an account handle still appears in the failing output.
  const output = runGh(['auth', 'status'])
  if (output === null) return { loggedIn: false }
  return { loggedIn: true, account: parseGhAccount(output) }
}

export function githubHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...extra }
  const token = getGitHubToken()
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

export interface ParsedPRUrl {
  owner: string
  repo: string
  number: number
}

/** Parses a GitHub PR URL. Returns null if the URL is not a valid PR URL. */
export function parsePRUrl(url: string): ParsedPRUrl | null {
  const match = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)\/?(?:[?#].*)?$/)
  if (!match) return null
  const [, owner, repo, numberStr] = match
  const number = parseInt(numberStr, 10)
  if (number <= 0) return null
  return { owner, repo, number }
}

/**
 * REST-shaped review. The GraphQL layer normalises its own payload into this
 * (GraphQL says `author.login`, REST says `user.login`) rather than duplicating
 * the aggregation rules below.
 */
export interface GitHubReview {
  user?: { login?: string } | null
  state?: string
  submitted_at?: string
}

export interface GitHubReviewComment {
  user?: { login?: string } | null
}

interface GitHubPullRequest {
  state?: string
  merged?: boolean
  head?: { sha?: string }
  updated_at?: string
}

/** Reviews that say nothing about the PR's health and must never become its status. */
const IGNORED_REVIEW_STATES = new Set(['DISMISSED', 'PENDING'])

/**
 * The latest MEANINGFUL review of each reviewer, the author excluded, in the order
 * each reviewer first appears.
 *
 * Shared by the PR-wide verdict below and by the per-reviewer list the card draws
 * (`reviewerList` in the GraphQL mapping), so "what does this reviewer currently
 * say" has one answer: the same DISMISSED / PENDING / self-review rules apply to
 * both, and a reviewer can never read `approved` on their avatar while the PR-wide
 * verdict ignores that very review.
 */
export function latestReviewByReviewer(
  reviews: GitHubReview[],
  authorLogin?: string,
): Map<string, GitHubReview> {
  const latestByReviewer = new Map<string, GitHubReview>()
  for (const review of reviews) {
    const login = review.user?.login
    if (!login) continue
    if (authorLogin && login === authorLogin) continue
    if (IGNORED_REVIEW_STATES.has((review.state || '').toUpperCase())) continue
    // reviews come chronological; overwriting preserves the last one
    latestByReviewer.set(login, review)
  }
  return latestByReviewer
}

/**
 * Reduces a PR + its reviews + review comments into a single status snapshot.
 * Rule: keep the latest MEANINGFUL review per reviewer; changes_requested > approved
 * > commented > pending.
 *
 * DISMISSED and PENDING reviews are skipped outright rather than kept as "the latest":
 * a dismissed review matches neither CHANGES_REQUESTED nor APPROVED, so letting it win
 * dropped an approved PR back to `commented`/`pending`, and a PENDING one is a draft
 * nobody has submitted. Reviews written by `authorLogin` are skipped too — self-reviews
 * (and the "approved my own PR" case) are not feedback.
 *
 * `authorLogin` is optional so the three-argument callers keep working.
 */
export function aggregatePRStatus(
  pr: GitHubPullRequest,
  reviews: GitHubReview[],
  comments: GitHubReviewComment[],
  authorLogin?: string,
): AggregatedPRStatus {
  const latestByReviewer = latestReviewByReviewer(reviews, authorLogin)

  const latestStates = Array.from(latestByReviewer.values()).map(r => (r.state || '').toUpperCase())

  let status: AggregatedReviewStatus
  if (latestStates.includes('CHANGES_REQUESTED')) {
    status = 'changes-requested'
  } else if (latestStates.includes('APPROVED')) {
    status = 'approved'
  } else if (latestStates.includes('COMMENTED') || comments.length > 0) {
    status = 'commented'
  } else {
    status = 'pending'
  }

  const reviewers = Array.from(latestByReviewer.keys())

  const updatedAtMs = pr.updated_at ? new Date(pr.updated_at).getTime() : 0

  return {
    status,
    commentCount: comments.length,
    reviewers,
    merged: pr.merged === true,
    closed: pr.state === 'closed',
    updatedAt: Number.isFinite(updatedAtMs) ? updatedAtMs : 0,
  }
}

/**
 * Reads everything the watcher needs about a PR in ONE GraphQL query.
 *
 * Returns null for a URL that is not a PR URL, a `PRStatusError` for a failure the
 * card must be able to name (see `isPRStatusError`), and a snapshot otherwise.
 *
 * Deliberately NOT cached here: change detection belongs to the watcher, which keys
 * it on a composite (updatedAt + head sha + rollup state + counts). A cache keyed on
 * `updated_at` alone — which is what used to live here — hid every check going from
 * running to green, since a check flipping does not move the PR's updatedAt.
 */
export async function fetchPRStatus(url: string): Promise<PRStatusSnapshot | PRStatusError | null> {
  const parsed = parsePRUrl(url)
  if (!parsed) return null
  return fetchPRStatusGraphQL(parsed.owner, parsed.repo, parsed.number)
}
