import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { execFileSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { getRepoSync, pullRepo, pushRepo } from './repoSync'

/** A bare remote and two clones of it, on the real git: the card reads what git says. */
let root: string
let remote: string
let mine: string
let theirs: string

const git = (cwd: string, ...args: string[]) =>
  execFileSync('/usr/bin/git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } })
const commit = (cwd: string, file: string, message: string) => {
  fs.writeFileSync(path.join(cwd, file), message)
  git(cwd, 'add', file)
  git(cwd, 'commit', '-q', '-m', message)
}

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-sync-'))
  remote = path.join(root, 'remote.git')
  git(root, 'init', '-q', '--bare', '-b', 'main', remote)
  mine = path.join(root, 'mine')
  theirs = path.join(root, 'theirs')
  git(root, 'clone', '-q', remote, mine)
  git(mine, 'checkout', '-q', '-b', 'main')
  commit(mine, 'a.txt', 'first')
  git(mine, 'push', '-q', '-u', 'origin', 'main')
  git(root, 'clone', '-q', remote, theirs)
})

afterAll(() => fs.rmSync(root, { recursive: true, force: true }))

describe('repoSync', () => {
  it('reads nothing on a folder that is not a repository', async () => {
    expect(await getRepoSync(root)).toEqual({ upstream: null, ahead: 0, behind: 0, lastCommit: null, unpushed: [], lastPushed: null })
  })

  it('counts the commits a push would send, and reads the last one', async () => {
    commit(mine, 'b.txt', 'second')
    const sync = await getRepoSync(mine)
    expect(sync).toMatchObject({ upstream: 'origin/main', ahead: 1, behind: 0 })
    expect(sync.lastCommit?.subject).toBe('second')
    expect(sync.lastCommit?.at).toBeGreaterThan(0)
    expect(sync.unpushed.map((c) => c.subject)).toEqual(['second'])
    expect(sync.lastPushed?.subject).toBe('first')
  })

  it('pushes, and the count goes back to zero', async () => {
    expect(await pushRepo(mine)).toEqual({ ok: true })
    expect((await getRepoSync(mine)).ahead).toBe(0)
  })

  it('sees what the remote gained only after a fetch, then pulls it', async () => {
    git(theirs, 'pull', '-q', '--ff-only')
    commit(theirs, 'c.txt', 'from them')
    git(theirs, 'push', '-q')
    expect((await getRepoSync(mine)).behind).toBe(0)
    expect((await getRepoSync(mine, { fetch: true })).behind).toBe(1)
    expect(await pullRepo(mine)).toEqual({ ok: true })
    expect((await getRepoSync(mine)).behind).toBe(0)
  })

  it('refuses a pull that would need a merge, with git’s reason', async () => {
    commit(theirs, 'd.txt', 'them again')
    git(theirs, 'push', '-q')
    commit(mine, 'e.txt', 'me meanwhile')
    const result = await pullRepo(mine)
    expect(result.ok).toBe(false)
    expect(result.error).toBeTruthy()
  })

  it('publishes a branch that has no upstream', async () => {
    git(mine, 'checkout', '-q', '-b', 'feature/x')
    expect((await getRepoSync(mine)).upstream).toBeNull()
    expect(await pushRepo(mine)).toEqual({ ok: true })
    expect((await getRepoSync(mine)).upstream).toBe('origin/feature/x')
  })
})
