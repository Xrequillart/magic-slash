import * as fs from 'fs'
import * as path from 'path'
import type { PlanLocalSpec } from '../../types'
import { readAgents } from '../config/agents'
import { readConfig } from '../config/config'
import { expandPath } from '../config/validation'
import { loadSession } from '../cloud/session-store'
import { readPlanSession } from '../cloud/plans'
import { specKeyFor } from './plan-sync'
import { isSpecPath } from './spec-file'

/**
 * The spec file on THIS machine that a session was uploaded from, if any.
 *
 * Found through the agents rather than kept anywhere: `spec_key` is a one-way hash of the
 * path (the row is org-readable and the path carries a home directory), so the only way
 * back to a path is to hash the ones this machine knows and compare. An archived agent, a
 * plan made on another laptop, a worktree since cleaned: no match.
 */
function localSpecPathFor(specKey: string): string | undefined {
  for (const agent of readAgents()) {
    const specPath = agent.metadata?.specPath
    if (specPath && specKeyFor(specPath) === specKey) return specPath
  }
  return undefined
}

/**
 * The spec file behind a plan, on this machine, for launching `/magic:plan-change` on it.
 *
 * TWO QUESTIONS, asked off the row and never off the renderer: whose plan it is, and which file its key hashes back to. The renderer sends an
 * id; the path it gets back is one this side found on disk.
 *
 * TWO PLACES TO LOOK, in order. The agents first: the path the planner reported is the exact string the key was hashed from. Then, because
 * a planner is archived as soon as its plan is filed and its metadata goes with it, the
 * path `/magic:plan` would have written in the plan's own repository — its configured
 * folder, `.magic/spec-<slug>.md`. That second path is a GUESS until it hashes to the
 * row's key, which is what makes it the same file rather than a namesake: a key match is
 * the only proof the cloud holds, since it never stores the path itself.
 *
 * `repoPath` IS THE CONFIGURED ROOT, the folder the new agent opens in: the skill checks
 * the spec lives under one of the app's repositories, and the agent's own repositories are
 * derived from where it opens. A spec whose folder is no longer a configured repository has
 * nowhere to be reworked from, and reads as `no_file`.
 */
export async function resolveLocalSpecPath(id: string): Promise<PlanLocalSpec> {
  const read = await readPlanSession(id)
  if (read.failed) return { ok: false, reason: 'failed' }
  // Not visible any more: nothing on this machine can be proven to be its file.
  if (!read.session) return { ok: false, reason: 'no_file' }
  const session = read.session
  if (session.ownerId !== loadSession()?.user?.id) return { ok: false, reason: 'not_owner' }

  const roots = Object.values(readConfig().repositories ?? {})
    .filter((repo) => !repo.needsLocalPath && !!repo.path)
    .map((repo) => ({ id: repo.id, root: path.resolve(expandPath(repo.path)) }))
  const planRoot = roots.find((repo) => repo.id && repo.id === session.repoId)?.root

  // The agent's path already hashes to the key, but its repository is only known from where
  // it sits; the guessed path is the other way round.
  const candidates: { path: string; repoPath: string }[] = []
  const agentPath = localSpecPathFor(session.specKey)
  if (agentPath && isSpecPath(agentPath)) {
    const repoPath = path.dirname(path.dirname(path.resolve(agentPath)))
    if (roots.some((repo) => repo.root === repoPath)) candidates.push({ path: agentPath, repoPath })
  }
  if (planRoot) candidates.push({ path: path.join(planRoot, '.magic', `spec-${session.slug}.md`), repoPath: planRoot })

  const found = candidates.find((c) => specKeyFor(c.path) === session.specKey && fs.existsSync(c.path))
  return found ? { ok: true, ...found } : { ok: false, reason: 'no_file' }
}
