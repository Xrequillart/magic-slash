import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as fs from 'fs'
import * as path from 'path'

const { TMP_HOME } = vi.hoisted(() => ({
  TMP_HOME: `${process.env.TMPDIR ?? '/tmp'}/magic-slash-health-facts-test-${process.pid}`,
}))

vi.mock('os', async (importOriginal) => {
  const actual = await importOriginal<typeof import('os')>()
  return { ...actual, default: { ...actual, homedir: () => TMP_HOME }, homedir: () => TMP_HOME }
})

import type { RepositoryConfig } from '../../types'
import { SKILLS } from '../../workflow/skills'
import { readRepositoryFolders, readSkillFiles } from './health-facts'

beforeEach(() => {
  fs.rmSync(TMP_HOME, { recursive: true, force: true })
  fs.mkdirSync(TMP_HOME, { recursive: true })
})
afterAll(() => { fs.rmSync(TMP_HOME, { recursive: true, force: true }) })

describe('readSkillFiles', () => {
  it('answers for the skills we ship, and never looks at the others', () => {
    for (const name of ['magic-start', 'my-own-skill']) {
      fs.mkdirSync(path.join(TMP_HOME, '.claude', 'skills', name), { recursive: true })
      fs.writeFileSync(path.join(TMP_HOME, '.claude', 'skills', name, 'SKILL.md'), `# ${name}`)
    }
    // A folder without its SKILL.md is a half-written skill, not an installed one.
    fs.mkdirSync(path.join(TMP_HOME, '.claude', 'skills', 'magic-pr'))

    const files = readSkillFiles()
    expect(files.map((file) => file.name)).toEqual(SKILLS)
    expect(files.find((file) => file.name === 'magic-start')).toMatchObject({ installed: true, content: '# magic-start' })
    expect(files.find((file) => file.name === 'magic-pr')).toMatchObject({ installed: false, content: null })
  })

  it('does not call missing a skill it could not read', () => {
    // A folder where the file should be: reading it fails, and not because it is absent.
    fs.mkdirSync(path.join(TMP_HOME, '.claude', 'skills', 'magic-start', 'SKILL.md'), { recursive: true })
    expect(readSkillFiles().find((file) => file.name === 'magic-start')).toMatchObject({ installed: null })
  })
})

describe('readRepositoryFolders', () => {
  const repo = (over: Partial<RepositoryConfig>) => ({ path: '', keywords: [], ...over }) as RepositoryConfig

  it('tells a folder that is there, one that is gone and one nobody bound', () => {
    fs.mkdirSync(path.join(TMP_HOME, 'not-a-git-repo'))
    fs.writeFileSync(path.join(TMP_HOME, 'a-file'), '')
    expect(readRepositoryFolders({
      tilde: repo({ id: '1', path: '~/not-a-git-repo' }),
      gone: repo({ id: '2', path: path.join(TMP_HOME, 'gone') }),
      file: repo({ id: '3', path: path.join(TMP_HOME, 'a-file') }),
      unbound: repo({ id: '4' }),
      team: repo({ id: '5', path: '/somewhere', needsLocalPath: true }),
    })).toEqual([
      { id: '1', hasPath: true, folderExists: true },
      { id: '2', hasPath: true, folderExists: false },
      { id: '3', hasPath: true, folderExists: false },
      { id: '4', hasPath: false, folderExists: null },
      { id: '5', hasPath: false, folderExists: null },
    ])
  })

  it('answers nothing for a config with no repositories', () => {
    expect(readRepositoryFolders(undefined)).toEqual([])
  })
})
