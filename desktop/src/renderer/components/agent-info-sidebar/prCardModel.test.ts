import { describe, it, expect } from 'vitest'
import {
  checkTiming,
  checksProgress,
  ciSummary,
  conflictState,
  diffFigure,
  hasLiveCheck,
  hasWatcherSnapshot,
  headerPill,
  prMetaParts,
  previewLink,
  showsStaleNote,
  staleNoteReadAt,
  threadPlace,
  unresolvedFigures,
} from './prCardModel'
import { THREADS_READ_CAP, type PRCheck } from '../../../types'

describe('checksProgress', () => {
  const list: PRCheck[] = [
    { name: 'lint', state: 'passed' },
    { name: 'test', state: 'running' },
    { name: 'build', state: 'failed' },
  ]

  it('reads the summary when there is one, since the list is capped', () => {
    expect(checksProgress({ total: 30, passed: 20, failed: 1, running: 4, skipped: 5 }, list)).toEqual({
      done: 26,
      total: 30,
      running: 4,
      failed: 1,
    })
  })

  it('counts the list when there is no summary', () => {
    expect(checksProgress(undefined, list)).toEqual({ done: 2, total: 3, running: 1, failed: 1 })
    expect(checksProgress(undefined, [])).toEqual({ done: 0, total: 0, running: 0, failed: 0 })
  })
})

describe('ciSummary', () => {
  it('puts a failure ahead of a run still going', () => {
    expect(ciSummary({ done: 2, total: 3, running: 1, failed: 1 })).toBe('failing')
    expect(ciSummary({ done: 2, total: 3, running: 1, failed: 0 })).toBe('running')
    expect(ciSummary({ done: 3, total: 3, running: 0, failed: 0 })).toBe('passing')
    expect(ciSummary({ done: 0, total: 0, running: 0, failed: 0 })).toBe('none')
  })
})

describe('headerPill', () => {
  it('says nothing on an open PR whose reviewers are listed', () => {
    expect(headerPill('open', undefined, false)).toBe('none')
    expect(headerPill('open', 'changes-requested', true)).toBe('none')
    expect(headerPill('open', 'approved', true)).toBe('none')
  })

  it('keeps the state of a draft, merged or closed PR', () => {
    expect(headerPill('draft', 'approved', true)).toBe('state')
    expect(headerPill('merged', 'approved', false)).toBe('state')
    expect(headerPill('closed', 'changes-requested', false)).toBe('state')
  })

  it('falls back on the aggregated verdict when no reviewer is listed', () => {
    expect(headerPill('open', 'approved', false)).toBe('verdict')
    expect(headerPill(undefined, 'commented', false)).toBe('verdict')
    expect(headerPill(undefined, 'pending', false)).toBe('none')
  })
})

describe('hasLiveCheck', () => {
  it('ticks only while something runs or waits', () => {
    expect(hasLiveCheck([{ name: 'a', state: 'passed' }])).toBe(false)
    expect(hasLiveCheck([{ name: 'a', state: 'running', queued: true }])).toBe(true)
    expect(hasLiveCheck([])).toBe(false)
  })
})

describe('checkTiming', () => {
  const now = Date.parse('2026-12-14T10:05:00Z')

  it('measures a finished run between its two stamps', () => {
    expect(
      checkTiming(
        { name: 'lint', state: 'passed', startedAt: '2026-12-14T10:00:00Z', completedAt: '2026-12-14T10:00:48Z' },
        now,
      ),
    ).toEqual({ queued: false, time: '0:48' })
  })

  it('measures a running check up to now', () => {
    expect(checkTiming({ name: 'test', state: 'running', startedAt: '2026-12-14T10:03:48Z' }, now)).toEqual({
      queued: false,
      time: '1:12',
    })
  })

  it('counts the waiting time of a queued check', () => {
    expect(
      checkTiming({ name: 'mac', state: 'running', queued: true, startedAt: '2026-12-14T10:00:50Z' }, now),
    ).toEqual({ queued: true, time: '4:10' })
  })

  it('gives no time it cannot stand behind', () => {
    expect(checkTiming({ name: 'status', state: 'passed' }, now)).toEqual({ queued: false, time: undefined })
    expect(checkTiming({ name: 'x', state: 'passed', queued: true }, now).queued).toBe(false)
  })
})

describe('diffFigure', () => {
  it('writes both halves', () => {
    expect(diffFigure({ additions: 214, deletions: 51, changedFiles: 9 })).toBe('+214 -51')
    expect(diffFigure({ additions: 3, deletions: 0, changedFiles: 1 })).toBe('+3 -0')
  })
})

describe('conflictState', () => {
  it('never reads an unknown mergeability as a conflict', () => {
    expect(conflictState(true)).toBe('none')
    expect(conflictState(false)).toBe('conflict')
    expect(conflictState(undefined)).toBe('unknown')
  })
})

describe('previewLink', () => {
  it('links a ready deployment only when it published a URL', () => {
    expect(previewLink({ state: 'ready', url: 'https://x.vercel.app' })).toEqual({ state: 'ready', url: 'https://x.vercel.app' })
    expect(previewLink({ state: 'ready' })).toBeUndefined()
  })

  it('says a deployment is under way, with or without a URL', () => {
    expect(previewLink({ state: 'deploying' })).toEqual({ state: 'deploying' })
    expect(previewLink({ state: 'deploying', url: 'https://x' })).toEqual({ state: 'deploying', url: 'https://x' })
  })

  it('never links a failed deployment', () => {
    expect(previewLink({ state: 'failed', url: 'https://x' })).toEqual({ state: 'failed' })
    expect(previewLink(undefined)).toBeUndefined()
  })
})

describe('threadPlace', () => {
  it('puts the file and line first and the folder after', () => {
    expect(threadPlace('desktop/src/main/watcher.ts', 184)).toEqual({
      file: 'watcher.ts:184',
      dir: 'desktop/src/main',
      full: 'desktop/src/main/watcher.ts:184',
    })
  })

  it('copes with a file-level comment at the root', () => {
    expect(threadPlace('README.md', undefined)).toEqual({ file: 'README.md', dir: undefined, full: 'README.md' })
  })
})

describe('prMetaParts', () => {
  const words = {
    byAuthor: (author: string) => `by ${author}`,
    files: (count: number) => `${count} files`,
  }
  const input = { prNumber: '418', author: 'alice', changedFiles: 9 }

  it('gives the number and the file count', () => {
    expect(prMetaParts({ ...input, authoredByViewer: true }, words)).toEqual(['#418', '9 files'])
  })

  it('names the author only when someone else is known to have opened the PR', () => {
    expect(prMetaParts({ ...input, authoredByViewer: false }, words)).toEqual(['#418', 'by alice', '9 files'])
    expect(prMetaParts(input, words)).toEqual(['#418', '9 files'])
  })

  it('drops every part it does not know', () => {
    expect(prMetaParts({}, words)).toEqual([])
    expect(prMetaParts({ prNumber: '7' }, words)).toEqual(['#7'])
    // Zero files is still an answer.
    expect(prMetaParts({ changedFiles: 0 }, words)).toEqual(['0 files'])
  })
})

describe('unresolvedFigures', () => {
  it('prints the count as is below the read cap', () => {
    expect(unresolvedFigures(3, 3)).toEqual({ total: '3', one: false })
    expect(unresolvedFigures(1, 1)).toEqual({ total: '1', one: true })
    expect(unresolvedFigures(25, 20)).toEqual({ total: '25', one: false, hidden: 5 })
  })

  it('says "50+" once the count reaches what the watcher reads', () => {
    expect(THREADS_READ_CAP).toBe(50)
    expect(unresolvedFigures(50, 20)).toEqual({ total: '50+', one: false, hidden: 30 })
    expect(unresolvedFigures(49, 20).total).toBe('49')
    expect(unresolvedFigures(3, 3, false, 3)).toEqual({ total: '3+', one: false })
  })

  it('says "N+" whenever GitHub has older threads than the ones read', () => {
    expect(unresolvedFigures(3, 3, true)).toEqual({ total: '3+', one: false })
    expect(unresolvedFigures(1, 1, true)).toEqual({ total: '1+', one: false })
    // None among the newest is not none at all.
    expect(unresolvedFigures(0, 0, true)).toEqual({ total: '0+', one: false })
  })
})

describe('showsStaleNote', () => {
  it('shows when the read failed over a snapshot with data', () => {
    expect(showsStaleNote({ prWatchError: 'network', prLastCheckedAt: 1_000, prState: 'open' })).toBe(true)
    expect(showsStaleNote({ prWatchError: 'network', prReviewUpdatedAt: 1_000, prTitle: 'feat: x' })).toBe(true)
  })

  it('stays hidden while the reads succeed', () => {
    expect(showsStaleNote(undefined)).toBe(false)
    expect(showsStaleNote({ prLastCheckedAt: 1_000, prState: 'open' })).toBe(false)
  })

  it('stays hidden when the failure is all the card holds', () => {
    expect(showsStaleNote({ prWatchError: 'forbidden', prLastCheckedAt: 1_000 })).toBe(false)
    expect(showsStaleNote({ prUrl: 'https://github.com/a/b/pull/1', prWatchError: 'forbidden' })).toBe(false)
    // The success stamp dates data; it is not data.
    expect(showsStaleNote({ prWatchError: 'forbidden', prLastCheckedAt: 2_000, prLastSuccessAt: 1_000 })).toBe(false)
  })

  it('shows, undated, with nothing to date the data by', () => {
    expect(showsStaleNote({ prWatchError: 'network', prState: 'open' })).toBe(true)
    expect(staleNoteReadAt({ prWatchError: 'network', prState: 'open' })).toBeUndefined()
  })
})

describe('staleNoteReadAt', () => {
  it('dates the data by the last successful read, not by the failed one', () => {
    // A failed read at 9 000 stamped `prLastCheckedAt`; the data is from 1 000.
    expect(staleNoteReadAt({ prWatchError: 'network', prLastCheckedAt: 9_000, prLastSuccessAt: 1_000, prState: 'open' })).toBe(1_000)
  })

  it('has no date on a row that never recorded a successful read', () => {
    expect(staleNoteReadAt({ prWatchError: 'network', prLastCheckedAt: 9_000, prReviewUpdatedAt: 500, prState: 'open' })).toBeUndefined()
    expect(staleNoteReadAt(undefined)).toBeUndefined()
  })
})

describe('hasWatcherSnapshot', () => {
  it('is false on a card built from the URL alone', () => {
    expect(hasWatcherSnapshot(undefined)).toBe(false)
    expect(hasWatcherSnapshot({ prUrl: 'https://github.com/a/b/pull/1' })).toBe(false)
  })

  it('is true once any watcher field is there, the new author fields included', () => {
    expect(hasWatcherSnapshot({ prWatchError: 'network' })).toBe(true)
    expect(hasWatcherSnapshot({ prAuthor: 'alice' })).toBe(true)
    expect(hasWatcherSnapshot({ prAuthoredByViewer: false })).toBe(true)
    expect(hasWatcherSnapshot({ prLastSuccessAt: 1_000 })).toBe(true)
    expect(hasWatcherSnapshot({ prUnresolvedThreadCountIncomplete: true })).toBe(true)
  })
})
