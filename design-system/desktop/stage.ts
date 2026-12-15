/**
 * The eight steps a coder session walks through, and the arithmetic of the bar that shows
 * where it is.
 *
 * A MODULE THAT IMPORTS NOTHING, for `checkDuration.ts`'s reason: the root Vitest suite runs
 * on the root `node_modules`, where React does not exist, so the part worth asserting lives
 * where a test can reach it. `StageStepper` and `CurrentStepCard` draw what this computes.
 *
 * THE STEPS ARE A DESIGN FACT, NOT A WORKFLOW ONE. The app's twelve statuses map onto them
 * (that mapping is the renderer's, `stageModel.ts`), but the column only ever shows these
 * eight, in this order: a reader learns one bar and keeps it.
 */

/** The eight steps, in the order the bar draws them. */
export type StageId = 'prep' | 'plan' | 'code' | 'commit' | 'pr' | 'review' | 'merged' | 'done'

export const STAGE_IDS: readonly StageId[] = ['prep', 'plan', 'code', 'commit', 'pr', 'review', 'merged', 'done']

/** How many segments the bar has. A constant, so "Step 3 of 8" never disagrees with the bar. */
export const STAGE_TOTAL = STAGE_IDS.length

/**
 * The colour of the CURRENT step — its badge, its segment and the next-action panel under
 * it all wear it together, which is how the three read as one thing.
 *
 * SIX AND NOT THREE, because the boards use six and they are the spec: blue while the agent
 * works or the next step is routine, yellow when the agent waits for the reader's go (a plan
 * to approve), orange when a review asks for changes, red when something failed (CI), purple
 * once the pull request is merged (GitHub's own merged colour), green when everything is done.
 *
 * NAMED FOR WHAT THEY MEAN rather than for their hue, so a caller picks "the reader must act"
 * and the theme decides what that looks like.
 */
export type StageTone = 'accent' | 'success' | 'danger' | 'warning' | 'review' | 'merged'

export const STAGE_TONES: readonly StageTone[] = ['accent', 'success', 'danger', 'warning', 'review', 'merged']

/**
 * What one segment of the bar shows: a step already behind (`done`), the current one (in its
 * tone), or one still ahead (`future`).
 */
export type StageSegment = { kind: 'done' } | { kind: 'current'; tone: StageTone } | { kind: 'future' }

/** The 1-based position of a step on the bar: `prep` is 1, `done` is 8. */
export function stageIndex(stage: StageId): number {
  return STAGE_IDS.indexOf(stage) + 1
}

/**
 * The bar, segment by segment.
 *
 * `index` is the 1-based CURRENT step. Every segment before it is `done`, the one AT it is
 * `current` in `tone`, every one after it is `future`. With no `index` the session is
 * finished: every segment is `done`, which is the Done board's eight green segments.
 *
 * An index out of range is clamped rather than trusted: past the end reads as finished, below
 * 1 reads as the first step — a bar that drew nothing would be a bar that lied.
 */
export function stageSegments({
  total = STAGE_TOTAL,
  index,
  tone = 'accent',
}: {
  total?: number
  index?: number
  tone?: StageTone
}): StageSegment[] {
  const count = Math.max(0, Math.floor(total))
  if (index === undefined || index > count) return Array.from({ length: count }, () => ({ kind: 'done' }) as const)
  const current = Math.max(1, Math.floor(index))
  return Array.from({ length: count }, (_, i): StageSegment => {
    const position = i + 1
    if (position < current) return { kind: 'done' }
    if (position === current) return { kind: 'current', tone }
    return { kind: 'future' }
  })
}

/**
 * The step after the current one, or nothing when the current one is the last.
 *
 * The "Next" chip names it; there is nothing to announce on the last step.
 */
export function nextStageIndex(index: number, total: number = STAGE_TOTAL): number | undefined {
  return index < total ? index + 1 : undefined
}

/**
 * The "+K" beside the "Next" chip: how many steps remain AFTER the one it names.
 *
 * `total - index - 1`, floored at zero. On step 3 of 8 the chip names step 4 and four more
 * follow it (5, 6, 7, 8), so +4. On step 7 the chip names step 8 and nothing follows: 0, which
 * the stepper does not print.
 */
export function remainingAfterNext(index: number, total: number = STAGE_TOTAL): number {
  return Math.max(0, total - index - 1)
}
