import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { AGENT_PHASES } from '../types'

// The skills announce where a coder agent is under `in progress` with `/metadata?phase=…`, and the
// server refuses any value outside AGENT_PHASES. A refusal is silent by design (the skills never
// block on the app), so a phase misspelt in a SKILL.md, or one renamed in types.ts alone, would
// leave the column stuck on the previous step with nothing failing anywhere. This test reads the
// shipped skills and holds them to the list.

const SKILLS_DIR = join(__dirname, '..', '..', '..', 'skills')

/** SKILL.md and every references/*.md of each shipped skill. */
function skillFiles(): string[] {
  return readdirSync(SKILLS_DIR)
    .filter((entry) => entry.startsWith('magic-'))
    .flatMap((entry) => {
      const files = [join(SKILLS_DIR, entry, 'SKILL.md')]
      const refs = join(SKILLS_DIR, entry, 'references')
      if (existsSync(refs)) {
        files.push(...readdirSync(refs).filter((f) => f.endsWith('.md')).map((f) => join(refs, f)))
      }
      return files.filter((file) => existsSync(file))
    })
}

/** Every `phase=` value the skills write, in a curl or in prose. */
function phasesInSkills(): { file: string; phase: string }[] {
  return skillFiles().flatMap((file) => {
    const body = readFileSync(file, 'utf-8')
    // Stops at what ends a query-string value or a prose mention. A placeholder such as
    // `phase={PHASE}` is caught as a value outside the list, which is the point: the server
    // refuses it.
    return [...body.matchAll(/\bphase=([^"'&\s`)|,;]*)/g)].map((m) => ({
      file: file.slice(SKILLS_DIR.length + 1),
      phase: decodeURIComponent(m[1]).replace(/\.$/, ''),
    }))
  })
}

describe('the phase contract with the skills', () => {
  it('finds the phases the skills send, so an empty scan cannot pass silently', () => {
    expect(phasesInSkills().length).toBeGreaterThan(4)
  })

  it('sends only phases the server accepts', () => {
    const known: readonly string[] = AGENT_PHASES
    const unknown = phasesInSkills().filter(({ phase }) => !known.includes(phase))
    expect(unknown).toEqual([])
  })

  it('sends every phase somewhere, so none of the column steps is unreachable', () => {
    const sent = new Set(phasesInSkills().map(({ phase }) => phase))
    expect([...AGENT_PHASES].filter((phase) => !sent.has(phase))).toEqual([])
  })
})

describe('the API reference shared by /magic:start and /magic:continue', () => {
  it('keeps the two copies byte-identical', () => {
    // Copied rather than shared: the skills updater installs `skills/<skill>/**` only.
    const start = readFileSync(join(SKILLS_DIR, 'magic-start', 'references', 'api.md'))
    const resume = readFileSync(join(SKILLS_DIR, 'magic-continue', 'references', 'api.md'))
    expect(start.equals(resume)).toBe(true)
  })
})
