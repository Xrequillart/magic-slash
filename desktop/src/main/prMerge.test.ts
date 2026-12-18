import { describe, it, expect } from 'vitest'
import { pickMergeMethod } from './prMerge'

describe('pickMergeMethod', () => {
  it('follows GitHub’s default order: a merge commit, then a squash, then a rebase', () => {
    expect(pickMergeMethod({ merge: true, squash: true, rebase: true })).toBe('merge')
    expect(pickMergeMethod({ merge: false, squash: true, rebase: true })).toBe('squash')
    expect(pickMergeMethod({ rebase: true })).toBe('rebase')
    expect(pickMergeMethod({})).toBeUndefined()
  })
})
