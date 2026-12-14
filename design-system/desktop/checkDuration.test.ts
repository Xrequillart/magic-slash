import { describe, expect, it } from 'vitest'
import { checkDurationLabel, formatCheckDuration } from './checkDuration'

describe('formatCheckDuration', () => {
  it('prints minutes and two-digit seconds under an hour', () => {
    expect(formatCheckDuration(0, 0)).toBe('0:00')
    expect(formatCheckDuration(0, 48_000)).toBe('0:48')
    expect(formatCheckDuration(0, 72_000)).toBe('1:12')
    expect(formatCheckDuration(0, 250_000)).toBe('4:10')
    expect(formatCheckDuration(0, 3_599_000)).toBe('59:59')
  })

  it('grows an hour field from an hour up', () => {
    expect(formatCheckDuration(0, 3_600_000)).toBe('1:00:00')
    expect(formatCheckDuration(0, 3_725_000)).toBe('1:02:05')
    expect(formatCheckDuration(0, 36_000_000 + 61_000)).toBe('10:01:01')
  })

  it('rounds down to the whole second', () => {
    expect(formatCheckDuration(0, 59_999)).toBe('0:59')
    expect(formatCheckDuration(1_000, 1_999)).toBe('0:00')
  })

  it('draws a backwards or unreadable span as zero', () => {
    expect(formatCheckDuration(5_000, 2_000)).toBe('0:00')
    expect(formatCheckDuration(Number.NaN, 2_000)).toBe('0:00')
  })
})

describe('checkDurationLabel', () => {
  const start = '2026-12-14T10:00:00Z'
  const startMs = Date.parse(start)

  it('measures a finished check from start to completion', () => {
    expect(checkDurationLabel(start, '2026-12-14T10:01:12Z', startMs + 999_000)).toBe('1:12')
  })

  it('measures a running or queued check up to now', () => {
    expect(checkDurationLabel(start, undefined, startMs + 250_000)).toBe('4:10')
  })

  it('answers nothing without a start', () => {
    expect(checkDurationLabel(undefined, '2026-12-14T10:01:12Z', startMs)).toBeUndefined()
    expect(checkDurationLabel('', undefined, startMs)).toBeUndefined()
    expect(checkDurationLabel('not a date', undefined, startMs)).toBeUndefined()
  })

  it('answers nothing when the end comes before the start', () => {
    expect(checkDurationLabel(start, '2026-12-14T09:59:00Z', startMs)).toBeUndefined()
    expect(checkDurationLabel(start, undefined, startMs - 1_000)).toBeUndefined()
  })

  it('answers nothing for an unreadable end', () => {
    expect(checkDurationLabel(start, 'garbage', startMs)).toBeUndefined()
  })
})
