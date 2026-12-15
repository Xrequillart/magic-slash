import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { showToast, storeState } = vi.hoisted(() => ({
  showToast: vi.fn(),
  storeState: {
    activeTerminalId: null as string | null,
    terminals: [] as { id: string }[],
  },
}))

// The real modules pull React and zustand, which the root suite does not have.
vi.mock('../Toast', () => ({ showToast }))
vi.mock('../../store', () => ({ useStore: { getState: () => storeState } }))

import { runSkill } from './runSkill'

const AGENT = 'claude-1'
const t = ((key: string, params?: Record<string, unknown>) => `${key}:${params?.skill ?? ''}`) as never

function stubApi({ submit = true, wakeThrows = false } = {}) {
  const calls: string[] = []
  const terminal = {
    wake: vi.fn(async (id: string) => {
      calls.push(`wake:${id}`)
      if (wakeThrows) throw new Error('gone')
      return false
    }),
    submit: vi.fn(async (id: string, data: string) => {
      calls.push(`submit:${id}:${data}`)
      return submit
    }),
  }
  const prWatcher = { sendCommand: vi.fn() }
  vi.stubGlobal('window', { electronAPI: { terminal, prWatcher } })
  return { terminal, prWatcher, calls }
}

describe('runSkill', () => {
  beforeEach(() => {
    showToast.mockReset()
    storeState.activeTerminalId = null
    storeState.terminals = [{ id: AGENT }]
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('wakes the agent, then submits the skill into its terminal', async () => {
    const { calls, prWatcher } = stubApi()
    await expect(runSkill(AGENT, '/magic:commit', t)).resolves.toBe(true)
    expect(calls).toEqual([`wake:${AGENT}`, `submit:${AGENT}:/magic:commit`])
    expect(prWatcher.sendCommand).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('toasts when the submit does not reach a terminal', async () => {
    stubApi({ submit: false })
    await expect(runSkill(AGENT, '/magic:pr', t)).resolves.toBe(false)
    expect(showToast).toHaveBeenCalledWith('agentInfo.stage.runFailed:/magic:pr', 'error')
  })

  it('toasts when the IPC throws', async () => {
    const { terminal } = stubApi({ wakeThrows: true })
    await expect(runSkill(AGENT, '/magic:done', t)).resolves.toBe(false)
    expect(terminal.submit).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalledWith('agentInfo.stage.runFailed:/magic:done', 'error')
  })

  it('never falls back to the selection when the named agent is gone', async () => {
    const { terminal } = stubApi()
    storeState.terminals = [{ id: 'claude-2' }]
    storeState.activeTerminalId = 'claude-2'
    await expect(runSkill(AGENT, '/magic:resolve', t)).resolves.toBe(false)
    expect(terminal.wake).not.toHaveBeenCalled()
    expect(terminal.submit).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalledWith('agentInfo.stage.runFailed:/magic:resolve', 'error')
  })

  it('types a prompt the same way, naming it by its label when it fails', async () => {
    const prompt = 'CI is failing on pull request #418 (Lint). Fix it and push.'
    const { calls } = stubApi()
    await expect(runSkill(AGENT, prompt, t, 'Fix the CI')).resolves.toBe(true)
    expect(calls).toEqual([`wake:${AGENT}`, `submit:${AGENT}:${prompt}`])

    stubApi({ submit: false })
    await expect(runSkill(AGENT, prompt, t, 'Fix the CI')).resolves.toBe(false)
    expect(showToast).toHaveBeenCalledWith('agentInfo.stage.runFailed:Fix the CI', 'error')
  })
})
