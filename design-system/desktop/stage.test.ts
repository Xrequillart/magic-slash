import { describe, expect, it } from 'vitest'
import {
  STAGE_IDS,
  STAGE_TOTAL,
  nextStageIndex,
  remainingAfterNext,
  stageIndex,
  stageSegments,
} from './stage'

const kinds = (segments: ReturnType<typeof stageSegments>) =>
  segments.map((s) => (s.kind === 'current' ? `current:${s.tone}` : s.kind))

describe('stage ids', () => {
  it('has eight steps, prep first and done last', () => {
    expect(STAGE_TOTAL).toBe(8)
    expect(stageIndex('prep')).toBe(1)
    expect(stageIndex('code')).toBe(3)
    expect(stageIndex('merged')).toBe(7)
    expect(stageIndex('done')).toBe(8)
    expect(STAGE_IDS.map(stageIndex)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
})

describe('stageSegments', () => {
  it('draws the steps behind as done, the current one in its tone, the rest as future', () => {
    expect(kinds(stageSegments({ index: 3 }))).toEqual([
      'done',
      'done',
      'current:accent',
      'future',
      'future',
      'future',
      'future',
      'future',
    ])
  })

  it('colours the current segment in the given tone', () => {
    expect(kinds(stageSegments({ index: 5, tone: 'danger' }))[4]).toBe('current:danger')
    expect(kinds(stageSegments({ index: 7, tone: 'merged' }))[6]).toBe('current:merged')
  })

  it('draws the first step with nothing behind it', () => {
    expect(kinds(stageSegments({ index: 1 }))).toEqual(['current:accent', ...Array(7).fill('future')])
  })

  it('draws every segment done when there is no current step', () => {
    expect(kinds(stageSegments({}))).toEqual(Array(8).fill('done'))
  })

  it('clamps an index out of range rather than drawing nothing', () => {
    expect(kinds(stageSegments({ index: 12 }))).toEqual(Array(8).fill('done'))
    expect(kinds(stageSegments({ index: 0 }))[0]).toBe('current:accent')
  })

  it('follows the total it is given', () => {
    expect(stageSegments({ total: 3, index: 2 })).toHaveLength(3)
  })
})

describe('next and remaining', () => {
  it('names the step after the current one, and nothing after the last', () => {
    expect(nextStageIndex(3)).toBe(4)
    expect(nextStageIndex(7)).toBe(8)
    expect(nextStageIndex(8)).toBeUndefined()
  })

  it('counts the steps that follow the one the chip names', () => {
    // The boards: Prep +6, Code +4, Commit +3, PR +2, Review +1, Merged nothing.
    expect(remainingAfterNext(1)).toBe(6)
    expect(remainingAfterNext(3)).toBe(4)
    expect(remainingAfterNext(4)).toBe(3)
    expect(remainingAfterNext(5)).toBe(2)
    expect(remainingAfterNext(6)).toBe(1)
    expect(remainingAfterNext(7)).toBe(0)
    expect(remainingAfterNext(8)).toBe(0)
  })
})
