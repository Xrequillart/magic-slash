import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { MAX_TO_REVIEW_ITEMS, readToReviewFile, refreshedToReview } from './to-review-file'

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'magic-slash-to-review-')))
const A = path.join(TMP, 'a')
const B = path.join(TMP, 'b')

function writeList(repo: string, content: unknown) {
  fs.mkdirSync(path.join(repo, '.magic'), { recursive: true })
  fs.writeFileSync(path.join(repo, '.magic', 'to-review.json'), JSON.stringify(content))
}

beforeEach(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
  fs.mkdirSync(A, { recursive: true })
  fs.mkdirSync(B, { recursive: true })
})
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }))

describe('readToReviewFile', () => {
  it('keeps what an entry says and drops the rest', () => {
    writeList(A, [
      { text: ' one ', kind: 'fragile', why: ' because ', file: 'src/a.ts', line: 12, code: 'x()', extra: 1 },
      { text: 'two', kind: 'whatever', why: '', line: 3 },
      { text: '' }, null, 'no',
    ])
    expect(readToReviewFile(A)).toEqual([
      { text: 'one', kind: 'fragile', why: 'because', file: 'src/a.ts', line: 12, code: 'x()' },
      { text: 'two', kind: 'choice' },
    ])
  })

  it('refuses a path that leaves the worktree, and a line that is not one', () => {
    writeList(A, ['/etc/passwd', '../b/x.ts', 'src/../../x.ts', '.', 'src/ok.ts'].map((file) => ({ text: file, file, line: -1 })))
    expect(readToReviewFile(A)!.map((entry) => entry.file)).toEqual([undefined, undefined, undefined, undefined, 'src/ok.ts'])
    expect(readToReviewFile(A)![4]).not.toHaveProperty('line')
  })
})

describe('refreshedToReview', () => {
  it('puts the fragile points of every worktree first, in the order given', () => {
    writeList(A, [{ text: 'c1', kind: 'choice' }, { text: 'f1', kind: 'fragile' }])
    writeList(B, [{ text: 'f2', kind: 'fragile' }, { text: 'c2', kind: 'choice' }])
    expect(refreshedToReview([A, B], undefined)!.map((item) => item.text)).toEqual(['f1', 'f2', 'c1', 'c2'])
  })

  it('keeps what was seen, and is null when nothing moved', () => {
    writeList(A, [{ text: 'a', kind: 'choice' }])
    const held = refreshedToReview([A], undefined)!.map((item) => ({ ...item, seen: true }))
    expect(refreshedToReview([A], held)).toBeNull()
    writeList(A, [{ text: 'a', kind: 'choice' }, { text: 'b', kind: 'fragile' }])
    expect(refreshedToReview([A], held)!.map((item) => [item.text, item.seen])).toEqual([['b', false], ['a', true]])
  })

  it('caps after sorting, clears on an empty list, and is null without a file', () => {
    writeList(A, [...Array.from({ length: MAX_TO_REVIEW_ITEMS }, (_, i) => ({ text: `c${i}` })), { text: 'f', kind: 'fragile' }])
    const list = refreshedToReview([A], undefined)!
    expect(list).toHaveLength(MAX_TO_REVIEW_ITEMS)
    expect(list[0].text).toBe('f')
    writeList(A, [])
    expect(refreshedToReview([A], list)).toEqual([])
    expect(refreshedToReview([B], list)).toBeNull()
  })
})
