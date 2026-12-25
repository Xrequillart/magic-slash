import { describe, expect, it } from 'vitest'
import type { LaunchMode } from '../../types'
import { cycleToMode, modeOnScreen } from './permissionMode'

const noWait = async () => {}

/** A Claude Code whose Shift+Tab goes round `cycle`. */
function session(cycle: LaunchMode[], at = 0) {
  let index = at
  let presses = 0
  return {
    read: () => cycle[index] as LaunchMode | undefined,
    press: async () => { presses++; index = (index + 1) % cycle.length },
    presses: () => presses,
  }
}

describe('modeOnScreen', () => {
  it('reads each mode as Claude Code 2.1 prints it', () => {
    expect(modeOnScreen(['❯ ', '  ⏸ plan mode on (shift+tab to cycle) · ← for agents'])).toBe('plan')
    expect(modeOnScreen(['  ⏵⏵ auto mode on (shift+tab to cycle)'])).toBe('auto')
    expect(modeOnScreen(['  ⏸ manual mode on · ← for agents'])).toBe('default')
    expect(modeOnScreen(['  ⏵⏵ accept edits on (shift+tab to cycle)'])).toBe('acceptEdits')
    expect(modeOnScreen(['  ⏵⏵ bypass permissions on (shift+tab to cycle)', 'pwd:repo Opus'])).toBe('bypassPermissions')
  })

  it('takes no sentence for the mode line', () => {
    expect(modeOnScreen(['with plan mode on, Claude asks', '❯ "⏸ plan mode on"'])).toBeUndefined()
    expect(modeOnScreen([])).toBeUndefined()
  })

  it('takes the lowest line', () => {
    expect(modeOnScreen(['⏸ plan mode on', '⏵⏵ auto mode on'])).toBe('auto')
  })
})

describe('cycleToMode', () => {
  const cycle: LaunchMode[] = ['plan', 'auto', 'default', 'acceptEdits']

  it('stops on the mode wanted', async () => {
    const s = session(cycle)
    expect(await cycleToMode('acceptEdits', s.read, s.press, noWait)).toBe(true)
    expect(s.presses()).toBe(3)
  })

  it('presses nothing when already there', async () => {
    const s = session(cycle)
    expect(await cycleToMode('plan', s.read, s.press, noWait)).toBe(true)
    expect(s.presses()).toBe(0)
  })

  it('gives up after one turn, back on the mode it left', async () => {
    const s = session(['plan', 'default', 'acceptEdits'])
    expect(await cycleToMode('auto', s.read, s.press, noWait)).toBe(false)
    expect(s.read()).toBe('plan')
  })

  it('presses nothing while the screen names no mode', async () => {
    let presses = 0
    expect(await cycleToMode('plan', () => undefined, async () => { presses++ }, noWait)).toBe(false)
    expect(presses).toBe(0)
  })

  it('stops when a press changes nothing', async () => {
    let presses = 0
    expect(await cycleToMode('plan', () => 'auto', async () => { presses++ }, noWait)).toBe(false)
    expect(presses).toBe(1)
  })
})
