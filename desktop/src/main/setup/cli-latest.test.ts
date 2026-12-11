import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FAILURE_RETRY_MS,
  LATEST_TTL_MS,
  NPM_LATEST_URL,
  claudeUpdateCommand,
  compareVersions,
  createLatestClaudeVersion,
  type CliLatestDeps,
} from './cli-latest'

/**
 * The registry read behind the `claude` row (#382). What matters is how OFTEN it asks
 * (once a day, an hour after a failure) and that nothing but a real answer ever comes out
 * as a version: an unknown latest must never let the panel say "up to date".
 */

const HOUR = 60 * 60 * 1000
const T0 = 1_800_000_000_000

let dir: string
let file: string
let clock: number

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-latest-'))
  file = path.join(dir, 'claude-cli-latest.json')
  clock = T0
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

const answer = (version: unknown) => ({ ok: true, json: async () => ({ version }) })

function setup(fetch: CliLatestDeps['fetch']) {
  const fetchSpy = vi.fn(fetch)
  const latest = createLatestClaudeVersion({ fetch: fetchSpy, now: () => clock, cacheFile: () => file })
  return { latest, fetchSpy }
}

const writeCache = (version: string | null, checkedAt: number) =>
  fs.writeFileSync(file, JSON.stringify({ version, checkedAt }))

describe('latestClaudeVersion', () => {
  it('reads a fresh cache without touching the network', async () => {
    writeCache('2.1.341', T0 - 2 * HOUR)
    const { latest, fetchSpy } = setup(async () => answer('9.9.9'))
    expect(await latest()).toBe('2.1.341')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('asks the registry once for a stale cache, and writes the answer', async () => {
    writeCache('2.1.300', T0 - LATEST_TTL_MS - 1)
    const { latest, fetchSpy } = setup(async () => answer('2.1.341'))
    expect(await latest()).toBe('2.1.341')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy.mock.calls[0][0]).toBe(NPM_LATEST_URL)
    expect(JSON.parse(fs.readFileSync(file, 'utf-8'))).toEqual({ version: '2.1.341', checkedAt: T0 })
  })

  it('does not ask again within a day of a success', async () => {
    const { latest, fetchSpy } = setup(async () => answer('2.1.341'))
    await latest()
    clock = T0 + LATEST_TTL_MS - 1
    expect(await latest()).toBe('2.1.341')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    clock = T0 + LATEST_TTL_MS
    await latest()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('says null on a failure, and does not retry for an hour', async () => {
    const { latest, fetchSpy } = setup(async () => {
      throw new Error('offline')
    })
    expect(await latest()).toBeNull()
    clock = T0 + FAILURE_RETRY_MS - 1
    expect(await latest()).toBeNull()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    clock = T0 + FAILURE_RETRY_MS
    await latest()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('keeps the failure across a relaunch, through the file', async () => {
    await setup(async () => ({ ok: false, json: async () => ({}) })).latest()
    clock = T0 + HOUR / 2
    const relaunched = setup(async () => answer('2.1.341'))
    expect(await relaunched.latest()).toBeNull()
    expect(relaunched.fetchSpy).not.toHaveBeenCalled()
  })

  it.each([
    ['a non-2xx', { ok: false, json: async () => ({ version: '2.1.341' }) }],
    ['bad JSON', { ok: true, json: async () => { throw new SyntaxError('nope') } }],
    ['no version', { ok: true, json: async () => ({}) }],
    ['a version that is not one', answer('latest')],
  ])('reads %s as unknown', async (_label, response) => {
    const { latest } = setup(async () => response)
    expect(await latest()).toBeNull()
  })

  it('shares one request between concurrent callers', async () => {
    let release: (value: ReturnType<typeof answer>) => void = () => {}
    const { latest, fetchSpy } = setup(() => new Promise((resolve) => (release = resolve)))
    const calls = [latest(), latest(), latest()]
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1))
    release(answer('2.1.341'))
    expect(await Promise.all(calls)).toEqual(['2.1.341', '2.1.341', '2.1.341'])
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('does not show a stale success when its refresh fails', async () => {
    writeCache('2.1.300', T0 - LATEST_TTL_MS - 1)
    const { latest } = setup(async () => {
      throw new Error('offline')
    })
    expect(await latest()).toBeNull()
  })

  it('still answers when the cache file cannot be written', async () => {
    const latest = createLatestClaudeVersion({
      fetch: async () => answer('2.1.341'),
      now: () => clock,
      cacheFile: () => path.join(file, 'not-a-dir', 'x.json'),
    })
    fs.writeFileSync(file, 'garbage')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await latest()).toBe('2.1.341')
    spy.mockRestore()
  })

  it('times out a registry that never answers', async () => {
    vi.useFakeTimers()
    try {
      const latest = createLatestClaudeVersion({
        fetch: (_url, { signal }) =>
          new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
        now: () => clock,
        cacheFile: () => file,
      })
      const pending = latest()
      await vi.advanceTimersByTimeAsync(5_000)
      expect(await pending).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('compareVersions', () => {
  it.each([
    ['2.1.345', '2.1.341', 1],
    ['2.1.341', '2.1.345', -1],
    ['2.1.10', '2.1.9', 1],
    ['2.0.14', '2.1.341', -1],
    ['2.1.341', '2.1.341', 0],
    ['2.1', '2.1.0', 0],
    ['2.1.0-beta.1', '2.1.0', 0],
  ])('%s against %s is %i', (a, b, expected) => {
    expect(compareVersions(a, b)).toBe(expected)
  })
})

describe('claudeUpdateCommand', () => {
  it('is the CLI’s own updater by default', () => {
    expect(claudeUpdateCommand(null)).toBe('claude update')
    expect(claudeUpdateCommand('/Users/me/.local/share/claude/versions/2.1.341')).toBe('claude update')
  })

  it('is brew’s for a Homebrew cask', () => {
    expect(claudeUpdateCommand('/opt/homebrew/Caskroom/claude-code/2.1.341/claude')).toBe('brew upgrade --cask claude-code')
  })
})
