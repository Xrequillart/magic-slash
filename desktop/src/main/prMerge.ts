import * as os from 'os'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { parsePRUrl } from './github'
import { getCommonPaths } from './utils/paths'
import type { RepoGitRunResult } from '../types'

const execFileAsync = promisify(execFile)

/**
 * MERGE A REVIEWED PULL REQUEST AND DELETE ITS REMOTE BRANCH, the last button of a review
 * session (#review-steps): the reviewer approved, the app merges.
 *
 * THE REPOSITORY'S OWN METHOD. `gh pr merge` will not pick one on its own outside a terminal,
 * so the method is read from what the repository allows, in GitHub's own order of preference
 * (the merge button's default): a merge commit, else a squash, else a rebase.
 *
 * RUN FROM THE TEMPORARY FOLDER, with `-R`: inside a checkout, `--delete-branch` would also
 * delete the LOCAL branch and switch the checkout. Out of one, it only deletes the remote
 * branch, which is all the button says.
 */

export type MergeMethod = 'merge' | 'squash' | 'rebase'

/** GitHub's default order: a merge commit first. Undefined when the repository allows none. */
export function pickMergeMethod(allowed: { merge?: boolean; squash?: boolean; rebase?: boolean }): MergeMethod | undefined {
  if (allowed.merge) return 'merge'
  if (allowed.squash) return 'squash'
  if (allowed.rebase) return 'rebase'
  return undefined
}

async function gh(args: string[], timeout = 30000): Promise<string> {
  const { stdout } = await execFileAsync('gh', args, {
    cwd: os.tmpdir(),
    encoding: 'utf8',
    timeout,
    env: { ...process.env, PATH: [...getCommonPaths(), process.env.PATH || ''].join(':'), GH_PROMPT_DISABLED: '1' },
  })
  return String(stdout)
}

function reasonOf(error: unknown): string {
  const stderr = (error as { stderr?: unknown })?.stderr
  const text = typeof stderr === 'string' && stderr.trim() ? stderr : error instanceof Error ? error.message : String(error)
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  return (lines[lines.length - 1] ?? '').slice(0, 300)
}

export async function mergePullRequest(prUrl: string): Promise<RepoGitRunResult> {
  const pr = parsePRUrl(prUrl)
  if (!pr) return { ok: false, error: 'not a pull request URL' }
  const slug = `${pr.owner}/${pr.repo}`
  try {
    const allowed = JSON.parse(
      await gh(['api', `repos/${slug}`, '--jq', '{merge: .allow_merge_commit, squash: .allow_squash_merge, rebase: .allow_rebase_merge}']),
    ) as { merge?: boolean; squash?: boolean; rebase?: boolean }
    const method = pickMergeMethod(allowed)
    if (!method) return { ok: false, error: 'the repository allows no merge method' }
    await gh(['pr', 'merge', String(pr.number), '-R', slug, `--${method}`, '--delete-branch'], 60000)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: reasonOf(error) }
  }
}
