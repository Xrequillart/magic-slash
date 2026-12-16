import { describe, expect, it } from 'vitest'
import { prefillDraft } from './chatPrefill'

describe('prefillDraft', () => {
  it('leaves a space to type after the command', () => {
    expect(prefillDraft('', '/magic:start')).toBe('/magic:start ')
  })
  it('swaps the command already there', () => {
    expect(prefillDraft('/magic:start ', '/magic:plan')).toBe('/magic:plan ')
  })
  it('keeps what was typed', () => {
    expect(prefillDraft('a dark theme', '/magic:plan')).toBe('/magic:plan a dark theme')
    expect(prefillDraft('/magic:start PROJ-1', '/magic:continue')).toBe('/magic:continue PROJ-1')
  })
})
