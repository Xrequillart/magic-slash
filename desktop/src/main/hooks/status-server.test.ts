import * as http from 'http'
import * as fs from 'fs'
import * as path from 'path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, it, expect, vi } from 'vitest'

// Redirect the config dir at the temp dir: the port file lives there, and the real
// one belongs to the installed app. Without this the suite writes — and used to
// delete — the port file of a Magic Slash that is actually running.
// Built without `path`/`os`: vi.hoisted runs before the imports are initialized.
const { TEST_CONFIG_DIR } = vi.hoisted(() => ({
  TEST_CONFIG_DIR: `${(process.env.TMPDIR || '/tmp').replace(/\/$/, '')}/magic-slash-status-server-test`,
}))
vi.mock('../config/paths', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../config/paths')>()),
  CONFIG_DIR: TEST_CONFIG_DIR,
}))

const PORT_FILE = path.join(TEST_CONFIG_DIR, 'port')

import {
  parseStatusLinePayload,
  resetLearnedContextWindows,
  startStatusServer,
  stopStatusServer,
  getServerPort,
  setConfigProvider,
  setAgentProvider,
  setWorkflowProvider, setWorkflowNextProvider,
  setCustomSkillContextProvider,
  setWorktreeFilesWriter,
  setSkillCallback,
  setQuestionCallback,
  setAskCallback,
  setClearQuestionCallback,
  setMetadataCallback,
  setSpecPathCallback,
  setPlanSpecCallback,
  setToVerifyCallback,
  setReviewSheetCallback,
  setPlanPathCallback,
  setPlanTicketsCallback,
  setPRUrlCallback,
  setJiraCallbackHandler,
  setReporterCheck,
  parsePlanTickets,
  parsePlanProposed,
} from './status-server'

describe('parseStatusLinePayload', () => {
  const fullPayload = JSON.stringify({
    version: '2.1.3',
    model: { id: 'claude-opus-4-8', display_name: 'Opus 4.8' },
    context_window: {
      total_input_tokens: 140000,
      total_output_tokens: 5000,
      context_window_size: 200000,
      used_percentage: 68,
    },
    cost: {
      total_cost_usd: 0.4237,
      total_duration_ms: 754321,
      total_lines_added: 120,
      total_lines_removed: 45,
    },
    rate_limits: {
      five_hour: { used_percentage: 23.5, resets_at: 1738425600 },
      seven_day: { used_percentage: 41.2, resets_at: 1738857600 },
    },
  })

  it('extracts cost, model, duration and lines', () => {
    const usage = parseStatusLinePayload(fullPayload)
    expect(usage.costUsd).toBe(0.4237)
    expect(usage.model).toBe('Opus 4.8')
    expect(usage.modelId).toBe('claude-opus-4-8')
    expect(usage.durationMs).toBe(754321)
    expect(usage.linesAdded).toBe(120)
    expect(usage.linesRemoved).toBe(45)
    expect(usage.version).toBe('2.1.3')
  })

  it('uses the exact total_input_tokens (not derived from the rounded percentage)', () => {
    const usage = parseStatusLinePayload(fullPayload)
    expect(usage.contextPercent).toBe(68)
    expect(usage.contextWindowSize).toBe(200000)
    // Exact count, not 68% of 200000 (= 136000)
    expect(usage.contextTokens).toBe(140000)
  })

  it('falls back to percentage x window size when exact tokens are absent', () => {
    const payload = JSON.stringify({
      context_window: { used_percentage: 50, context_window_size: 1_000_000 },
    })
    const usage = parseStatusLinePayload(payload)
    expect(usage.contextPercent).toBe(50)
    expect(usage.contextTokens).toBe(500_000)
  })

  describe('effective context window', () => {
    beforeEach(() => resetLearnedContextWindows())

    // Real Opus 5.5 payload: nominal 1M window, percentage computed against 400k.
    const opus55 = (tokens: number, pct: number) => JSON.stringify({
      model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' },
      context_window: { total_input_tokens: tokens, context_window_size: 1_000_000, used_percentage: pct },
    })

    it('recovers the enforced window when the percentage disagrees with the nominal size', () => {
      const usage = parseStatusLinePayload(opus55(73_905, 18))
      expect(usage.contextWindowSize).toBe(400_000)
      expect(usage.contextTokens).toBe(73_905)
    })

    it('reuses the learned window for the same model while the percentage is too low to derive it', () => {
      parseStatusLinePayload(opus55(73_905, 18))
      expect(parseStatusLinePayload(opus55(20_000, 5)).contextWindowSize).toBe(400_000)
    })

    it('keeps the nominal size when nothing has been learned yet and usage is low', () => {
      expect(parseStatusLinePayload(opus55(20_000, 5)).contextWindowSize).toBe(1_000_000)
    })

    it('keeps the reported size when it agrees with the percentage', () => {
      const payload = JSON.stringify({
        model: { id: 'claude-sonnet-5-5' },
        context_window: { total_input_tokens: 300_000, context_window_size: 1_000_000, used_percentage: 30 },
      })
      expect(parseStatusLinePayload(payload).contextWindowSize).toBe(1_000_000)
    })
  })

  it('extracts plan rate limits (5h / 7d) when present', () => {
    const usage = parseStatusLinePayload(fullPayload)
    expect(usage.fiveHourPercent).toBe(23.5)
    expect(usage.fiveHourResetsAt).toBe(1738425600)
    expect(usage.sevenDayPercent).toBe(41.2)
    expect(usage.sevenDayResetsAt).toBe(1738857600)
  })

  it('leaves rate-limit fields undefined for API users (no rate_limits block)', () => {
    const usage = parseStatusLinePayload('{"cost":{"total_cost_usd":1}}')
    expect(usage.costUsd).toBe(1)
    expect(usage.fiveHourPercent).toBeUndefined()
    expect(usage.fiveHourResetsAt).toBeUndefined()
    expect(usage.sevenDayPercent).toBeUndefined()
    expect(usage.sevenDayResetsAt).toBeUndefined()
  })

  it('returns undefined fields for a minimal/empty payload', () => {
    const usage = parseStatusLinePayload('{}')
    expect(usage.costUsd).toBeUndefined()
    expect(usage.contextPercent).toBeUndefined()
    expect(usage.contextTokens).toBeUndefined()
    expect(usage.model).toBeUndefined()
    expect(usage.fiveHourPercent).toBeUndefined()
    expect(usage.sevenDayPercent).toBeUndefined()
  })

  it('ignores fields with the wrong type', () => {
    const payload = JSON.stringify({
      model: { id: 7, display_name: 42 },
      cost: { total_cost_usd: 'nope' },
      context_window: { used_percentage: null },
    })
    const usage = parseStatusLinePayload(payload)
    expect(usage.model).toBeUndefined()
    expect(usage.modelId).toBeUndefined()
    expect(usage.costUsd).toBeUndefined()
    expect(usage.contextPercent).toBeUndefined()
  })
})

describe('the published port file', () => {
  afterEach(async () => {
    await stopStatusServer()
    fs.rmSync(PORT_FILE, { force: true })
  })

  it('publishes the listening port so processes outside the app can find the server', async () => {
    const port = await startStatusServer()
    expect(fs.readFileSync(PORT_FILE, 'utf-8')).toBe(String(port))
  })

  it('removes the file it published when the server stops', async () => {
    await startStatusServer()
    await stopStatusServer()
    expect(fs.existsSync(PORT_FILE)).toBe(false)
  })

  it('leaves a file another instance took over alone on stop', async () => {
    // The regression this guards: stopStatusServer() used to rmSync unconditionally,
    // so a process that no longer owns the file still deleted it — the instance named
    // inside kept serving on a port no out-of-app skill could discover any more.
    // `npm test` was doing exactly that to the installed app, via the real CONFIG_DIR.
    const port = await startStatusServer()
    expect(fs.readFileSync(PORT_FILE, 'utf-8')).toBe(String(port))

    // Another instance publishes over us while we are still up.
    fs.writeFileSync(PORT_FILE, '63789')
    await stopStatusServer()

    expect(fs.readFileSync(PORT_FILE, 'utf-8')).toBe('63789')
  })

  it('does not delete a file when it never published one', async () => {
    fs.mkdirSync(TEST_CONFIG_DIR, { recursive: true })
    fs.writeFileSync(PORT_FILE, '63789')

    // No server was started: stopStatusServer() returns on the !server guard.
    await stopStatusServer()

    expect(fs.readFileSync(PORT_FILE, 'utf-8')).toBe('63789')
  })
})

describe('read-back endpoints', () => {
  const httpGet = (path: string): Promise<{ status: number; body: string }> =>
    new Promise((resolve, reject) => {
      http
        .get(`http://127.0.0.1:${getServerPort()}${path}`, (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf-8') }))
        })
        .on('error', reject)
    })

  const httpPost = (path: string, body: string): Promise<{ status: number; body: string }> =>
    new Promise((resolve, reject) => {
      const req = http.request(
        `http://127.0.0.1:${getServerPort()}${path}`,
        { method: 'POST' },
        (res) => {
          const chunks: Buffer[] = []
          res.on('data', (c: Buffer) => chunks.push(c))
          res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf-8') }))
        },
      )
      req.on('error', reject)
      req.end(body)
    })

  beforeAll(async () => {
    await startStatusServer()
  })

  afterAll(async () => {
    await stopStatusServer()
  })

  it('GET /config returns the provider config as JSON', async () => {
    setConfigProvider(() => ({ version: '1.0.0', repositories: { api: { path: '/tmp/api', keywords: ['api'] } } }))
    const { status, body } = await httpGet('/config')
    expect(status).toBe(200)
    expect(JSON.parse(body)).toEqual({ version: '1.0.0', repositories: { api: { path: '/tmp/api', keywords: ['api'] } } })
  })

  it('GET /config returns {} when no provider is set to a throwing value', async () => {
    setConfigProvider(() => {
      throw new Error('boom')
    })
    const { status, body } = await httpGet('/config')
    expect(status).toBe(200)
    expect(body).toBe('{}')
  })

  it('GET /agent returns the metadata for the given terminal id', async () => {
    setAgentProvider((id) => (id === 'term-1' ? { id, metadata: { ticketId: 'PROJ-9' } } : null))
    const found = await httpGet('/agent?id=term-1')
    expect(JSON.parse(found.body)).toEqual({ id: 'term-1', metadata: { ticketId: 'PROJ-9' } })
    const missing = await httpGet('/agent?id=nope')
    expect(missing.body).toBe('null')
  })

  describe('GET /workflow', () => {
    it('passes the skill\'s path and name to the provider and returns its payload', async () => {
      const calls: [string | null, string | null][] = []
      setWorkflowProvider((path, skill) => {
        calls.push([path, skill])
        return { repository: 'api', source: 'default', node: { id: 'commit' }, links: [] }
      })
      const { status, body } = await httpGet(`/workflow?path=${encodeURIComponent('/tmp/api-PROJ-1')}&skill=magic-commit`)
      expect(status).toBe(200)
      expect(JSON.parse(body)).toEqual({ repository: 'api', source: 'default', node: { id: 'commit' }, links: [] })
      expect(calls).toEqual([['/tmp/api-PROJ-1', 'magic-commit']])
    })

    it('passes null for a missing parameter', async () => {
      const calls: [string | null, string | null][] = []
      setWorkflowProvider((path, skill) => {
        calls.push([path, skill])
        return null
      })
      const { body } = await httpGet('/workflow')
      expect(body).toBe('null')
      expect(calls).toEqual([[null, null]])
    })

    it('answers 200 null when the provider throws', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      setWorkflowProvider(() => {
        throw new Error('boom')
      })
      const { status, body } = await httpGet('/workflow?path=/tmp/api&skill=magic-pr')
      expect(status).toBe(200)
      expect(body).toBe('null')
      expect(error).toHaveBeenCalled()
      error.mockRestore()
    })
  })

  describe('GET /workflow/next', () => {
    it('hands the path, skill, outcome and reason to the provider and returns its answer', async () => {
      const calls: unknown[][] = []
      setWorkflowNextProvider((...args) => {
        calls.push(args)
        return { lines: [], chain: { skill: 'magic-resolve', command: '/magic:resolve', text: 'go' } }
      })
      const { status, body } = await httpGet(`/workflow/next?path=${encodeURIComponent('/tmp/api')}&skill=magic-pr&outcome=failed&reason=${encodeURIComponent('push refused')}`)
      expect(status).toBe(200)
      expect(JSON.parse(body).chain.skill).toBe('magic-resolve')
      expect(calls).toEqual([['/tmp/api', 'magic-pr', 'failed', 'push refused']])
    })

    it('answers nothing to show without an outcome, or when the provider throws', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      const calls: unknown[] = []
      setWorkflowNextProvider((...args) => {
        calls.push(args)
        throw new Error('boom')
      })
      expect(JSON.parse((await httpGet('/workflow/next?skill=magic-pr')).body)).toEqual({ lines: [], chain: null, actions: [] })
      expect(calls).toEqual([])
      expect(JSON.parse((await httpGet('/workflow/next?skill=magic-pr&outcome=ci_green')).body)).toEqual({ lines: [], chain: null, actions: [] })
      expect(error).toHaveBeenCalled()
      error.mockRestore()
    })
  })

  it('hands an empty outcome over as one: a custom step that ended on none of its own', async () => {
    const calls: unknown[][] = []
    setWorkflowNextProvider((...args) => {
      calls.push(args)
      return { lines: [], chain: null }
    })
    await httpGet('/workflow/next?path=/tmp/api&skill=check-types&outcome=&reason=')
    expect(calls).toEqual([['/tmp/api', 'check-types', '', '']])
  })

  describe('POST /workflow/context', () => {
    const hookInput = (skill: unknown, cwd: unknown = '/tmp/api-PROJ-1') =>
      JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: 'Skill', cwd, tool_input: { skill }, tool_response: { success: true } })

    let calls: [string, string][] = []
    let skillCalls: string[] = []

    beforeEach(() => {
      calls = []
      skillCalls = []
      setCustomSkillContextProvider((cwd, skill) => {
        calls.push([cwd, skill])
        return skill === 'check-types' ? 'Magic Slash workflow context: check-types' : null
      })
      setSkillCallback((_id, skill) => skillCalls.push(skill))
    })

    it('answers the hook JSON carrying the context of a custom skill on a node', async () => {
      const { status, body } = await httpPost('/workflow/context', hookInput('check-types'))
      expect(status).toBe(200)
      expect(JSON.parse(body)).toEqual({
        hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: 'Magic Slash workflow context: check-types' },
      })
      expect(calls).toEqual([['/tmp/api-PROJ-1', 'check-types']])
    })

    describe('for a command typed by hand (UserPromptSubmit)', () => {
      const promptInput = (prompt: string, cwd = '/tmp/api-PROJ-1') =>
        JSON.stringify({ hook_event_name: 'UserPromptSubmit', cwd, prompt })

      it('reads the command the prompt opens on, and answers for that event', async () => {
        const { status, body } = await httpPost('/workflow/context', promptInput('  /check-types src/ --strict'))
        expect(status).toBe(200)
        expect(JSON.parse(body)).toEqual({
          hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: 'Magic Slash workflow context: check-types' },
        })
        expect(calls).toEqual([['/tmp/api-PROJ-1', 'check-types']])
      })

      it('keeps a plugin prefix, which is part of the skill\'s name', async () => {
        await httpPost('/workflow/context', promptInput('/plugin:lint'))
        expect(calls).toEqual([['/tmp/api-PROJ-1', 'plugin:lint']])
      })

      it('says nothing for a prompt that only mentions a command, or none', async () => {
        for (const prompt of ['please run /check-types', 'hello', '/', '']) {
          expect((await httpPost('/workflow/context', promptInput(prompt))).status).toBe(204)
        }
        expect(calls).toEqual([])
      })
    })

    it('drops a leading slash from the skill name', async () => {
      const { status } = await httpPost('/workflow/context', hookInput('/check-types'))
      expect(status).toBe(200)
      expect(calls).toEqual([['/tmp/api-PROJ-1', 'check-types']])
    })

    // An empty body is an empty hook stdout: the skill runs as if the app were not
    // there. Anything else (`null`, `OK`) would be a malformed hook output.
    it('answers 204 with no body when the provider has nothing to say', async () => {
      const { status, body } = await httpPost('/workflow/context', hookInput('magic-commit'))
      expect(status).toBe(204)
      expect(body).toBe('')
    })

    it('answers 204 without asking the provider for a body it cannot use', async () => {
      for (const body of ['', 'not json', 'null', '[]', hookInput(42), hookInput(''), hookInput('/'), hookInput('check-types', null), JSON.stringify({ cwd: '/tmp/api' })]) {
        const res = await httpPost('/workflow/context', body)
        expect({ body, status: res.status, text: res.body }).toEqual({ body, status: 204, text: '' })
      }
      expect(calls).toEqual([])
    })

    it('answers 204 when the provider throws, and logs nothing that names the skill', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      const log = vi.spyOn(console, 'log').mockImplementation(() => {})
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      setCustomSkillContextProvider(() => {
        throw new Error('boom')
      })
      try {
        const { status, body } = await httpPost('/workflow/context', hookInput('acme-secret-deploy'))
        expect(status).toBe(204)
        expect(body).toBe('')
        const logged = [...error.mock.calls, ...log.mock.calls, ...warn.mock.calls].flat().map(String).join(' ')
        expect(logged).not.toContain('acme-secret-deploy')
      } finally {
        error.mockRestore()
        log.mockRestore()
        warn.mockRestore()
      }
    })

    it('never reaches the skill telemetry callback', async () => {
      await httpPost('/workflow/context', hookInput('check-types'))
      await httpPost('/workflow/context', hookInput('magic-commit'))
      expect(skillCalls).toEqual([])
    })

    it('refuses a body over 256KB without asking the provider', async () => {
      const huge = hookInput(`check-types${' '.repeat(300 * 1024)}`)
      // The server drops the connection once the cap is crossed, which curl turns into
      // an empty stdout just like a 204: either is "nothing injected".
      const res = await httpPost('/workflow/context', huge).catch(() => ({ status: 0, body: '' }))
      expect([0, 204]).toContain(res.status)
      expect(res.body).toBe('')
      expect(calls).toEqual([])
    })
  })

  describe('GET /config/worktree-files', () => {
    type Received = { files: string[]; path: string | null; repo: string | null }
    let received: Received | null = null

    beforeEach(() => {
      received = null
      setWorktreeFilesWriter((files, path, repo) => {
        received = { files, path, repo }
      })
    })

    const FILES = encodeURIComponent(JSON.stringify(['.env', '.npmrc', 42]))

    it('forwards the working directory, which identifies the repo unambiguously', async () => {
      const { status } = await httpGet(`/config/worktree-files?path=%2Fx%2Fapi-PER-1&files=${FILES}`)
      expect(status).toBe(200)
      // Non-string entries (42) are filtered out before reaching the writer.
      expect(received).toEqual({ files: ['.env', '.npmrc'], path: '/x/api-PER-1', repo: null })
    })

    it('still accepts a bare repo name, for skills that have not been updated', async () => {
      const { status } = await httpGet(`/config/worktree-files?repo=api&files=${FILES}`)
      expect(status).toBe(200)
      expect(received).toEqual({ files: ['.env', '.npmrc'], path: null, repo: 'api' })
    })

    it('does not call the writer when neither identifier is given', async () => {
      const { status } = await httpGet(`/config/worktree-files?files=${FILES}`)
      expect(status).toBe(200)
      expect(received).toBeNull()
    })
  })

  describe('GET /skill', () => {
    let calls: Array<{ id: string | undefined; skill: string }> = []

    beforeEach(() => {
      calls = []
      setSkillCallback((id, skill) => calls.push({ id, skill }))
    })

    it('forwards the terminal id and skill name to the callback', async () => {
      const { status } = await httpGet('/skill?id=term-1&name=magic-commit')
      expect(status).toBe(200)
      expect(calls).toEqual([{ id: 'term-1', skill: 'magic-commit' }])
    })

    it('records each invocation separately', async () => {
      await httpGet('/skill?id=term-1&name=magic-commit')
      await httpGet('/skill?id=term-1&name=magic-commit')
      expect(calls).toHaveLength(2)
    })

    it('decodes plugin-scoped skill names', async () => {
      await httpGet(`/skill?id=term-1&name=${encodeURIComponent('code-review:code-review')}`)
      expect(calls).toEqual([{ id: 'term-1', skill: 'code-review:code-review' }])
    })

    it('ignores sidebar terminals', async () => {
      const { status } = await httpGet('/skill?id=sidebar-1&name=magic-commit')
      expect(status).toBe(200)
      expect(calls).toHaveLength(0)
    })

    // Unlike every other route, /skill accepts a missing id: the PreToolUse hook
    // is installed user-globally and also fires in terminals the app did not
    // spawn, where MAGIC_SLASH_TERMINAL_ID is unset and no agent exists.
    it('accepts an invocation with no terminal id (session outside the app)', async () => {
      const { status } = await httpGet('/skill?name=magic-commit')
      expect(status).toBe(200)
      expect(calls).toEqual([{ id: undefined, skill: 'magic-commit' }])
    })

    it('treats an empty id as no agent rather than an agent named ""', async () => {
      await httpGet('/skill?id=&name=magic-commit')
      expect(calls).toEqual([{ id: undefined, skill: 'magic-commit' }])
    })

    it('answers 200 without invoking the callback when name is missing', async () => {
      const { status } = await httpGet('/skill?id=term-1')
      expect(status).toBe(200)
      expect(calls).toHaveLength(0)
    })
  })

  describe('GET /metadata', () => {
    type Received = { id: string; metadata: Record<string, unknown> }
    let received: Received[] = []

    beforeEach(() => {
      received = []
      setMetadataCallback((id, metadata) => received.push({ id, metadata }))
      // A spec path is only accepted when it sits inside one of the ANNOUNCING agent's
      // own repositories, so every terminal used below has to hold one. This mirrors
      // the real order: /magic:plan sends /repositories immediately before its first
      // /metadata?specPath= write.
      setAgentProvider((id) => ({ id, repositories: [TEST_CONFIG_DIR, '/repo'] }))
    })

    // The path is announced BEFORE the spec is written: a planning agent says where
    // its output will land, so an existence check here would drop the one message
    // that tells the app a plan is in flight. This one test covers both "specPath is
    // forwarded" and "no filesystem check happens" — a separate happy-path test would
    // just repeat the same assertion against a different string.
    it('forwards specPath to the metadata callback even when the file does not exist yet', async () => {
      const spec = path.join(TEST_CONFIG_DIR, '.magic', 'spec-does-not-exist.md')
      expect(fs.existsSync(spec)).toBe(false)

      const { status } = await httpGet(`/metadata?id=term-1&specPath=${encodeURIComponent(spec)}`)
      expect(status).toBe(200)
      expect(received).toEqual([{ id: 'term-1', metadata: { specPath: spec } }])
    })

    // The route is a loopback server any local process can call, and the renderer
    // resolves a spec by splitting it into its own dirname plus basename — which makes
    // config:readFile's containment check pass for ANY path. So this lexical guard is
    // the only thing standing between "a local process named /etc/passwd" and that
    // file being rendered in the spec panel. It must reject, and it must reject
    // WITHOUT clearing a legitimate path announced earlier.
    it('drops a specPath that is not shaped like a spec', async () => {
      const legit = path.join(TEST_CONFIG_DIR, '.magic', 'spec-real-20260822-090000.md')
      await httpGet(`/metadata?id=term-guard&specPath=${encodeURIComponent(legit)}`)

      for (const hostile of [
        '/etc/passwd',
        path.join(TEST_CONFIG_DIR, 'notes.md'),                    // absolute, but not in .magic
        path.join(TEST_CONFIG_DIR, '.magic', 'id_rsa'),            // in .magic, but not spec-*.md
        path.join(TEST_CONFIG_DIR, '.magic', 'spec-.md'),          // spec-*.md shaped, but empty slug
        '.magic/spec-relative.md',                                 // relative
      ]) {
        received.length = 0
        const { status } = await httpGet(`/metadata?id=term-guard&specPath=${encodeURIComponent(hostile)}&title=Still%20applied`)
        expect(status).toBe(200)
        // The rest of the write still lands: a bad specPath is dropped, not fatal.
        expect(received, hostile).toEqual([{ id: 'term-guard', metadata: { title: 'Still applied' } }])
      }
    })

    // Shape is not authorisation. A well-formed `.magic/spec-*.md` belonging to some
    // OTHER project satisfies isSpecPath perfectly, and the renderer would then derive
    // the preview root from that same path — so without this binding, any local
    // process could point a planning agent at a spec-shaped file anywhere on disk.
    it('drops a well-shaped specPath that belongs to no repository of the agent', async () => {
      const elsewhere = '/somewhere/else/.magic/spec-not-ours-20260822-090000.md'
      const { status } = await httpGet(
        `/metadata?id=term-1&specPath=${encodeURIComponent(elsewhere)}&title=Still%20applied`
      )
      expect(status).toBe(200)
      expect(received).toEqual([{ id: 'term-1', metadata: { title: 'Still applied' } }])
    })

    it('drops a specPath from an agent that holds no repository at all', async () => {
      setAgentProvider((id) => ({ id, repositories: [] }))
      const spec = path.join(TEST_CONFIG_DIR, '.magic', 'spec-orphan-20260822-090000.md')
      const { status } = await httpGet(
        `/metadata?id=term-1&specPath=${encodeURIComponent(spec)}&title=Still%20applied`
      )
      expect(status).toBe(200)
      expect(received).toEqual([{ id: 'term-1', metadata: { title: 'Still applied' } }])
    })

    it('leaves specPath out entirely when the caller sends none', async () => {
      const { status } = await httpGet('/metadata?id=term-1&title=Hello')
      expect(status).toBe(200)
      expect(received).toEqual([{ id: 'term-1', metadata: { title: 'Hello' } }])
    })

    it('stores autoMode as a boolean, for true and false alike', async () => {
      await httpGet('/metadata?id=term-1&autoMode=true')
      await httpGet('/metadata?id=term-1&autoMode=false')
      expect(received).toEqual([
        { id: 'term-1', metadata: { autoMode: true } },
        { id: 'term-1', metadata: { autoMode: false } },
      ])
    })

    it('drops an autoMode that is neither true nor false, keeping the rest', async () => {
      await httpGet('/metadata?id=term-1&autoMode=yes&title=Hello')
      expect(received).toEqual([{ id: 'term-1', metadata: { title: 'Hello' } }])
    })

    it('stores every type it knows, and keeps the old one on a type it does not', async () => {
      await httpGet('/metadata?id=term-1&type=reviewer&status=reviewing')
      await httpGet('/metadata?id=term-1&type=reviewr&title=Hello')
      expect(received).toEqual([
        { id: 'term-1', metadata: { type: 'reviewer', status: 'reviewing', phase: null } },
        { id: 'term-1', metadata: { title: 'Hello' } },
      ])
    })

    it('keeps what is known of a PR announced again, and starts over on another one', async () => {
      const known = { prUrl: 'https://github.com/acme/api/pull/527', prTitle: 'Round once', prState: 'open' as const }
      setAgentProvider((id) => ({ id, repositories: ['/api'], metadata: { repositoryMetadata: { '/api': known } } }))
      const other = 'https://github.com/acme/api/pull/528'
      await httpGet(`/metadata?id=term-1&prRepo=/api&prUrl=${encodeURIComponent(known.prUrl)}`)
      await httpGet(`/metadata?id=term-1&prRepo=/api&prUrl=${encodeURIComponent(other)}`)
      await httpGet(`/metadata?id=term-1&prRepo=/web&prUrl=${encodeURIComponent(known.prUrl)}`)
      expect(received.map((r) => r.metadata)).toEqual([
        { repositoryMetadata: { '/api': known } },
        { repositoryMetadata: { '/api': { prUrl: other } } },
        { repositoryMetadata: { '/web': { prUrl: known.prUrl } } },
      ])
    })

    it('keeps the result of a review when the skill says it is over', async () => {
      const review = {
        source: 'ticket' as const,
        requirements: [],
        result: { state: 'posted' as const, verdict: 'approve' as const, comments: [] },
        receivedAt: 7,
      }
      const known = { prUrl: 'https://github.com/acme/api/pull/527', review }
      setAgentProvider((id) => ({ id, repositories: ['/api'], metadata: { repositoryMetadata: { '/api': known } } }))
      await httpGet(`/metadata?id=term-1&status=reviewed&prRepo=/api&prUrl=${encodeURIComponent(known.prUrl)}`)
      const sent = received[0].metadata.repositoryMetadata as Record<string, { review?: unknown }>
      expect(sent['/api'].review).toEqual(review)
    })

    it('dates each start of a review on its PR, and only a start', async () => {
      const url = 'https://github.com/acme/api/pull/902'
      const before = Date.now()
      for (const status of ['reviewing', 'reviewed']) {
        await httpGet(`/metadata?id=term-1&status=${status}&prRepo=/api&prUrl=${encodeURIComponent(url)}`)
      }
      const [started, over] = received.map(
        (r) => (r.metadata.repositoryMetadata as Record<string, { reviewStartedAt?: number }>)['/api'].reviewStartedAt,
      )
      expect(started).toBeGreaterThanOrEqual(before)
      expect(over).toBeUndefined()
    })

    it('has a PR read once when announced, and again when its review is over', async () => {
      const read: string[] = []
      setPRUrlCallback((_id, _repo, prUrl) => read.push(prUrl))
      const url = 'https://github.com/acme/api/pull/901'
      const announce = (status: string) =>
        httpGet(`/metadata?id=term-read&status=${status}&prRepo=/api&prUrl=${encodeURIComponent(url)}`)
      await announce('reviewing')
      await announce('reviewing')
      expect(read).toEqual([url])
      await announce('reviewed')
      expect(read).toEqual([url, url])
    })

    it('stores a phase from the whitelist, next to the status', async () => {
      await httpGet('/metadata?id=term-1&status=in%20progress&phase=prep')
      await httpGet('/metadata?id=term-1&phase=code-done')
      expect(received).toEqual([
        { id: 'term-1', metadata: { status: 'in progress', phase: 'prep' } },
        { id: 'term-1', metadata: { phase: 'code-done' } },
      ])
    })

    it('drops a phase outside the whitelist, an empty one included, keeping the rest', async () => {
      await httpGet('/metadata?id=term-1&phase=deploying&title=Hello')
      await httpGet('/metadata?id=term-1&phase=&title=Hello')
      expect(received).toEqual([
        { id: 'term-1', metadata: { title: 'Hello' } },
        { id: 'term-1', metadata: { title: 'Hello' } },
      ])
    })

    // `committed` is what ends /magic:commit: without the clear, `committing` would
    // outlive the commits and the column would keep saying the agent is splitting them.
    it('clears the phase when a status other than in progress arrives without one', async () => {
      await httpGet('/metadata?id=term-1&status=committed')
      await httpGet('/metadata?id=term-1&status=in%20progress')
      await httpGet('/metadata?id=term-1&status=PR%20created&phase=code')
      expect(received).toEqual([
        { id: 'term-1', metadata: { status: 'committed', phase: null } },
        { id: 'term-1', metadata: { status: 'in progress' } },
        { id: 'term-1', metadata: { status: 'PR created', phase: 'code' } },
      ])
    })

    describe('planPath', () => {
      let pinged: Array<{ id: string; planPath: string }> = []
      let stored: string | undefined

      beforeEach(() => {
        pinged = []
        stored = undefined
        setPlanPathCallback((id, planPath) => pinged.push({ id, planPath }))
        setAgentProvider((id) => ({ id, repositories: ['/repo', '/other/'], metadata: { planPath: stored } }))
      })

      it('stores the plan of one of the agent repositories and fires the callback', async () => {
        await httpGet(`/metadata?id=term-1&phase=plan&planPath=${encodeURIComponent('/repo/.magic/plan.json')}`)
        await httpGet(`/metadata?id=term-1&planPath=${encodeURIComponent('/other/.magic/plan.json')}`)
        expect(received).toEqual([
          { id: 'term-1', metadata: { phase: 'plan', planPath: '/repo/.magic/plan.json' } },
          { id: 'term-1', metadata: { planPath: '/other/.magic/plan.json' } },
        ])
        expect(pinged).toEqual([
          { id: 'term-1', planPath: '/repo/.magic/plan.json' },
          { id: 'term-1', planPath: '/other/.magic/plan.json' },
        ])
      })

      // Exact, not a prefix: a nested `.magic` or another file name is not the agent's
      // plan, and a path in no repository of the agent is no business of this agent.
      it('refuses a path that is not exactly <repository>/.magic/plan.json, keeping the rest', async () => {
        for (const hostile of [
          '/elsewhere/.magic/plan.json',
          '/repo/sub/.magic/plan.json',
          '/repo/.magic/plan.json.tmp',
          '/repo/.magic/spec-x.md',
          '/repo/plan.json',
          '.magic/plan.json',
          '/repo/../etc/.magic/plan.json',
        ]) {
          received.length = 0
          await httpGet(`/metadata?id=term-1&planPath=${encodeURIComponent(hostile)}&title=Still%20applied`)
          expect(received, hostile).toEqual([{ id: 'term-1', metadata: { title: 'Still applied' } }])
        }
        expect(pinged).toEqual([])
      })

      it('refuses a plan from an agent that holds no repository', async () => {
        setAgentProvider((id) => ({ id, repositories: [] }))
        await httpGet(`/metadata?id=term-1&planPath=${encodeURIComponent('/repo/.magic/plan.json')}`)
        expect(pinged).toEqual([])
        expect(received).toEqual([{ id: 'term-1', metadata: {} }])
      })

      // The path stays the same while the file changes at every tick: each ping is news.
      it('fires the callback on every ping, the same path included', async () => {
        const plan = encodeURIComponent('/repo/.magic/plan.json')
        await httpGet(`/metadata?id=term-1&planPath=${plan}`)
        await httpGet(`/metadata?id=term-1&planPath=${plan}`)
        await httpGet(`/metadata?id=term-1&planPath=${plan}`)
        expect(pinged).toHaveLength(3)
      })

      // A tick re-sends the stored path: rewriting it would be a disk write and a cloud
      // upsert per tick for nothing.
      it('does not rewrite an unchanged planPath, and skips a write left empty', async () => {
        stored = '/repo/.magic/plan.json'
        const plan = encodeURIComponent(stored)
        await httpGet(`/metadata?id=term-1&planPath=${plan}`)
        await httpGet(`/metadata?id=term-1&phase=code&planPath=${plan}`)
        expect(received).toEqual([{ id: 'term-1', metadata: { phase: 'code' } }])
        expect(pinged).toHaveLength(2)
      })

      it('answers 200 even when the callback throws', async () => {
        setPlanPathCallback(() => {
          throw new Error('boom')
        })
        const { status } = await httpGet(`/metadata?id=term-1&planPath=${encodeURIComponent('/repo/.magic/plan.json')}`)
        expect(status).toBe(200)
      })
    })

    describe('the spec path callback', () => {
      let announced: Array<{ id: string; specPath: string }> = []

      beforeEach(() => {
        announced = []
        setSpecPathCallback((id, specPath) => announced.push({ id, specPath }))
      })

      it('fires ONCE per path, however often the same one is re-announced', async () => {
        // This is what records the planning session, so it runs on the skill's FIRST
        // metadata write. `/magic:plan` re-sends its title (with the same specPath)
        // at several later steps, and each of those is not news.
        const spec = '/repo/.magic/spec-an-idea-20260821-101500.md'
        await httpGet(`/metadata?id=term-spec-1&specPath=${encodeURIComponent(spec)}`)
        await httpGet(`/metadata?id=term-spec-1&title=Renamed&specPath=${encodeURIComponent(spec)}`)
        expect(announced).toEqual([{ id: 'term-spec-1', specPath: spec }])

        // A different spec on the same terminal is a new session, and does fire.
        const second = '/repo/.magic/spec-another-idea-20260821-113000.md'
        await httpGet(`/metadata?id=term-spec-1&specPath=${encodeURIComponent(second)}`)
        expect(announced).toHaveLength(2)
      })

      it('does not fire on a metadata write that carries no spec path', async () => {
        await httpGet('/metadata?id=term-spec-2&title=Hello')
        expect(announced).toEqual([])
      })
    })
  })

  describe('GET /plan/spec', () => {
    let pinged: string[] = []

    beforeEach(() => {
      pinged = []
      setPlanSpecCallback((id) => pinged.push(id))
    })

    it('forwards the agent id and nothing else — the app already knows the path', async () => {
      // No markdown and no path on the wire: the spec's text never travels through a
      // shell, which is the whole reason this is a ping rather than an upload.
      const { status } = await httpGet('/plan/spec?id=term-1')
      expect(status).toBe(200)
      expect(pinged).toEqual(['term-1'])
    })

    it('ignores sidebar terminals', async () => {
      const { status } = await httpGet('/plan/spec?id=sidebar-1')
      expect(status).toBe(200)
      expect(pinged).toEqual([])
    })

    it('answers 200 with no id, and never an error the skill has to handle', async () => {
      const { status, body } = await httpGet('/plan/spec')
      expect(status).toBe(200)
      expect(body).toBe('OK')
      expect(pinged).toEqual([])
    })

    it('answers 200 even when the callback throws', async () => {
      setPlanSpecCallback(() => {
        throw new Error('boom')
      })
      const { status } = await httpGet('/plan/spec?id=term-1')
      expect(status).toBe(200)
    })
  })

  describe('GET /start/to-verify', () => {
    let pinged: string[] = []

    beforeEach(() => {
      pinged = []
      setToVerifyCallback((id) => pinged.push(id))
    })

    it('forwards the agent id and nothing else — the app reads the file itself', async () => {
      const { status } = await httpGet('/start/to-verify?id=term-1')
      expect(status).toBe(200)
      expect(pinged).toEqual(['term-1'])
    })

    it('ignores sidebar terminals', async () => {
      const { status } = await httpGet('/start/to-verify?id=sidebar-1')
      expect(status).toBe(200)
      expect(pinged).toEqual([])
    })

    it('answers 200 with no id, and never an error the skill has to handle', async () => {
      const { status, body } = await httpGet('/start/to-verify')
      expect(status).toBe(200)
      expect(body).toBe('OK')
      expect(pinged).toEqual([])
    })

    it('answers 200 even when the callback throws', async () => {
      setToVerifyCallback(() => {
        throw new Error('boom')
      })
      const { status } = await httpGet('/start/to-verify?id=term-1')
      expect(status).toBe(200)
    })
  })

  describe('GET /review/sheet', () => {
    const PR = 'https://github.com/acme/api/pull/527'
    const ping = (id: string, prRepo = '/work/my api') =>
      httpGet(`/review/sheet?id=${id}&prUrl=${encodeURIComponent(PR)}&prRepo=${encodeURIComponent(prRepo)}`)
    let pinged: string[][] = []

    beforeEach(() => {
      pinged = []
      setReviewSheetCallback((...args) => pinged.push(args))
    })

    it('forwards the agent and the PR, and nothing else', async () => {
      const { status } = await ping('term-1')
      expect(status).toBe(200)
      expect(pinged).toEqual([['term-1', '/work/my api', PR]])
    })

    it('ignores sidebar terminals and a ping that lacks a part, always with a 200', async () => {
      for (const path of [
        '/review/sheet',
        '/review/sheet?id=term-1',
        '/review/sheet?id=term-1&prRepo=/api',
        `/review/sheet?id=term-1&prUrl=${encodeURIComponent(PR)}`,
      ]) {
        expect((await httpGet(path)).status, path).toBe(200)
      }
      expect((await ping('sidebar-1')).status).toBe(200)
      expect(pinged).toEqual([])
    })

    it('answers 200 even when the callback throws', async () => {
      setReviewSheetCallback(() => {
        throw new Error('boom')
      })
      expect((await ping('term-1')).status).toBe(200)
    })
  })

  describe('GET /plan/tickets', () => {
    type Received = { id: string; tickets: unknown[] }
    let received: Received[] = []

    beforeEach(() => {
      received = []
      setPlanTicketsCallback((id, tickets) => received.push({ id, tickets }))
    })

    const encode = (tickets: unknown) => encodeURIComponent(JSON.stringify(tickets))

    it('parses the URI-encoded JSON array the skill sends', async () => {
      // snake_case `parent_key`, and nulls where a field does not apply — the shape
      // documented in skills/magic-plan/references/api.md.
      const wire = [
        { key: '#412', url: 'https://x/412', title: 'The epic', kind: 'epic', parent_key: null },
        { key: '#413', url: 'https://x/413', title: 'A story', kind: 'story', parent_key: '#412' },
      ]
      const { status } = await httpGet(`/plan/tickets?id=term-1&tickets=${encode(wire)}`)
      expect(status).toBe(200)
      expect(received).toEqual([{
        id: 'term-1',
        tickets: [
          { key: '#412', url: 'https://x/412', title: 'The epic', kind: 'epic' },
          { key: '#413', url: 'https://x/413', title: 'A story', kind: 'story', parentKey: '#412' },
        ],
      }])
    })

    it('also accepts a camelCase parentKey, so neither side has to be right', async () => {
      await httpGet(`/plan/tickets?id=term-1&tickets=${encode([
        { key: '#413', url: 'https://x/413', kind: 'story', parentKey: '#412' },
      ])}`)
      expect(received).toEqual([{
        id: 'term-1',
        tickets: [{ key: '#413', url: 'https://x/413', kind: 'story', parentKey: '#412' }],
      }])
    })

    it('drops the entries that are not well formed, and keeps the rest', async () => {
      const { status } = await httpGet(
        `/plan/tickets?id=term-1&tickets=${encode([
          { key: 'PROJ-1', url: 'https://x/1', kind: 'story' },
          { key: 'PROJ-2', url: 'https://x/2', kind: 'chore' },
          { key: '', url: 'https://x/3', kind: 'story' },
          { url: 'https://x/4', kind: 'story' },
          42,
        ])}`,
      )
      expect(status).toBe(200)
      expect(received).toEqual([{ id: 'term-1', tickets: [{ key: 'PROJ-1', url: 'https://x/1', kind: 'story' }] }])
    })

    it('answers 200 on malformed JSON, an empty list, a missing parameter or a sidebar id', async () => {
      expect((await httpGet('/plan/tickets?id=term-1&tickets=not-json')).status).toBe(200)
      expect((await httpGet(`/plan/tickets?id=term-1&tickets=${encode([])}`)).status).toBe(200)
      expect((await httpGet('/plan/tickets?id=term-1')).status).toBe(200)
      expect((await httpGet(`/plan/tickets?id=sidebar-1&tickets=${encode([{ key: 'A', url: 'u', kind: 'story' }])}`)).status).toBe(200)
      expect(received).toEqual([])
    })
  })

  describe('GET /jira/callback', () => {
    // The one route a BROWSER lands on rather than a hook's curl: the webapp
    // callback bounces the user here after the Atlassian consent screen.
    type Received = { code: string | null; error: string | null; state: string | null }
    let received: Received[] = []

    const NONCE = 'abcdefghijklmnopqrst'

    beforeEach(() => {
      received = []
      setJiraCallbackHandler((params) => received.push(params))
    })

    it('forwards the code and the bare nonce, and tells the user to close the tab', async () => {
      const { status, body } = await httpGet(`/jira/callback?code=the-code&state=${NONCE}`)
      expect(status).toBe(200)
      expect(received).toEqual([{ code: 'the-code', error: null, state: NONCE }])
      expect(body).toContain('close this tab')
    })

    it('forwards a declined consent screen as an error, and answers 400', async () => {
      // The user pressed Cancel. A distinct status code keeps the two outcomes
      // apart for anything watching this route.
      const { status, body } = await httpGet(`/jira/callback?error=access_denied&state=${NONCE}`)
      expect(status).toBe(400)
      expect(received).toEqual([{ code: null, error: 'access_denied', state: NONCE }])
      expect(body).toContain('Connection cancelled')
    })

    it('treats a callback with neither code nor error as a failure', async () => {
      const { status } = await httpGet(`/jira/callback?state=${NONCE}`)
      expect(status).toBe(400)
      expect(received).toEqual([{ code: null, error: null, state: NONCE }])
    })

    it('passes the state through unvalidated — only the pending attempt can judge it', async () => {
      // This module holds no verifier, so it has no way to tell a stale nonce from a
      // live one. Guessing here would either drop a valid callback or invent trust.
      await httpGet('/jira/callback?code=c&state=short')
      expect(received).toEqual([{ code: 'c', error: null, state: 'short' }])
    })

    it('never reflects the code or the state into the page it renders', async () => {
      // A reflected query parameter on a loopback page is an XSS any local process
      // could fire, and echoing the code would put it back in the browser after all
      // the trouble taken to keep it out.
      const { body } = await httpGet(`/jira/callback?code=THE-SECRET-CODE&state=${NONCE}`)
      expect(body).not.toContain('THE-SECRET-CODE')
      expect(body).not.toContain(NONCE)
    })

    it('answers the browser even when the handler throws', async () => {
      // The window can be gone, or the app mid-teardown. The user is still looking
      // at a tab that has to resolve into something.
      setJiraCallbackHandler(() => { throw new Error('boom') })
      const { status, body } = await httpGet(`/jira/callback?code=c&state=${NONCE}`)
      expect(status).toBe(200)
      expect(body).toContain('Magic Slash')
    })
  })

  describe('the question routes', () => {
    let received: Array<{ id: string; body: string }> = []
    let cleared: string[] = []

    beforeEach(() => {
      received = []
      cleared = []
      setQuestionCallback((id, body) => received.push({ id, body }))
      setClearQuestionCallback((id) => cleared.push(id))
    })

    it('POST /question/ask answers with what the ask resolves to, and nothing on null', async () => {
      setAskCallback(async (id, body) => (id === 'term-1' ? `{"echo":${body}}` : null))
      const answered = await httpPost('/question/ask?id=term-1', '{"a":1}')
      expect(answered).toEqual({ status: 200, body: '{"echo":{"a":1}}' })
      const released = await httpPost('/question/ask?id=term-2', '{"a":1}')
      expect(released).toEqual({ status: 200, body: '' })
    })

    // An empty answer is Claude Code's own dialog: the right way for anything to fail.
    it('POST /question/ask answers nothing when the ask throws', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      setAskCallback(async () => { throw new Error('boom') })
      expect(await httpPost('/question/ask?id=term-1', '{}')).toEqual({ status: 200, body: '' })
    })

    it('POST /question forwards the raw hook payload, unparsed', async () => {
      const payload = JSON.stringify({
        hook_event_name: 'PreToolUse',
        tool_name: 'AskUserQuestion',
        tool_input: { questions: [{ question: 'Which one?', options: [{ label: 'A' }] }] },
      })
      const { status } = await httpPost('/question?id=term-1', payload)
      expect(status).toBe(200)
      expect(received).toEqual([{ id: 'term-1', body: payload }])
    })

    // A hook must never stall the agent it reports on, so an unusable body is
    // still a 200 — the callback decides what to do with it.
    it('POST /question answers 200 for a body that is not JSON', async () => {
      const { status } = await httpPost('/question?id=term-1', 'not json at all')
      expect(status).toBe(200)
      expect(received).toEqual([{ id: 'term-1', body: 'not json at all' }])
    })

    it('POST /question answers 200 and skips the callback for an empty body', async () => {
      const { status } = await httpPost('/question?id=term-1', '')
      expect(status).toBe(200)
      expect(received).toHaveLength(0)
    })

    it('POST /question ignores sidebar terminals', async () => {
      const { status } = await httpPost('/question?id=sidebar-1', '{"hook_event_name":"Notification"}')
      expect(status).toBe(200)
      expect(received).toHaveLength(0)
    })

    it('GET /question/clear forwards the terminal id', async () => {
      const { status } = await httpGet('/question/clear?id=term-1')
      expect(status).toBe(200)
      expect(cleared).toEqual(['term-1'])
    })

    it('GET /question/clear ignores sidebar terminals', async () => {
      await httpGet('/question/clear?id=sidebar-1')
      expect(cleared).toHaveLength(0)
    })

    // A `claude` the agent ran itself inherits its terminal id: its hooks must not
    // report on the agent.
    describe('from a claude the agent started', () => {
      beforeEach(() => setReporterCheck((_id, pid) => pid === 100))
      afterEach(() => setReporterCheck(() => true))

      it('drops its reports, and listens to the agent\'s own and to one without a pid', async () => {
        await httpGet('/question/clear?id=term-1&pid=200')
        await httpPost('/question?id=term-1&pid=200', '{"a":1}')
        expect(cleared).toHaveLength(0)
        expect(received).toHaveLength(0)
        await httpGet('/question/clear?id=term-1&pid=100')
        await httpGet('/question/clear?id=term-2')
        expect(cleared).toEqual(['term-1', 'term-2'])
      })

      it('answers its ask with nothing, so it shows its own dialog', async () => {
        const ask = vi.fn(async () => '{"answer":1}')
        setAskCallback(ask)
        expect(await httpPost('/question/ask?id=term-1&pid=200', '{}')).toEqual({ status: 200, body: '' })
        expect(ask).not.toHaveBeenCalled()
      })
    })
  })
})

describe('parsePlanTickets', () => {
  const EPIC = 'https://github.com/o/r/issues/412'
  const STORY = 'https://github.com/o/r/issues/413'

  it('keeps a title and a parent only when they carry something', () => {
    expect(parsePlanTickets(JSON.stringify([
      { key: 'A', url: EPIC, kind: 'epic', title: '', parent_key: '' },
      { key: 'B', url: STORY, kind: 'story', title: null, parent_key: null },
    ]))).toEqual([
      { key: 'A', url: EPIC, kind: 'epic' },
      { key: 'B', url: STORY, kind: 'story' },
    ])
  })

  it('returns nothing for a payload that is not an array', () => {
    expect(parsePlanTickets('{"key":"A"}')).toEqual([])
  })

  it('drops a ticket whose url is not an http(s) link', () => {
    // This value is stored verbatim and later becomes an `href` on a page other
    // members of the organization open, so a scheme that executes instead of
    // navigating is refused at ingest — not left for the renderer to catch.
    expect(parsePlanTickets(JSON.stringify([
      { key: 'A', url: 'javascript:alert(1)', kind: 'epic' },
      { key: 'B', url: 'data:text/html,<script>alert(1)</script>', kind: 'story' },
      { key: 'C', url: 'file:///etc/passwd', kind: 'story' },
      { key: 'D', url: '/browse/PROJ-1', kind: 'story' },
      { key: 'E', url: '', kind: 'story' },
      { key: 'F', url: EPIC, kind: 'epic' },
    ]))).toEqual([{ key: 'F', url: EPIC, kind: 'epic' }])
  })

  it('is not fooled by case or leading whitespace in the scheme', () => {
    expect(parsePlanTickets(JSON.stringify([
      { key: 'A', url: ' JavaScript:alert(1)', kind: 'story' },
    ]))).toEqual([])
  })
})

describe('parsePlanProposed', () => {
  it('keeps a title and a kind, and drops anything else', () => {
    const raw = JSON.stringify([
      { title: ' Epic ', kind: 'epic', extra: 1 },
      { title: 'Story', kind: 'story' },
      { title: '', kind: 'story' },
      { title: 'Bug', kind: 'bug' },
      null,
    ])
    expect(parsePlanProposed(raw)).toEqual([
      { title: 'Epic', kind: 'epic' },
      { title: 'Story', kind: 'story' },
    ])
  })

  it('reads a non-array as nothing, and caps the list', () => {
    expect(parsePlanProposed('{}')).toEqual([])
    const many = JSON.stringify(Array.from({ length: 80 }, (_, i) => ({ title: `T${i}`, kind: 'story' })))
    expect(parsePlanProposed(many)).toHaveLength(50)
  })
})
