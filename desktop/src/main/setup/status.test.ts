import { describe, it, expect, vi } from 'vitest'
import { needsSetup, readLatestWithin, skillVersion, withClaudeLatest } from './status'
import { hasBlockingIssue } from './prerequisites'
import type { SetupStatus, PrerequisiteStatus } from '../../types'

// Neither the npm registry nor Electron from here (#382): the real comparison is tested
// below through `withClaudeLatest`, the read itself in cli-latest.test.ts.
vi.mock('./cli-latest', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./cli-latest')>()),
  latestClaudeVersion: vi.fn(async () => null),
}))

/**
 * The rule that decides whether a modal interrupts someone's launch.
 *
 * Tested closely because both failure directions are bad in ways that are hard to
 * notice from the inside: too eager and the wizard becomes a nag people dismiss
 * reflexively, including the once it mattered; too shy and a machine that cannot run a
 * single skill says nothing about it.
 */

function prerequisite(overrides: Partial<PrerequisiteStatus> = {}): PrerequisiteStatus {
  return {
    id: 'jq',
    installed: true,
    outdated: false,
    version: '1.7.1',
    minVersion: null,
    required: true,
    installCommand: null,
    installable: false,
    docsUrl: null,
    ...overrides,
  }
}

/** A fully set-up machine: the baseline every case below deviates from by one thing. */
function healthy(overrides: Partial<Omit<SetupStatus, 'needsSetup'>> = {}): Omit<SetupStatus, 'needsSetup'> {
  return {
    prerequisites: [prerequisite()],
    homebrew: true,
    mcpServers: [
      { id: 'atlassian', state: 'configured', url: 'https://mcp.atlassian.com/v2/mcp' },
      { id: 'github', state: 'configured', url: 'https://api.githubcopilot.com/mcp/' },
    ],
    integrations: { github: true, atlassian: true },
    integrationsChosen: true,
    installedSkills: ['magic-start', 'magic-commit'],
    missingSkills: [],
    blocked: false,
    ...overrides,
  }
}

describe('needsSetup', () => {
  it('stays out of the way on a machine that is ready', () => {
    expect(needsSetup(healthy())).toBe(false)
  })

  it('asks when a required prerequisite is missing', () => {
    expect(needsSetup(healthy({ blocked: true }))).toBe(true)
  })

  it('asks when the integration choice has never been made', () => {
    expect(needsSetup(healthy({ integrationsChosen: false }))).toBe(true)
  })

  it('asks when a skill failed to install', () => {
    expect(needsSetup(healthy({ missingSkills: ['magic-pr'] }))).toBe(true)
  })

  it('asks when an MCP server for an ENABLED integration is missing', () => {
    expect(needsSetup(healthy({
      mcpServers: [{ id: 'github', state: 'missing', url: null }],
    }))).toBe(true)
  })

  it('ignores a missing MCP server for a DISABLED integration', () => {
    // A GitHub-only user has no Atlassian server on purpose. Prompting them about it
    // would be asking them to undo their own choice at every launch.
    expect(needsSetup(healthy({
      integrations: { github: true, atlassian: false },
      mcpServers: [
        { id: 'atlassian', state: 'missing', url: null },
        { id: 'github', state: 'configured', url: 'https://api.githubcopilot.com/mcp/' },
      ],
    }))).toBe(false)
  })

  it('does not ask about a legacy MCP server', () => {
    // A machine installed by the old script has a WORKING stdio GitHub server. The
    // migration is offered in Settings; it is not a reason to interrupt a launch.
    expect(needsSetup(healthy({
      mcpServers: [{ id: 'github', state: 'legacy', url: null, command: 'npx' }],
    }))).toBe(false)
  })

  it('does not ask about a missing optional tool', () => {
    // `gh` absent leaves /magic:resolve with a documented fallback and nothing else
    // broken. `blocked` already encodes the required/optional distinction.
    expect(needsSetup(healthy({
      prerequisites: [prerequisite({ id: 'gh', required: false, installed: false })],
      blocked: false,
    }))).toBe(false)
  })
})

describe('withClaudeLatest (#382)', () => {
  const claude = (overrides: Partial<PrerequisiteStatus> = {}) =>
    prerequisite({ id: 'claude', version: '2.1.345', ...overrides })

  it('is not behind when the installed CLI is ahead of npm, as it often is', () => {
    const [p] = withClaudeLatest([claude()], '2.1.341', 'claude update')
    expect(p.latest).toEqual({ version: '2.1.341', behind: false, updateCommand: 'claude update' })
  })

  it('is behind when the installed CLI is older, numerically', () => {
    const [p] = withClaudeLatest([claude({ version: '2.1.9' })], '2.1.10', 'brew upgrade --cask claude-code')
    expect(p.latest).toEqual({ version: '2.1.10', behind: true, updateCommand: 'brew upgrade --cask claude-code' })
  })

  it('says unknown, never behind, when the registry could not be read', () => {
    const [p] = withClaudeLatest([claude({ version: '2.0.14' })], null, 'claude update')
    expect(p.latest).toEqual({ version: null, behind: false, updateCommand: 'claude update' })
  })

  it('leaves a missing or too-old claude, and every other tool, alone', () => {
    const tools = [claude({ installed: false, version: null }), claude({ outdated: true }), prerequisite()]
    for (const p of withClaudeLatest(tools, '2.1.341', 'claude update')) expect(p.latest).toBeUndefined()
  })

  it('claims nothing about an installed claude whose version could not be read', () => {
    // A known latest next to "v?" must not read as "up to date".
    const [p] = withClaudeLatest([claude({ version: null })], '2.1.341', 'claude update')
    expect(p.latest).toBeUndefined()
  })

  it('does not block anything: a CLI behind npm is not a setup fault', () => {
    const prerequisites = withClaudeLatest([claude({ version: '2.0.14' })], '2.1.341', 'claude update')
    expect(prerequisites[0].latest?.behind).toBe(true)
    expect(hasBlockingIssue(prerequisites)).toBe(false)
  })
})

describe('readLatestWithin (#382)', () => {
  it('answers with the version when the read is quick (a cache hit)', async () => {
    const onLate = vi.fn()
    await expect(readLatestWithin(async () => '2.1.341', 300, onLate)).resolves.toBe('2.1.341')
    expect(onLate).not.toHaveBeenCalled()
  })

  it('answers unknown past the wait, then says so once the late answer lands', async () => {
    vi.useFakeTimers()
    try {
      let settle!: (v: string | null) => void
      const request = new Promise<string | null>((resolve) => { settle = resolve })
      const onLate = vi.fn()
      const answer = readLatestWithin(() => request, 300, onLate)
      await vi.advanceTimersByTimeAsync(300)
      await expect(answer).resolves.toBeNull()
      expect(onLate).not.toHaveBeenCalled()
      settle('2.1.341')
      await vi.advanceTimersByTimeAsync(0)
      expect(onLate).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('tells once for one request, however many reads waited on it', async () => {
    vi.useFakeTimers()
    try {
      let settle!: (v: string | null) => void
      const request = new Promise<string | null>((resolve) => { settle = resolve })
      const onLate = vi.fn()
      const reads = [readLatestWithin(() => request, 300, onLate), readLatestWithin(() => request, 300, onLate)]
      await vi.advanceTimersByTimeAsync(300)
      await Promise.all(reads)
      settle(null)
      await vi.advanceTimersByTimeAsync(0)
      expect(onLate).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('skillVersion', () => {
  it('reads the release from the SKILL.md title, after the frontmatter', () => {
    const content = '---\nname: magic-start\n---\n\n# magic-slash v0.130.0 - /start\n\nBody'
    expect(skillVersion(content)).toBe('0.130.0')
  })

  it('reads the hidden action skill, whose title has no slash', () => {
    expect(skillVersion('# magic-slash v0.129.0 - action\n')).toBe('0.129.0')
  })

  it('is null when the title carries no version', () => {
    expect(skillVersion('# Start\n\nmagic-slash v1.2.3 mentioned later')).toBeNull()
  })
})
