import * as fs from 'fs'
import * as path from 'path'

/**
 * THE LATEST CLAUDE CODE ON NPM (#382) — what the status panel compares the installed
 * `claude` against, to say whether it is up to date.
 *
 * ── ONCE A DAY, AND ONLY ONCE ────────────────────────────────────────────────────
 *
 * The panel asks for the setup status every time it opens, and the registry has nothing
 * new to say more than a few times a week. So the answer is kept: in memory, and in a
 * small file under userData so a relaunch does not ask again. A version read is reused
 * for 24h without touching the network; concurrent callers share the one request.
 *
 * ── UNKNOWN IS NOT "UP TO DATE" ──────────────────────────────────────────────────
 *
 * Offline, a proxy that refuses, a registry that answers garbage, a 5s timeout: all of it
 * is `null`, which the panel says as "latest unknown", never as green. A failure is kept
 * too (an hour, not a day) so a machine without network does not retry on every open.
 * And a success older than a day whose refresh failed is NOT shown: an old "latest" would
 * read as current and could say "up to date" about a CLI that no longer is.
 *
 * ── TESTABLE WITHOUT ELECTRON ────────────────────────────────────────────────────
 *
 * The root suite runs in node, where `electron` does not resolve. The network, the clock
 * and the cache file are injected (`createLatestClaudeVersion`); only the default deps
 * reach for Electron (`net.fetch`, which honours the system proxy, and `userData`), and
 * lazily, so importing this file costs nothing.
 */

export const NPM_LATEST_URL = 'https://registry.npmjs.org/@anthropic-ai/claude-code/latest'

/** A version read from the registry is reused this long. */
export const LATEST_TTL_MS = 24 * 60 * 60 * 1000
/** A failed read is not retried sooner than this. */
export const FAILURE_RETRY_MS = 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 5_000

/** What the cache file holds: the last answer, and when it was asked. */
interface CacheEntry {
  version: string | null
  checkedAt: number
}

/** The part of a fetch Response this file reads. */
interface FetchResponse {
  ok: boolean
  json(): Promise<unknown>
}

export interface CliLatestDeps {
  fetch(url: string, init: { signal: AbortSignal }): Promise<FetchResponse>
  now(): number
  /** Where the cache lives. May throw: the cache is then skipped, not the check. */
  cacheFile(): Promise<string> | string
}

/** A release version, loosely: digits.digits.digits, a pre-release or build tail allowed. */
const VERSION_RE = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/

function isVersion(value: unknown): value is string {
  return typeof value === 'string' && VERSION_RE.test(value)
}

/**
 * Numeric comparison, segment by segment: -1, 0 or 1. `2.1.10` is above `2.1.9`, which a
 * string comparison gets wrong. A pre-release or build tail is ignored, and a missing
 * segment counts as 0.
 */
export function compareVersions(a: string, b: string): number {
  const segments = (v: string) => v.split(/[-+]/)[0].split('.').map((s) => parseInt(s, 10) || 0)
  const pa = segments(a)
  const pb = segments(b)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d < 0 ? -1 : 1
  }
  return 0
}

/**
 * The command that updates the CLI. `claude update` is the CLI's own updater, right for
 * the native installer and npm alike; a Homebrew cask is the one install it refuses, so
 * a binary that resolves into a Caskroom gets brew's command instead.
 */
export function claudeUpdateCommand(realBinaryPath: string | null): string {
  if (realBinaryPath && realBinaryPath.includes('/Caskroom/')) return 'brew upgrade --cask claude-code'
  return 'claude update'
}

function readCache(file: string): CacheEntry | null {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8'))
    if (typeof raw?.checkedAt !== 'number') return null
    if (raw.version !== null && !isVersion(raw.version)) return null
    return { version: raw.version, checkedAt: raw.checkedAt }
  } catch {
    return null
  }
}

function writeCache(file: string, entry: CacheEntry): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(entry), 'utf-8')
  } catch (err) {
    console.error('[Setup] Failed to cache the latest claude version:', err)
  }
}

/** Still good: a success for a day, a failure for an hour. A clock gone backwards is not. */
function isFresh(entry: CacheEntry | null, now: number): entry is CacheEntry {
  if (!entry) return false
  const age = now - entry.checkedAt
  return age >= 0 && age < (entry.version ? LATEST_TTL_MS : FAILURE_RETRY_MS)
}

async function fetchLatest(deps: CliLatestDeps): Promise<string | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await deps.fetch(NPM_LATEST_URL, { signal: controller.signal })
    if (!res.ok) return null
    const body = (await res.json()) as { version?: unknown } | null
    return isVersion(body?.version) ? body.version : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** A `latestClaudeVersion` over the given deps. Never rejects: anything wrong is `null`. */
export function createLatestClaudeVersion(deps: CliLatestDeps): () => Promise<string | null> {
  // undefined: the file has not been read yet. null: read, nothing usable in it.
  let memo: CacheEntry | null | undefined
  let file: string | null = null
  let inFlight: Promise<string | null> | null = null

  async function resolveLatest(): Promise<string | null> {
    if (memo === undefined) {
      try {
        file = await deps.cacheFile()
        memo = readCache(file)
      } catch {
        memo = null
      }
    }
    if (isFresh(memo, deps.now())) return memo.version
    const version = await fetchLatest(deps)
    memo = { version, checkedAt: deps.now() }
    if (file) writeCache(file, memo)
    return version
  }

  return function latestClaudeVersion() {
    if (!inFlight) {
      inFlight = resolveLatest()
        .catch(() => null)
        .finally(() => {
          inFlight = null
        })
    }
    return inFlight
  }
}

/**
 * Electron, loaded on first use. A plain `require` and not `import()`: the main bundle is
 * CJS with `electron` external, and rollup keeps a dynamic `import('electron')` as is, an
 * ESM resolution of a module only CJS `require` is sure to find. Never reached in tests,
 * which inject their own deps.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const electron = (): typeof import('electron') => require('electron')

/** Electron's: `net.fetch` for the system proxy, userData for the file. */
const electronDeps: CliLatestDeps = {
  fetch: (url, init) => electron().net.fetch(url, init),
  now: () => Date.now(),
  cacheFile: () => path.join(electron().app.getPath('userData'), 'claude-cli-latest.json'),
}

/** The latest `@anthropic-ai/claude-code` on npm, or null when it cannot be known. */
export const latestClaudeVersion = createLatestClaudeVersion(electronDeps)
