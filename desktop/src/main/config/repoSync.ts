import * as fs from 'fs'
import * as path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { expandPath, getExtendedPath } from './validation'
import type { RepoGitRunResult, RepoSync, RepoSyncCommit } from '../../types'

const execFileAsync = promisify(execFile)

/**
 * Where a repository stands against its remote, and the two git commands the right column
 * of a global session offers on it (Pull, Push).
 *
 * READ LOCALLY, NO FETCH: `getRepoSync` is polled with the rest of the column's git data
 * every few seconds, and a network round trip on that beat would be a fetch per repository
 * per tick. "Behind" therefore counts what the last fetch brought in: the card's refresh
 * button is the explicit fetch (`fetch: true`), and a pull fetches on its own.
 */

async function git(args: string[], cwd: string, timeout = 5000): Promise<string> {
  const { stdout } = await execFileAsync('/usr/bin/git', args, {
    cwd,
    encoding: 'utf8',
    timeout,
    env: { ...process.env, PATH: getExtendedPath(), GIT_TERMINAL_PROMPT: '0' },
  })
  return String(stdout)
}

/** git's own message for a failed command: its stderr, trimmed to its last meaningful line. */
function reasonOf(error: unknown): string {
  const stderr = (error as { stderr?: unknown })?.stderr
  const text = typeof stderr === 'string' && stderr.trim() ? stderr : error instanceof Error ? error.message : String(error)
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('hint:'))
  return (lines.find((line) => /^(error|fatal|!)/.test(line)) ?? lines[lines.length - 1] ?? '').slice(0, 300)
}

async function isRepo(dir: string): Promise<boolean> {
  try {
    // A worktree's `.git` is a file, hence access and not stat.
    await fs.promises.access(path.join(dir, '.git'))
    return true
  } catch {
    return false
  }
}

const NO_SYNC: RepoSync = { upstream: null, ahead: 0, behind: 0, lastCommit: null, unpushed: [], lastPushed: null }

/** How many commits not yet pushed the card lists; `ahead` still counts them all. */
export const UNPUSHED_SHOWN = 5

const COMMIT_FORMAT = '--format=%h%x1f%s%x1f%ct'

/** `git log` lines in COMMIT_FORMAT, one commit each. */
function commitsOf(out: string): RepoSyncCommit[] {
  return out.split('\n').filter(Boolean).map((line) => {
    const [shortHash, subject, seconds] = line.split('\x1f')
    return { shortHash, subject: subject ?? '', at: Number(seconds) * 1000 || 0 }
  }).filter((c) => c.shortHash)
}

export async function getRepoSync(repoPath: string, options: { fetch?: boolean } = {}): Promise<RepoSync> {
  const dir = expandPath(repoPath)
  if (!(await isRepo(dir))) return NO_SYNC

  if (options.fetch) {
    // Best effort: offline, the counts below are simply the last fetch's.
    await git(['fetch', '--quiet', '--prune'], dir, 20000).catch(() => undefined)
  }

  let lastCommit: RepoSync['lastCommit'] = null
  try {
    lastCommit = commitsOf(await git(['log', '-1', COMMIT_FORMAT], dir))[0] ?? null
  } catch {
    // No commit yet on a fresh repository.
  }

  let upstream: string | null = null
  try {
    upstream = (await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], dir)).trim() || null
  } catch {
    // No upstream: the branch was never pushed, or HEAD is detached.
  }
  if (!upstream) return { ...NO_SYNC, lastCommit }

  // Both best effort: a card short of a list still has its counts.
  const [unpushed, lastPushed] = await Promise.all([
    git(['log', `-${UNPUSHED_SHOWN}`, COMMIT_FORMAT, '@{u}..HEAD'], dir).then(commitsOf).catch(() => []),
    git(['log', '-1', COMMIT_FORMAT, '@{u}'], dir).then((out) => commitsOf(out)[0] ?? null).catch(() => null),
  ])
  try {
    const [behind, ahead] = (await git(['rev-list', '--left-right', '--count', '@{u}...HEAD'], dir)).trim().split(/\s+/).map(Number)
    return { upstream, ahead: ahead || 0, behind: behind || 0, lastCommit, unpushed, lastPushed }
  } catch {
    return { upstream, ahead: 0, behind: 0, lastCommit, unpushed, lastPushed }
  }
}

/** `git pull --ff-only`: never a merge commit or a rebase the reader did not ask for. */
export async function pullRepo(repoPath: string): Promise<RepoGitRunResult> {
  const dir = expandPath(repoPath)
  if (!(await isRepo(dir))) return { ok: false, error: 'not a git repository' }
  try {
    await git(['pull', '--ff-only'], dir, 60000)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: reasonOf(error) }
  }
}

/** `git push`, setting the upstream on a branch that has none. Never forced. */
export async function pushRepo(repoPath: string): Promise<RepoGitRunResult> {
  const dir = expandPath(repoPath)
  if (!(await isRepo(dir))) return { ok: false, error: 'not a git repository' }
  try {
    const hasUpstream = await git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], dir).then(() => true, () => false)
    if (hasUpstream) {
      await git(['push'], dir, 60000)
    } else {
      const branch = (await git(['branch', '--show-current'], dir)).trim()
      if (!branch) return { ok: false, error: 'detached HEAD' }
      await git(['push', '-u', 'origin', branch], dir, 60000)
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: reasonOf(error) }
  }
}
