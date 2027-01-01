import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as fs from 'fs'
import * as path from 'path'

// updateSkills writes under the home folder and deletes what is not upstream: a suite that
// touched the developer's own ~/.claude/skills would be a very unpleasant surprise.
const { TMP_HOME } = vi.hoisted(() => ({
  TMP_HOME: `${process.env.TMPDIR ?? '/tmp'}/magic-slash-skills-updater-test-${process.pid}`,
}))

vi.mock('os', async (importOriginal) => {
  const actual = await importOriginal<typeof import('os')>()
  return { ...actual, default: { ...actual, homedir: () => TMP_HOME }, homedir: () => TMP_HOME }
})
vi.mock('./github', () => ({ githubHeaders: (headers: Record<string, string>) => headers }))

import { lastSkillsUpdate, updateErrorCode, updateSkills } from './skills-updater'
import { SKILLS } from '../workflow/skills'

const SKILLS_DIR = path.join(TMP_HOME, '.claude', 'skills')
const TREE = { tree: SKILLS.map((skill) => ({ path: `skills/${skill}/SKILL.md`, type: 'blob', sha: 'x' })) }

/** What `fetch` throws when there is no network: a TypeError whose cause holds the reason. */
const offline = () => new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND api.github.com') })

/** GitHub, answering the tree and then `file` for each skill. */
function github(file: (skill: string) => Response) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/git/trees/')) return new Response(JSON.stringify(TREE))
    return file(SKILLS.find((skill) => url.includes(`/${skill}/`))!)
  }))
}

beforeEach(() => {
  fs.rmSync(TMP_HOME, { recursive: true, force: true })
  fs.mkdirSync(TMP_HOME, { recursive: true })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterAll(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fs.rmSync(TMP_HOME, { recursive: true, force: true })
})

describe('lastSkillsUpdate', () => {
  // First, and on its own: the state is module-level, so this only holds before any run.
  it('is null until a run has finished, not while one is going', async () => {
    expect(lastSkillsUpdate()).toBeNull()
    github(() => new Response('# skill'))
    const run = updateSkills()
    expect(lastSkillsUpdate()).toBeNull()
    await run
    expect(lastSkillsUpdate()).toEqual({ treeError: null, skillErrors: {} })
  })

  it('tells an unreachable GitHub from one that refuses, and keeps the returned error as it was', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw offline() }))
    expect(await updateSkills()).toEqual({ updated: [], errors: ['tree: fetch failed'] })
    expect(lastSkillsUpdate()).toEqual({ treeError: 'network', skillErrors: {} })

    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })))
    expect(await updateSkills()).toEqual({ updated: [], errors: ['tree: GitHub Trees API returned 403'] })
    expect(lastSkillsUpdate()).toEqual({ treeError: 'http', skillErrors: {} })
  })

  it('remembers a file GitHub refused, which the returned value still leaves out', async () => {
    github((skill) => (skill === 'magic-pr' ? new Response('', { status: 404 }) : new Response('# skill')))
    const result = await updateSkills()
    expect(result.errors).toEqual([])
    expect(lastSkillsUpdate()).toEqual({ treeError: null, skillErrors: { 'magic-pr': 'http' } })
  })

  it('reports a file that could not be written as a disk error, without its path', async () => {
    // A FILE where the skill's folder should be: mkdir fails with an error that names it.
    fs.mkdirSync(SKILLS_DIR, { recursive: true })
    fs.writeFileSync(path.join(SKILLS_DIR, 'magic-start'), 'in the way')
    github(() => new Response('# skill'))
    const result = await updateSkills()
    expect(result.errors).toHaveLength(1)
    expect(lastSkillsUpdate()).toEqual({ treeError: null, skillErrors: { 'magic-start': 'disk' } })
    expect(JSON.stringify(lastSkillsUpdate())).not.toContain(TMP_HOME)
  })

  it('forgets the errors of the run before', async () => {
    github(() => new Response('# skill'))
    await updateSkills()
    expect(lastSkillsUpdate()).toEqual({ treeError: null, skillErrors: {} })
  })
})

describe('updateErrorCode', () => {
  it('reads an aborted request as a network error', () => {
    expect(updateErrorCode(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe('network')
  })

  it('does not take a bug of ours for a network error', () => {
    // `data.tree is not iterable` is a TypeError too, with no cause.
    expect(updateErrorCode(new TypeError('data.tree is not iterable'))).toBe('unknown')
    expect(updateErrorCode('boom')).toBe('unknown')
  })
})
