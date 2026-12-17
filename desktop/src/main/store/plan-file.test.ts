import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { MAX_PLAN_MARKDOWN,
  isPlanPath,
  MAX_PLAN_BYTES,
  MAX_PLAN_FILE_PATH,
  MAX_PLAN_FILES_PER_STEP,
  MAX_PLAN_NOTE,
  MAX_PLAN_NOTES,
  MAX_PLAN_STEPS,
  MAX_PLAN_TITLE,
  planRepository,
  readAgentPlan,
  readPlanFile,
} from './plan-file'

/**
 * The plan /magic:start leaves in `.magic/plan.json`. Real files in a temp directory,
 * because the rules are about the filesystem: a symlink, a size, bytes.
 */
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'magic-slash-plan-')))
const REPO = path.join(TMP, 'repo')
const OUTSIDE = path.join(TMP, 'outside')
const PLAN = path.join(REPO, '.magic', 'plan.json')

function writePlan(repo: string, content: unknown) {
  fs.mkdirSync(path.join(repo, '.magic'), { recursive: true })
  fs.writeFileSync(path.join(repo, '.magic', 'plan.json'), typeof content === 'string' ? content : JSON.stringify(content))
}

const VALID = {
  strategy: 'multi',
  agents: 2,
  reviewNotes: ['Keep the guard exact'],
  steps: [
    { id: '1', title: 'Types', files: ['desktop/src/types.ts'], status: 'done' },
    { id: '2', title: 'Reader', files: ['desktop/src/main/store/plan-file.ts'], status: 'running' },
    { id: '3', title: 'Wiring', files: [], status: 'pending' },
  ],
}

beforeEach(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
  fs.mkdirSync(REPO, { recursive: true })
  fs.mkdirSync(OUTSIDE, { recursive: true })
})

afterAll(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
})

describe('isPlanPath', () => {
  it('accepts an absolute .magic/plan.json', () => {
    expect(isPlanPath('/repo/.magic/plan.json')).toBe(true)
  })

  it('refuses anything else', () => {
    for (const p of ['.magic/plan.json', '/repo/plan.json', '/repo/.magic/plan.json.tmp', '/repo/.magic/spec-x.md', '/repo/.magic']) {
      expect(isPlanPath(p), p).toBe(false)
    }
  })
})

describe('planRepository', () => {
  it('names the repository whose plan it is, exactly', () => {
    expect(planRepository('/a/.magic/plan.json', ['/b', '/a/'])).toBe('/a/')
  })

  it('refuses a nested plan, a foreign one, and non-string repositories', () => {
    expect(planRepository('/a/sub/.magic/plan.json', ['/a'])).toBeNull()
    expect(planRepository('/c/.magic/plan.json', ['/a', '/b'])).toBeNull()
    expect(planRepository('/a/.magic/plan.json', [42, null, ''])).toBeNull()
    expect(planRepository('/a/.magic/plan.json', undefined)).toBeNull()
  })
})

describe('readPlanFile', () => {
  it('reads a valid plan', () => {
    writePlan(REPO, VALID)
    expect(readPlanFile(PLAN, REPO)).toEqual(VALID)
  })

  it('keeps the plan text, without the rulers that frame it in the chat', () => {
    const rule = '━'.repeat(54)
    writePlan(REPO, { ...VALID, markdown: `${rule}\n📋 PLAN - #12\n${rule}\n\n## Summary\nDo it.\n\n${rule}\n` })
    expect(readPlanFile(PLAN, REPO)?.markdown).toBe('📋 PLAN - #12\n\n## Summary\nDo it.')
  })

  it('leaves out a plan text that is not a string, or empty, and caps a long one', () => {
    writePlan(REPO, { ...VALID, markdown: 42 })
    expect(readPlanFile(PLAN, REPO)).not.toHaveProperty('markdown')
    writePlan(REPO, { ...VALID, markdown: '  \n━━━━\n ' })
    expect(readPlanFile(PLAN, REPO)).not.toHaveProperty('markdown')
    writePlan(REPO, { ...VALID, markdown: 'x'.repeat(MAX_PLAN_MARKDOWN + 50) })
    expect(readPlanFile(PLAN, REPO)?.markdown).toHaveLength(MAX_PLAN_MARKDOWN)
  })

  it('is null when the file is missing', () => {
    expect(readPlanFile(PLAN, REPO)).toBeNull()
  })

  it('is null on invalid JSON, a non-object, or no steps array', () => {
    for (const content of ['{"steps": [', '[]', '"plan"', JSON.stringify({ strategy: 'solo' }), JSON.stringify({ steps: {} })]) {
      writePlan(REPO, content)
      expect(readPlanFile(PLAN, REPO), content).toBeNull()
    }
  })

  it('is null past the size ceiling', () => {
    writePlan(REPO, `{"steps": [], "pad": "${'x'.repeat(MAX_PLAN_BYTES)}"}`)
    expect(readPlanFile(PLAN, REPO)).toBeNull()
  })

  it('is null when the path is not the plan of that repository', () => {
    writePlan(OUTSIDE, VALID)
    expect(readPlanFile(path.join(OUTSIDE, '.magic', 'plan.json'), REPO)).toBeNull()
  })

  it('refuses a symlinked plan file pointing elsewhere', () => {
    writePlan(OUTSIDE, VALID)
    fs.mkdirSync(path.join(REPO, '.magic'), { recursive: true })
    fs.symlinkSync(path.join(OUTSIDE, '.magic', 'plan.json'), PLAN)
    expect(readPlanFile(PLAN, REPO)).toBeNull()
  })

  it('refuses a symlinked .magic directory pointing elsewhere', () => {
    writePlan(OUTSIDE, VALID)
    fs.symlinkSync(path.join(OUTSIDE, '.magic'), path.join(REPO, '.magic'))
    expect(readPlanFile(PLAN, REPO)).toBeNull()
  })

  it('refuses a directory named plan.json', () => {
    fs.mkdirSync(PLAN, { recursive: true })
    expect(readPlanFile(PLAN, REPO)).toBeNull()
  })

  it('defaults an unknown status to pending and an unknown strategy to solo', () => {
    writePlan(REPO, { strategy: 'swarm', agents: -1, steps: [{ id: 1, title: 'One', status: 'blocked' }] })
    expect(readPlanFile(PLAN, REPO)).toEqual({
      strategy: 'solo',
      reviewNotes: [],
      steps: [{ id: '1', title: 'One', files: [], status: 'pending' }],
    })
  })

  it('drops steps without a title and falls back to the position for a missing id', () => {
    writePlan(REPO, {
      steps: [null, 'text', { title: '   ' }, { id: '1', files: ['a'] }, { title: 'Kept' }, { id: { x: 1 }, title: 'Also kept' }],
    })
    expect(readPlanFile(PLAN, REPO)?.steps).toEqual([
      { id: '1', title: 'Kept', files: [], status: 'pending' },
      { id: '2', title: 'Also kept', files: [], status: 'pending' },
    ])
  })

  it('caps steps, files and notes, and truncates strings', () => {
    writePlan(REPO, {
      reviewNotes: [...Array.from({ length: MAX_PLAN_NOTES + 5 }, () => 'n'.repeat(MAX_PLAN_NOTE + 50)), 42],
      steps: Array.from({ length: MAX_PLAN_STEPS + 5 }, (_, i) => ({
        id: String(i + 1),
        title: 't'.repeat(MAX_PLAN_TITLE + 50),
        files: [...Array.from({ length: MAX_PLAN_FILES_PER_STEP + 5 }, () => 'f'.repeat(MAX_PLAN_FILE_PATH + 50)), 7, ''],
        status: 'done',
      })),
    })
    const plan = readPlanFile(PLAN, REPO)
    expect(plan?.reviewNotes).toHaveLength(MAX_PLAN_NOTES)
    expect(plan?.reviewNotes[0]).toHaveLength(MAX_PLAN_NOTE)
    expect(plan?.steps).toHaveLength(MAX_PLAN_STEPS)
    expect(plan?.steps[0].title).toHaveLength(MAX_PLAN_TITLE)
    expect(plan?.steps[0].files).toHaveLength(MAX_PLAN_FILES_PER_STEP)
    expect(plan?.steps[0].files[0]).toHaveLength(MAX_PLAN_FILE_PATH)
  })
})

describe('readAgentPlan', () => {
  it('reads the plan from the repository it belongs to', () => {
    writePlan(REPO, VALID)
    expect(readAgentPlan(PLAN, [OUTSIDE, REPO])).toEqual(VALID)
  })

  it('is null without a path, or for a path in none of the repositories', () => {
    writePlan(REPO, VALID)
    expect(readAgentPlan(undefined, [REPO])).toBeNull()
    expect(readAgentPlan(PLAN, [OUTSIDE])).toBeNull()
  })
})
