import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  collectToVerify,
  MAX_TO_VERIFY_COMMAND,
  MAX_TO_VERIFY_ITEMS,
  MAX_TO_VERIFY_KIND,
  MAX_TO_VERIFY_TEXT,
  mergeToVerify,
  readToVerifyFile,
  refreshedToVerify,
} from './to-verify-file'
import { MAX_MAGIC_LIST_BYTES } from './magic-list-file'

/**
 * The "to verify" list /magic:start leaves in `.magic/to-verify.json`. Real files in a
 * temp directory, because the rules are about the filesystem: a symlink, a size, bytes.
 */
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'magic-slash-to-verify-')))
const REPO = path.join(TMP, 'repo')
const REPO_B = path.join(TMP, 'repo-b')
const OUTSIDE = path.join(TMP, 'outside')

function writeList(repo: string, content: unknown) {
  fs.mkdirSync(path.join(repo, '.magic'), { recursive: true })
  fs.writeFileSync(
    path.join(repo, '.magic', 'to-verify.json'),
    typeof content === 'string' ? content : JSON.stringify(content),
  )
}

beforeEach(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
  fs.mkdirSync(REPO, { recursive: true })
  fs.mkdirSync(REPO_B, { recursive: true })
  fs.mkdirSync(OUTSIDE, { recursive: true })
})

afterAll(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
})

describe('readToVerifyFile', () => {
  it('reads a valid list', () => {
    writeList(REPO, [
      { text: 'The card renders in dark mode', kind: 'visual' },
      { text: 'The tick syncs to another Mac', kind: 'sync' },
    ])
    expect(readToVerifyFile(REPO)).toEqual([
      { text: 'The card renders in dark mode', kind: 'visual' },
      { text: 'The tick syncs to another Mac', kind: 'sync' },
    ])
  })

  it('reads an empty list as an empty array: the agent verified everything', () => {
    writeList(REPO, [])
    expect(readToVerifyFile(REPO)).toEqual([])
  })

  it('is null when the file is missing', () => {
    expect(readToVerifyFile(REPO)).toBeNull()
  })

  it('is null when the repository does not exist', () => {
    expect(readToVerifyFile(path.join(TMP, 'nowhere'))).toBeNull()
  })

  it('is null on invalid JSON', () => {
    writeList(REPO, '[{"text": "half')
    expect(readToVerifyFile(REPO)).toBeNull()
  })

  it('is null when the JSON is not an array', () => {
    writeList(REPO, { text: 'one item, not a list', kind: 'visual' })
    expect(readToVerifyFile(REPO)).toBeNull()
  })

  it('is null past the size ceiling', () => {
    writeList(REPO, `[${' '.repeat(MAX_MAGIC_LIST_BYTES)}]`)
    expect(readToVerifyFile(REPO)).toBeNull()
  })

  it('refuses a file symlinked out of .magic', () => {
    const secret = path.join(OUTSIDE, 'secret.json')
    fs.writeFileSync(secret, JSON.stringify([{ text: 'leaked', kind: '' }]))
    fs.mkdirSync(path.join(REPO, '.magic'))
    fs.symlinkSync(secret, path.join(REPO, '.magic', 'to-verify.json'))
    expect(readToVerifyFile(REPO)).toBeNull()
  })

  it('refuses a .magic directory symlinked elsewhere', () => {
    writeList(OUTSIDE, [{ text: 'leaked', kind: '' }])
    fs.symlinkSync(path.join(OUTSIDE, '.magic'), path.join(REPO, '.magic'))
    expect(readToVerifyFile(REPO)).toBeNull()
  })

  it('follows a symlinked repository path, whose list is its own', () => {
    writeList(REPO, [{ text: 'ok', kind: '' }])
    const link = path.join(TMP, 'repo-link')
    fs.symlinkSync(REPO, link)
    expect(readToVerifyFile(link)).toEqual([{ text: 'ok', kind: '' }])
  })

  it('drops entries without a non-empty text, trims, defaults kind and truncates', () => {
    writeList(REPO, [
      null,
      'a bare string',
      { kind: 'visual' },
      { text: 42 },
      { text: '   ' },
      { text: '  padded  ', kind: '  visual  ' },
      { text: 'no kind' },
      { text: 'numeric kind', kind: 3 },
      { text: 'x'.repeat(MAX_TO_VERIFY_TEXT + 50), kind: 'k'.repeat(MAX_TO_VERIFY_KIND + 50) },
    ])
    expect(readToVerifyFile(REPO)).toEqual([
      { text: 'padded', kind: 'visual' },
      { text: 'no kind', kind: '' },
      { text: 'numeric kind', kind: '' },
      { text: 'x'.repeat(MAX_TO_VERIFY_TEXT), kind: 'k'.repeat(MAX_TO_VERIFY_KIND) },
    ])
  })

  it('keeps a command when there is one, trimmed at its ends and truncated', () => {
    writeList(REPO, [
      { text: 'Count the rows', kind: 'Database', command: '\n  SELECT count(*)\n  FROM users;  \n' },
      { text: 'Blank command', command: '   ' },
      { text: 'Numeric command', command: 42 },
      { text: 'Long command', command: 'x'.repeat(MAX_TO_VERIFY_COMMAND + 10) },
    ])
    expect(readToVerifyFile(REPO)).toEqual([
      { text: 'Count the rows', kind: 'Database', command: 'SELECT count(*)\n  FROM users;' },
      { text: 'Blank command', kind: '' },
      { text: 'Numeric command', kind: '' },
      { text: 'Long command', kind: '', command: 'x'.repeat(MAX_TO_VERIFY_COMMAND) },
    ])
    expect(readToVerifyFile(REPO)?.[1]).not.toHaveProperty('command')
  })

  it(`keeps at most ${MAX_TO_VERIFY_ITEMS} items`, () => {
    writeList(REPO, Array.from({ length: MAX_TO_VERIFY_ITEMS + 5 }, (_, i) => ({ text: `item ${i}`, kind: '' })))
    const list = readToVerifyFile(REPO)
    expect(list).toHaveLength(MAX_TO_VERIFY_ITEMS)
    expect(list?.[0].text).toBe('item 0')
  })
})

describe('how to check a point', () => {
  it('is read, trimmed and capped, and left out when it says nothing', () => {
    writeList(REPO, [{ text: 'a', how: '  open it  ' }, { text: 'b', how: ' ' }, { text: 'c', how: 'x'.repeat(900) }, { text: 'd', how: 3 }])
    const list = readToVerifyFile(REPO)!
    expect(list[0].how).toBe('open it')
    expect(list[1]).not.toHaveProperty('how')
    expect(list[2].how).toHaveLength(500)
    expect(list[3]).not.toHaveProperty('how')
  })
})

describe('mergeToVerify', () => {
  it('keeps the tick of an item whose text is unchanged and starts new ones unticked', () => {
    const merged = mergeToVerify(
      [
        { text: 'kept', kind: 'visual', checked: true },
        { text: 'unticked', kind: '', checked: false },
        { text: 'gone', kind: '', checked: true },
      ],
      [
        { text: 'kept', kind: 'sync' },
        { text: 'unticked', kind: '' },
        { text: 'new', kind: 'account' },
      ],
    )
    expect(merged).toEqual([
      { text: 'kept', kind: 'sync', checked: true },
      { text: 'unticked', kind: '', checked: false },
      { text: 'new', kind: 'account', checked: false },
    ])
  })

  it('keeps a tick on the row it was given when one worktree repeats a sentence', () => {
    const merged = mergeToVerify(
      [
        { text: 'twin', kind: '', source: '/w', checked: false },
        { text: 'twin', kind: '', source: '/w', checked: true },
      ],
      [
        { text: 'twin', kind: '', source: '/w' },
        { text: 'twin', kind: '', source: '/w' },
      ],
    )
    expect(merged.map((item) => item.checked)).toEqual([false, true])
  })

  it('starts everything unticked when there was no previous list', () => {
    expect(mergeToVerify(undefined, [{ text: 'a', kind: '' }])).toEqual([{ text: 'a', kind: '', checked: false }])
  })
})

describe('a point the user reported as broken', () => {
  const broken = { text: 'a', kind: '', source: REPO, checked: false, problem: { text: 'blurry', state: 'fixing' as const } }

  it('keeps its problem when the list is sent again', () => {
    expect(mergeToVerify([broken], [{ text: 'a', kind: '', source: REPO }])[0].problem).toEqual(broken.problem)
  })

  it('comes back to test at the end of the turn, with or without a file', () => {
    expect(refreshedToVerify(undefined, [broken])?.[0].problem).toEqual({ text: 'blurry', state: 'retest' })
    writeList(REPO, [{ text: 'a', kind: '' }])
    const next = refreshedToVerify([REPO], [broken])!
    expect(next[0].problem?.state).toBe('retest')
    expect(refreshedToVerify([REPO], next)).toBeNull()
  })
})

describe('collectToVerify', () => {
  it('is null with no repositories', () => {
    expect(collectToVerify(undefined, undefined)).toBeNull()
    expect(collectToVerify([], [{ text: 'a', kind: '', checked: true }])).toBeNull()
  })

  it('is null when no repository has a usable file', () => {
    writeList(REPO_B, 'not json')
    expect(collectToVerify([REPO, REPO_B], undefined)).toBeNull()
  })

  it('is an empty array when the file holds an empty list', () => {
    writeList(REPO, [])
    expect(collectToVerify([REPO], [{ text: 'old', kind: '', checked: true }])).toEqual([])
  })

  it('concatenates every worktree in order, keeps ticks, and caps the total', () => {
    writeList(REPO, Array.from({ length: 15 }, (_, i) => ({ text: `front ${i}`, kind: 'visual' })))
    writeList(REPO_B, Array.from({ length: 15 }, (_, i) => ({ text: `back ${i}`, kind: 'sync' })))
    const list = collectToVerify([REPO, path.join(TMP, 'missing'), REPO_B], [
      { text: 'front 0', kind: 'visual', source: REPO, checked: true },
    ])
    expect(list).toHaveLength(MAX_TO_VERIFY_ITEMS)
    expect(list?.[0]).toEqual({ text: 'front 0', kind: 'visual', source: REPO, checked: true })
    expect(list?.[15]).toEqual({ text: 'back 0', kind: 'sync', source: REPO_B, checked: false })
    expect(list?.[MAX_TO_VERIFY_ITEMS - 1].text).toBe('back 4')
  })

  it('keeps a tick on its own worktree when two worktrees send the same text', () => {
    writeList(REPO, [{ text: 'Check the layout on a phone.', kind: 'visual' }])
    writeList(REPO_B, [{ text: 'Check the layout on a phone.', kind: 'visual' }])
    const first = collectToVerify([REPO, REPO_B], undefined) ?? []
    const ticked = first.map((item, i) => (i === 0 ? { ...item, checked: true } : item))
    const again = collectToVerify([REPO, REPO_B], ticked)
    expect(again?.map((item) => item.checked)).toEqual([true, false])
  })
})

describe('refreshedToVerify', () => {
  it('is the new list when the agent edited the file, ticks kept', () => {
    writeList(REPO, [{ text: 'a', kind: '' }, { text: 'b', kind: '' }])
    const held = collectToVerify([REPO], undefined)!.map((item) => (item.text === 'a' ? { ...item, checked: true } : item))
    writeList(REPO, [{ text: 'a', kind: '' }, { text: 'c', kind: '' }])
    const next = refreshedToVerify([REPO], held)
    expect(next?.map((item) => [item.text, item.checked])).toEqual([['a', true], ['c', false]])
  })

  it('is null when the file says what the card already holds', () => {
    writeList(REPO, [{ text: 'a', kind: '' }])
    const held = collectToVerify([REPO], undefined)!
    expect(refreshedToVerify([REPO], held)).toBeNull()
  })

  it('is null when there is no file to read', () => {
    expect(refreshedToVerify([REPO], [{ text: 'a', kind: '', checked: false }])).toBeNull()
  })
})
