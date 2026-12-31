/**
 * The skills the desktop declares as the development cycle, in the order they run —
 * plan, rework the plan, start, pick back up, commit, ship, review, fix the review, close.
 *
 * A FIXED list, though the RPCs that count runs return every skill that has ever run:
 * the point is that the cycle has a known shape, so a hole in it ("plenty of commits,
 * no PRs") is visible as a shape rather than as a number to compare by hand.
 *
 * `skill` is what the PreToolUse hook logs; `label` is what a human calls it. Not
 * translated, and it must not be: these are command names the user types.
 *
 * Drawn by the back-office's organization page. One of the copies of the shipped skill list
 * that `main/skills-registry.test.ts` holds together: a new skill is a new line here.
 */
export const TRACKED_SKILLS: { skill: string; label: string }[] = [
  { skill: 'magic-plan', label: 'plan' },
  { skill: 'magic-plan-change', label: 'plan-change' },
  { skill: 'magic-start', label: 'start' },
  { skill: 'magic-continue', label: 'continue' },
  { skill: 'magic-commit', label: 'commit' },
  { skill: 'magic-pr', label: 'pr' },
  { skill: 'magic-auto-review', label: 'auto-review' },
  { skill: 'magic-review', label: 'review' },
  { skill: 'magic-resolve', label: 'resolve' },
  { skill: 'magic-done', label: 'done' },
]
