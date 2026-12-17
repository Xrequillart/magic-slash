import { describe, it, expect } from 'vitest'
import {
  buildFixCommand,
  excerptLines,
  isBlocking,
  shouldShowSection,
  splitThreads,
  threadLocation,
  threadTab,
} from './reviewCommentsModel'
import type { PRComment, PRReviewThread } from '../../../types'

function comment(overrides: Partial<PRComment> = {}): PRComment {
  return {
    id: 'c1',
    kind: 'inline',
    author: 'alice',
    body: 'Please rename this.',
    createdAt: '2026-12-01T10:00:00Z',
    url: 'https://github.com/o/r/pull/1#discussion_r1',
    ...overrides,
  }
}

function thread(overrides: Partial<PRReviewThread> = {}): PRReviewThread {
  return {
    id: 'PRRT_abc',
    kind: 'inline',
    root: comment(),
    replies: [],
    replyCount: 0,
    state: 'open',
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  }
}

describe('threadTab', () => {
  it('lists an open inline thread as to handle', () => {
    expect(threadTab(thread())).toBe('toHandle')
  })

  it('lists only a resolved inline thread as resolved', () => {
    expect(threadTab(thread({ state: 'resolved' }))).toBe('resolved')
  })

  it('keeps an outdated inline thread to handle, since GitHub still has it open', () => {
    expect(threadTab(thread({ state: 'outdated' }))).toBe('toHandle')
  })

  it('lists conversation comments and review summaries with a body as general', () => {
    expect(threadTab(thread({ id: 'IC_1', kind: 'conversation', root: comment({ kind: 'conversation' }) }))).toBe('general')
    expect(threadTab(thread({ id: 'PRR_1', kind: 'review', root: comment({ kind: 'review' }) }))).toBe('general')
  })

  it('drops a review summary with no body', () => {
    expect(threadTab(thread({ id: 'PRR_1', kind: 'review', root: comment({ kind: 'review', body: '  ' }) }))).toBeNull()
  })
})

describe('splitThreads', () => {
  it('sorts the threads into the three tabs, keeping their order', () => {
    const threads = [
      thread({ id: 'PRRT_1' }),
      thread({ id: 'PRRT_2', state: 'resolved' }),
      thread({ id: 'PRRT_3' }),
      thread({ id: 'IC_1', kind: 'conversation', root: comment({ kind: 'conversation' }) }),
    ]
    const split = splitThreads(threads)
    expect(split.toHandle.map((t) => t.id)).toEqual(['PRRT_1', 'PRRT_3'])
    expect(split.resolved.map((t) => t.id)).toEqual(['PRRT_2'])
    expect(split.general.map((t) => t.id)).toEqual(['IC_1'])
  })
})

describe('splitThreads, general tab', () => {
  it('lists the general comments newest first', () => {
    const general = (id: string, createdAt: string) => thread({ id, kind: 'conversation', root: comment({ kind: 'conversation', createdAt }) })
    const split = splitThreads([
      general('IC_old', '2026-12-01T09:00:00Z'),
      general('IC_new', '2026-12-03T09:00:00Z'),
      general('IC_mid', '2026-12-02T09:00:00Z'),
    ])
    expect(split.general.map((t) => t.id)).toEqual(['IC_new', 'IC_mid', 'IC_old'])
  })
})

describe('shouldShowSection', () => {
  it('shows on the steps that show the pull request, with at least one thread', () => {
    expect(shouldShowSection('review', [thread()])).toBe(true)
    expect(shouldShowSection('review', [thread({ state: 'resolved' })])).toBe(true)
    expect(shouldShowSection('pr', [thread()])).toBe(true)
    expect(shouldShowSection('commit', [thread()])).toBe(false)
    expect(shouldShowSection('merged', [thread()])).toBe(false)
  })

  it('hides while nothing is read, and when there is nothing to list', () => {
    expect(shouldShowSection('review', null)).toBe(false)
    expect(shouldShowSection('review', [])).toBe(false)
    expect(
      shouldShowSection('review', [thread({ id: 'PRR_1', kind: 'review', root: comment({ kind: 'review', body: '' }) })]),
    ).toBe(false)
  })
})

describe('excerptLines', () => {
  const hunk = [
    '@@ -10,6 +10,7 @@ function x() {',
    ' const a = 1',
    ' const b = 2',
    '-const c = 3',
    '+const c = 4',
    '+const d = 5',
    ' const e = 6',
    ' return a',
  ].join('\n')

  it('is undefined with no hunk or an unparsable one', () => {
    expect(excerptLines({})).toBeUndefined()
    expect(excerptLines({ diffHunk: 'not a hunk' })).toBeUndefined()
  })

  it('ends on the commented line, marks it, and keeps at most five lines', () => {
    const lines = excerptLines({ diffHunk: hunk, originalLine: 13 })!
    expect(lines).toHaveLength(5)
    expect(lines[lines.length - 1]).toEqual({ text: 'const d = 5', kind: 'add', number: 13, commented: true })
    expect(lines[0]).toEqual({ text: 'const a = 1', kind: 'context', number: 10 })
    // The removed line has no number in the file after the change.
    expect(lines[2]).toEqual({ text: 'const c = 3', kind: 'del' })
  })

  it('marks every line of a multi-line range', () => {
    const lines = excerptLines({ diffHunk: hunk, originalStartLine: 12, originalLine: 13 })!
    expect(lines.filter((line) => line.commented).map((line) => line.number)).toEqual([12, 13])
  })

  it('matches a LEFT comment against the old numbering', () => {
    const lines = excerptLines({ diffHunk: hunk, originalLine: 12, diffSide: 'LEFT' })!
    expect(lines[lines.length - 1]).toEqual({ text: 'const c = 3', kind: 'del', commented: true })
  })

  it('falls back to the tail when the range cannot be placed', () => {
    const lines = excerptLines({ diffHunk: hunk })!
    expect(lines).toHaveLength(5)
    expect(lines[lines.length - 1].text).toBe('return a')
    expect(lines.some((line) => line.commented)).toBe(false)
  })
})

describe('threadLocation', () => {
  it('is the basename and the line, with the full path as title', () => {
    expect(threadLocation({ path: 'src/a/TestChecklist.tsx', line: 42 })).toEqual({
      label: 'TestChecklist.tsx:42',
      title: 'src/a/TestChecklist.tsx',
    })
    expect(threadLocation({ path: 'README.md' })).toEqual({ label: 'README.md', title: 'README.md' })
    expect(threadLocation({})).toBeUndefined()
  })
})

describe('isBlocking', () => {
  it('is true only when the thread came with a review asking for changes', () => {
    expect(isBlocking(thread({ root: comment({ reviewState: 'CHANGES_REQUESTED' }) }))).toBe(true)
    expect(isBlocking(thread({ root: comment({ reviewState: 'COMMENTED' }) }))).toBe(false)
    expect(isBlocking(thread())).toBe(false)
  })
})

describe('buildFixCommand', () => {
  it('builds /magic:resolve for a review thread id', () => {
    expect(buildFixCommand('PRRT_kwDOabc-123_x')).toBe('/magic:resolve PRRT_kwDOabc-123_x')
  })

  it('refuses anything else', () => {
    expect(buildFixCommand('IC_kwDO1')).toBeNull()
    expect(buildFixCommand('PRRT_')).toBeNull()
    expect(buildFixCommand('PRRT_abc; rm -rf /')).toBeNull()
    expect(buildFixCommand('PRRT_abc\n/magic:done')).toBeNull()
    expect(buildFixCommand('')).toBeNull()
  })
})
