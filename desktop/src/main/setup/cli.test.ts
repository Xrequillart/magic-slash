import { describe, it, expect, beforeEach, vi } from 'vitest'

// No test here may shell out: the answers of `gh` are scripted.
vi.mock('./shell-exec', () => ({
  runInLoginShell: vi.fn(),
}))

import { checkGhCli } from './cli'
import { runInLoginShell } from './shell-exec'

const run = vi.mocked(runInLoginShell)

/** Script the shell: one answer per command, matched on its start. */
function answers(map: Record<string, { ok: boolean; stdout?: string; stderr?: string; timedOut?: boolean }>) {
  run.mockImplementation(async (command: string) => {
    const key = Object.keys(map).find((k) => command.startsWith(k))
    const a = key ? map[key] : { ok: false }
    return { ok: a.ok, stdout: a.stdout ?? '', stderr: a.stderr ?? '', timedOut: a.timedOut }
  })
}

beforeEach(() => { run.mockReset() })

describe('checkGhCli', () => {
  it('reads a gh that is installed and signed in', async () => {
    answers({
      'gh --version': { ok: true, stdout: 'gh version 2.62.0 (2024-11-14)' },
      'gh auth status': { ok: true, stderr: 'github.com\n  ✓ Logged in to github.com account octocat (keyring)' },
    })
    expect(await checkGhCli()).toMatchObject({ installed: true, version: '2.62.0', loggedIn: true, account: 'octocat' })
  })

  it('reads "not logged in" as signed out, not as a failed check', async () => {
    answers({
      'gh --version': { ok: true, stdout: 'gh version 2.62.0 (2024-11-14)' },
      'gh auth status': { ok: false, stderr: 'You are not logged into any GitHub hosts. To log in, run: gh auth login' },
    })
    const status = await checkGhCli()
    expect(status).toMatchObject({ installed: true, loggedIn: false, account: null })
    expect(status.checkFailed).toBeFalsy()
  })

  it('reads a missing gh as not installed', async () => {
    answers({ 'gh --version': { ok: false, stderr: 'command not found: gh' } })
    const status = await checkGhCli()
    expect(status).toMatchObject({ installed: false, loggedIn: false })
    expect(status.checkFailed).toBeFalsy()
  })

  it('reads a `gh --version` that timed out as a failed check, not as gh missing', async () => {
    answers({ 'gh --version': { ok: false, timedOut: true } })
    expect(await checkGhCli()).toMatchObject({ checkFailed: true })
  })

  it('reads a `gh auth status` that timed out as a failed check, not as signed out', async () => {
    answers({
      'gh --version': { ok: true, stdout: 'gh version 2.62.0 (2024-11-14)' },
      'gh auth status': { ok: false, timedOut: true },
    })
    expect(await checkGhCli()).toMatchObject({ installed: true, version: '2.62.0', checkFailed: true })
  })
})
