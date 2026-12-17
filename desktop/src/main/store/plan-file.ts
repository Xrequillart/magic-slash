import * as fs from 'fs'
import * as path from 'path'
import type { AgentPlan, PlanStep, PlanStepStatus } from '../../types'

/**
 * The implementation plan /magic:start writes, then ticks step by step as the agent codes.
 *
 * The skill writes `<worktree>/.magic/plan.json` and pings `/metadata?planPath=`; the app
 * reads the file here, on every ping, and pushes the result to the renderer. Same
 * discipline as `to-verify-file.ts`: the ping arrives on a loopback server whose port sits
 * in a world-readable file, so what is read must be the file this app expects and nothing
 * a symlink points it at, it is size-capped before a byte is read, every entry is checked
 * and capped, and nothing here throws: a hook ping has nowhere to put an exception.
 */

/** Where the skill writes the plan, relative to a worktree. */
export const PLAN_FILE = path.join('.magic', 'plan.json')
/** A plan is a few dozen short lines; past this the file is not one. */
export const MAX_PLAN_BYTES = 256 * 1024
export const MAX_PLAN_STEPS = 20
export const MAX_PLAN_FILES_PER_STEP = 20
export const MAX_PLAN_NOTES = 10
export const MAX_PLAN_TITLE = 200
export const MAX_PLAN_FILE_PATH = 300
export const MAX_PLAN_NOTE = 300
/** The plan's own text: a long plan is a few thousand characters. */
export const MAX_PLAN_MARKDOWN = 32 * 1024
/** The longest step id kept: the skill numbers them (`1`, `2`…), this is only a bound. */
export const MAX_PLAN_STEP_ID = 40

const STEP_STATUSES: readonly PlanStepStatus[] = ['pending', 'running', 'done']

/**
 * Whether a path is *shaped* like a plan this app expects: absolute, named `plan.json`,
 * directly inside a `.magic` directory. Lexical, no I/O. NOT sufficient on its own: the
 * server also binds it to one of the agent's repositories, and `readPlanFile` re-checks
 * the real path before reading a byte.
 */
export function isPlanPath(planPath: string): boolean {
  if (!path.isAbsolute(planPath)) return false
  const normalized = path.normalize(planPath)
  return path.basename(normalized) === 'plan.json' && path.basename(path.dirname(normalized)) === '.magic'
}

/** A trimmed, non-empty string cut to `max`, or null. */
function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : null
}

/** The non-empty strings of `value` (an array), each cut to `max`, at most `count` of them. */
function texts(value: unknown, max: number, count: number): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const raw of value) {
    const kept = text(raw, max)
    if (kept) out.push(kept)
    if (out.length >= count) break
  }
  return out
}

/**
 * One step, or null when it has no usable title. An id that is neither a string nor a
 * number falls back to the step's position (1-based), and an unknown status to `pending`.
 */
function readStep(raw: unknown, position: number): PlanStep | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const { id, title, files, status } = raw as { id?: unknown; title?: unknown; files?: unknown; status?: unknown }
  const keptTitle = text(title, MAX_PLAN_TITLE)
  if (!keptTitle) return null
  const keptId = typeof id === 'number' && Number.isFinite(id) ? String(id) : text(id, MAX_PLAN_STEP_ID)
  return {
    id: keptId ?? String(position),
    title: keptTitle,
    files: texts(files, MAX_PLAN_FILE_PATH, MAX_PLAN_FILES_PER_STEP),
    status: STEP_STATUSES.includes(status as PlanStepStatus) ? (status as PlanStepStatus) : 'pending',
  }
}

/**
 * The plan's text, ready to draw, or null. The rulers the chat frames it with (a line of
 * `━` above and below the title) are dropped: in a column a third of the chat's width they
 * wrap into two lines of noise. Everything else is kept as written.
 */
function planMarkdown(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const kept = value
    .slice(0, MAX_PLAN_MARKDOWN)
    .split('\n')
    .filter((line) => !/^\s*[━─═]{3,}\s*$/.test(line))
    .join('\n')
    .trim()
  return kept || null
}

/**
 * The plan at `planPath`, or null when there is no usable plan there: missing, unreadable,
 * oversize, not JSON, not an object with a `steps` array, or a path that resolves anywhere
 * but `<repoRoot>/.magic/plan.json` (a symlinked `.magic` or file pointing elsewhere is
 * refused, and so is a `planPath` naming another directory than `repoRoot`).
 *
 * A step without a non-empty `title` is dropped; strings are trimmed and truncated, lists
 * capped (`MAX_PLAN_*`). An unknown `strategy` reads as `solo`, an `agents` that is not a
 * positive integer is left out. Never throws.
 */
export function readPlanFile(planPath: string, repoRoot: string): AgentPlan | null {
  try {
    if (!isPlanPath(planPath)) return null
    const realRepo = fs.realpathSync(repoRoot)
    const real = fs.realpathSync(planPath)
    // Every link resolved, the file must still be THIS repository's plan.
    if (real !== path.join(realRepo, PLAN_FILE)) return null
    const stat = fs.statSync(real)
    if (!stat.isFile() || stat.size > MAX_PLAN_BYTES) return null
    const parsed: unknown = JSON.parse(fs.readFileSync(real, 'utf-8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const { strategy, agents, reviewNotes, markdown, steps } = parsed as {
      strategy?: unknown
      agents?: unknown
      reviewNotes?: unknown
      markdown?: unknown
      steps?: unknown
    }
    if (!Array.isArray(steps)) return null
    const kept: PlanStep[] = []
    for (const raw of steps) {
      const step = readStep(raw, kept.length + 1)
      if (step) kept.push(step)
      if (kept.length >= MAX_PLAN_STEPS) break
    }
    const plan: AgentPlan = {
      strategy: strategy === 'multi' ? 'multi' : 'solo',
      reviewNotes: texts(reviewNotes, MAX_PLAN_NOTE, MAX_PLAN_NOTES),
      steps: kept,
    }
    if (typeof agents === 'number' && Number.isInteger(agents) && agents > 0) plan.agents = agents
    const text = planMarkdown(markdown)
    if (text) plan.markdown = text
    return plan
  } catch {
    return null
  }
}

/**
 * The repository whose plan `planPath` is, or null. Exact, not a prefix: the path must be
 * `<repository>/.magic/plan.json` itself, so `<repository>/sub/.magic/plan.json` belongs to
 * none. One plan per agent, in its main worktree. `repositories` are expected expanded (no
 * `~`); anything but a non-empty string among them is skipped. Lexical, no I/O.
 */
export function planRepository(planPath: string, repositories: readonly unknown[] | undefined): string | null {
  if (!isPlanPath(planPath)) return null
  const normalized = path.normalize(planPath)
  const repo = (repositories ?? []).find(
    (r): r is string => typeof r === 'string' && r !== '' && path.join(path.normalize(r), PLAN_FILE) === normalized,
  )
  return repo ?? null
}

/**
 * The plan an agent announced, read from the repository `planPath` belongs to, or null
 * when it belongs to none of `repositories` or the file is unusable. Never throws.
 */
export function readAgentPlan(planPath: string | undefined, repositories: readonly unknown[] | undefined): AgentPlan | null {
  if (!planPath) return null
  const repo = planRepository(planPath, repositories)
  return repo ? readPlanFile(planPath, repo) : null
}
