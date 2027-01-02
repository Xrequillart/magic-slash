import type { PrerequisiteId } from './types'

/**
 * Which command-line tools the skills cannot do without, and from which version on.
 *
 * Pure, and apart from `main/setup/prerequisites.ts` which probes for them: the back-office
 * reads the health report of a Mac that is not this one, and a report says what is there, not
 * what was needed.
 */
export const TOOL_NEEDS: Record<PrerequisiteId, { required: boolean; minMajor?: number }> = {
  claude: { required: true },
  // Claude Code's own minimum, and the version the skills are written against.
  node: { required: true, minMajor: 20 },
  git: { required: true },
  // Required, and the least obvious of the lot: the telemetry hooks parse Claude Code's
  // payload with jq and end in `|| true`, so without it they emit nothing and exit 0, a
  // completely silent failure (see main/usage/telemetry-health.ts).
  jq: { required: true },
  // Optional: /magic:resolve falls back to a non-threaded reply without it.
  gh: { required: false },
}
