import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { PrerequisiteStatus, SetupStatus } from '../../types'
import { readConfig } from '../config/config'
import { checkPrerequisites, claudeFallbackPaths, hasBlockingIssue, hasHomebrew } from './prerequisites'
import { allMcpServerStatuses } from './mcp'
import { claudeUpdateCommand, compareVersions, latestClaudeVersion } from './cli-latest'
import { which } from './shell-exec'

/**
 * Everything the old install script used to verify, answered in one call.
 *
 * Read by two surfaces with the same data: the first-run wizard (which shows it while
 * something is missing) and the settings panel (which shows it forever, so a setup
 * that rots six months later is diagnosable without reinstalling anything).
 */

const SKILLS = ['magic-plan', 'magic-plan-change', 'magic-start', 'magic-continue', 'magic-commit', 'magic-pr', 'magic-auto-review', 'magic-review', 'magic-resolve', 'magic-done', 'magic-action']

/**
 * Which skills are actually on disk.
 *
 * A folder alone is not enough — a half-written skill directory from an interrupted
 * update would count as installed and then fail when Claude Code tried to read it. The
 * SKILL.md is the file that makes a skill a skill.
 */
export function installedSkills(): string[] {
  const skillsDir = path.join(os.homedir(), '.claude', 'skills')
  return SKILLS.filter((skill) => fs.existsSync(path.join(skillsDir, skill, 'SKILL.md')))
}

/**
 * The release each installed skill was written for: the `vX.Y.Z` of its SKILL.md title
 * (`# magic-slash v0.130.0 - /start`), which every release bumps in all of them. Null for
 * a missing skill, and for one whose title carries no version (an older layout): unknown
 * is not behind. Read from the first lines only, where the title is.
 */
export function skillVersion(content: string): string | null {
  const match = content.slice(0, 4000).match(/^# magic-slash v(\d+\.\d+\.\d+)\b/m)
  return match ? match[1] : null
}

export function installedSkillVersions(skills: string[]): Record<string, string | null> {
  const skillsDir = path.join(os.homedir(), '.claude', 'skills')
  const versions: Record<string, string | null> = {}
  for (const skill of skills) {
    try {
      versions[skill] = skillVersion(fs.readFileSync(path.join(skillsDir, skill, 'SKILL.md'), 'utf8'))
    } catch {
      versions[skill] = null
    }
  }
  return versions
}

/**
 * THE CLAUDE CLI AGAINST NPM (#382). Added here, after the probes, and not in
 * `checkPrerequisites`: the wizard and `hasBlockingIssue` read the same list, and a CLI one
 * release behind is not a reason to block anything or to open a wizard. Only an installed,
 * current-enough `claude` gets it; a missing or too-old one is already red for its own
 * reason.
 *
 * `behind` only when installed < latest, strictly: the CLI updates itself and is often
 * AHEAD of npm's `latest` tag for a few hours. Unknown latest is never behind.
 */
export function withClaudeLatest(
  prerequisites: PrerequisiteStatus[],
  latest: string | null,
  updateCommand: string,
): PrerequisiteStatus[] {
  return prerequisites.map((p) => {
    // An installed version that could not be read compares to nothing: no `latest`, so
    // the row stays the plain "OK" rather than claiming "up to date" about "v?".
    if (p.id !== 'claude' || !p.installed || p.outdated || p.version === null) return p
    const behind = latest !== null && compareVersions(p.version, latest) < 0
    return { ...p, latest: { version: latest, behind, updateCommand } }
  })
}

/**
 * Where the `claude` binary really is, links followed: a Homebrew cask links it from
 * bin/ into its Caskroom, which is how `claudeUpdateCommand` tells. Null when it cannot
 * be found, which gives the default command.
 */
async function claudeRealPath(): Promise<string | null> {
  const candidates = [await which('claude'), ...claudeFallbackPaths()]
  for (const candidate of candidates) {
    if (!candidate) continue
    try {
      return fs.realpathSync(candidate)
    } catch {
      // Not there (or an alias `command -v` printed as text): try the next one.
    }
  }
  return null
}

/**
 * THE REGISTRY NEVER HOLDS THE SETUP UP. The launch check and the setup screens wait on
 * `getSetupStatus`, and a registry that hangs rather than fails would add its whole 5s
 * timeout to them. So the read waits a moment, enough for a cache hit, and answers
 * without the latest version past that: the row says "unknown" for now. When the late
 * answer lands, `onLate` runs once per request, and the caller has the setup read again,
 * which finds it in the cache.
 */
export const LATEST_WAIT_MS = 300

/** The requests a late notice is already attached to: concurrent reads share one. */
const hooked = new WeakSet<Promise<string | null>>()

export async function readLatestWithin(
  read: () => Promise<string | null>,
  waitMs: number,
  onLate: () => void,
): Promise<string | null> {
  const request = read()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), waitMs)
  })
  const first = await Promise.race([request, timedOut])
  if (first !== 'late') {
    clearTimeout(timer)
    return first
  }
  if (!hooked.has(request)) {
    hooked.add(request)
    void request.then(() => onLate(), () => onLate())
  }
  return null
}

/** Who to tell when a latest version arrives after the setup answered without it. */
let lateLatestListener: () => void = () => {}

export function onLateClaudeLatest(listener: () => void): void {
  lateLatestListener = listener
}

export async function getSetupStatus(): Promise<SetupStatus> {
  const [probed, homebrew, latest, claudePath] = await Promise.all([
    checkPrerequisites(),
    hasHomebrew(),
    readLatestWithin(latestClaudeVersion, LATEST_WAIT_MS, () => lateLatestListener()),
    claudeRealPath(),
  ])
  const prerequisites = withClaudeLatest(probed, latest, claudeUpdateCommand(claudePath))
  const config = readConfig()
  const skills = installedSkills()

  const status: Omit<SetupStatus, 'needsSetup'> = {
    prerequisites,
    homebrew,
    mcpServers: allMcpServerStatuses(),
    integrations: {
      // GitHub is not a toggle — every skill that opens a PR needs it, which is why
      // the config types it as the literal `true`. Reported anyway so the panel can
      // show it next to Atlassian rather than treating it as a special case.
      github: config.integrations?.github ?? true,
      atlassian: config.integrations?.atlassian !== false,
    },
    /** Whether the user has ever been asked; drives the first-run wizard. */
    integrationsChosen: config.integrations !== undefined,
    installedSkills: skills,
    skillVersions: installedSkillVersions(skills),
    missingSkills: SKILLS.filter((s) => !skills.includes(s)),
    blocked: hasBlockingIssue(prerequisites),
  }

  return { ...status, needsSetup: needsSetup(status) }
}

/**
 * Whether to open the first-run wizard.
 *
 * Deliberately narrow: it asks only when something is genuinely unusable or unasked.
 * A wizard that reappears because `gh` is missing — an optional tool with a documented
 * fallback — would be a nag, and people close nags without reading them, including the
 * one time it had something important to say.
 */
export function needsSetup(status: Omit<SetupStatus, 'needsSetup'>): boolean {
  if (status.blocked) return true
  if (!status.integrationsChosen) return true
  if (status.missingSkills.length > 0) return true
  // A required integration with no MCP server behind it: the skills would fail at
  // their first Jira or GitHub call.
  return status.mcpServers.some(
    (server) => server.state === 'missing' && (server.id === 'github' ? status.integrations.github : status.integrations.atlassian),
  )
}
