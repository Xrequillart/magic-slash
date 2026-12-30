import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { TerminalMetadata } from '../../types'

// Reaches `electron` through the session store, which the CI's test job does not install.
vi.mock('./pending-archives', () => ({ pendingArchiveIds: () => [] }))

import { mergeMetadata } from '../config/agents'
import {
  MAX_REVIEW_BYTES,
  MAX_REVIEW_COMMENTS,
  MAX_REVIEW_COMMENT_URL,
  MAX_REVIEW_DESCRIPTION,
  MAX_REVIEW_REQUIREMENTS,
  MAX_REVIEW_STATUS,
  MAX_REVIEW_TEXT,
  readReviewFile,
  reviewFileName,
  reviewSheetUpdate,
} from './review-file'

/** Real files in a temp directory, because the rules are about the filesystem. */
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'magic-slash-review-')))
const CONFIG = path.join(TMP, 'config')
const FILE = path.join(CONFIG, 'reviews', 'acme__api__527.json')
const PR = 'https://github.com/acme/api/pull/527'

const TICKET = {
  id: 'PAY-88',
  title: 'Retry a card payment once',
  description: 'A network cut retries on its own.',
  status: 'In Review',
  url: 'https://acme.atlassian.net/browse/PAY-88',
}
const sheet = (over: Record<string, unknown> = {}) => ({
  version: 1,
  source: 'ticket',
  ticket: TICKET,
  requirements: [{ text: 'One retry, never on a bank refusal' }],
  ...over,
})

function write(content: unknown) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
  fs.writeFileSync(FILE, typeof content === 'string' ? content : JSON.stringify(content))
}
const read = () => readReviewFile(PR, CONFIG)

beforeEach(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
  fs.mkdirSync(CONFIG, { recursive: true })
})

afterAll(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
})

describe('reviewFileName', () => {
  it('is derived from the PR, and only from a GitHub PR', () => {
    expect(reviewFileName(PR)).toBe('acme__api__527.json')
    expect(reviewFileName('https://github.com/acme_corp/api.js/pull/1')).toBe('acme_corp__api.js__1.json')
    for (const url of ['', 'https://github.com/acme/api', 'https://evil.test/acme/api/pull/1', 'https://github.com/a%2F/b\\c/pull/1']) {
      expect(reviewFileName(url), url).toBeNull()
    }
  })
})

describe('readReviewFile', () => {
  it('reads the ticket and the requirements before any verdict', () => {
    write(sheet())
    expect(read()).toEqual({
      source: 'ticket',
      ticket: TICKET,
      requirements: [{ text: 'One retry, never on a bank refusal' }],
    })
  })

  it('reads the verdicts and their details, and drops the ones it does not know', () => {
    write(sheet({
      requirements: [
        { text: 'a', verdict: 'implemented', detail: ' logger.ts:8 ' },
        { text: 'b', verdict: 'partly', detail: '' },
        { text: 'c', verdict: 'maybe', detail: 'orphan' },
      ],
    }))
    expect(read()?.requirements).toEqual([
      { text: 'a', verdict: 'implemented', detail: 'logger.ts:8' },
      { text: 'b', verdict: 'partly' },
      { text: 'c' },
    ])
  })

  it('takes an empty list for an answer, and needs no ticket', () => {
    write(sheet({ source: 'pr', ticket: undefined, requirements: [] }))
    expect(read()).toEqual({ source: 'pr', requirements: [] })
  })

  it('ignores the keys of a later version of the file', () => {
    write(sheet({ comments: [{ body: 'nit' }], verdict: 'COMMENT' }))
    expect(Object.keys(read()!)).toEqual(['source', 'ticket', 'requirements'])
  })

  it('keeps a ticket whose address is missing or not a web one, without the address', () => {
    const { url: _url, ...named } = TICKET
    for (const url of [undefined, 'file:///etc/passwd', 'javascript:alert(1)', 'not a url', 12]) {
      write(sheet({ ticket: { ...TICKET, url } }))
      expect(read()?.ticket, String(url)).toEqual(named)
    }
  })

  it('drops a ticket it cannot name, and keeps the list', () => {
    for (const ticket of [null, 'PAY-88', { id: 'PAY-88' }, { title: 'No id' }, { id: ' ', title: ' ' }]) {
      write(sheet({ ticket }))
      expect(read()).toEqual({ source: 'ticket', requirements: [{ text: 'One retry, never on a bank refusal' }] })
    }
  })

  it('drops rows without a text, caps the rest and truncates every field', () => {
    const long = 'x'.repeat(MAX_REVIEW_DESCRIPTION + 50)
    const row = { text: long, verdict: 'missing', detail: long }
    write(sheet({
      ticket: { id: long, title: long, description: long, status: long },
      requirements: [null, 'text', { text: '  ' }, { text: 4 }, ...Array(MAX_REVIEW_REQUIREMENTS + 5).fill(row)],
    }))
    const result = read()!
    expect(result.ticket).toEqual({
      id: 'x'.repeat(MAX_REVIEW_STATUS),
      title: 'x'.repeat(MAX_REVIEW_TEXT),
      description: 'x'.repeat(MAX_REVIEW_DESCRIPTION),
      status: 'x'.repeat(MAX_REVIEW_STATUS),
    })
    expect(result.requirements).toHaveLength(MAX_REVIEW_REQUIREMENTS)
    expect(result.requirements[0]).toEqual({ text: 'x'.repeat(MAX_REVIEW_TEXT), verdict: 'missing', detail: 'x'.repeat(MAX_REVIEW_TEXT) })
  })

  it('is null on anything that is not a sheet', () => {
    expect(read()).toBeNull()
    for (const content of [
      '', '{"version": 1, "sou', 'null', '[]', '12',
      sheet({ version: 2 }), sheet({ version: undefined }), sheet({ source: 'spec' }), sheet({ requirements: 'none' }),
    ]) {
      write(content)
      expect(read(), JSON.stringify(content)).toBeNull()
    }
  })

  it('is null past the size ceiling', () => {
    write(`${JSON.stringify(sheet())}${' '.repeat(MAX_REVIEW_BYTES)}`)
    expect(read()).toBeNull()
  })

  it('refuses a file or a folder symlinked elsewhere, and follows a symlinked config folder', () => {
    const outside = path.join(TMP, 'outside')
    fs.mkdirSync(outside)
    fs.writeFileSync(path.join(outside, 'acme__api__527.json'), JSON.stringify(sheet()))
    fs.symlinkSync(outside, path.join(CONFIG, 'reviews'))
    expect(read()).toBeNull()

    fs.unlinkSync(path.join(CONFIG, 'reviews'))
    fs.mkdirSync(path.join(CONFIG, 'reviews'))
    fs.symlinkSync(path.join(outside, 'acme__api__527.json'), FILE)
    expect(read()).toBeNull()

    fs.unlinkSync(FILE)
    write(sheet())
    const alias = path.join(TMP, 'alias')
    fs.symlinkSync(CONFIG, alias)
    expect(readReviewFile(PR, alias)).not.toBeNull()
  })
})

describe('the result of the review', () => {
  const RETRY = { label: 'to-address', path: 'retry.ts', line: 41, text: 'Also retries on a bank refusal' }
  const TESTS = { label: 'minor', kind: 'tests', path: 'retry.test.ts', line: 12, text: 'Two failures in a row not covered' }
  const NIT = { label: 'nit', path: 'logger.ts', line: 12, text: '"tmp" does not say what it holds' }
  const LINK = 'https://github.com/acme/api/pull/527#discussion_r1'
  const result = (over: Record<string, unknown>) => {
    write(sheet({ result: over }))
    return read()?.result
  }

  it('reads a draft, most important first, the draft order kept within a label', () => {
    const second = { ...RETRY, line: 58, text: 'The key changes on the 2nd call' }
    expect(result({ state: 'draft', verdict: 'request-changes', confidence: 5, comments: [NIT, RETRY, TESTS, second] })).toEqual({
      state: 'draft',
      verdict: 'request-changes',
      confidence: 5,
      comments: [RETRY, second, TESTS, NIT],
    })
  })

  it('reads which comments went out after a partial post, and their links', () => {
    expect(result({
      state: 'posted',
      verdict: 'request-changes',
      comments: [{ ...RETRY, posted: true, url: LINK }, { ...NIT, posted: false, url: LINK }],
    })?.comments).toEqual([{ ...RETRY, posted: true, url: LINK }, { ...NIT, posted: false }])
  })

  it('says nothing was posted when nothing was, whatever a row claims, and drops the verdict', () => {
    expect(result({
      state: 'not-posted',
      verdict: 'approve',
      confidence: 8,
      comments: [{ ...RETRY, posted: true, url: LINK }],
    })).toEqual({ state: 'not-posted', confidence: 8, comments: [RETRY] })
    expect(result({ state: 'draft', comments: [{ ...RETRY, posted: true, url: LINK }] })?.comments).toEqual([RETRY])
  })

  it('takes a post where every comment stayed back at its word', () => {
    expect(result({ state: 'posted', verdict: 'comment', comments: [{ ...RETRY, posted: false }] })?.comments)
      .toEqual([{ ...RETRY, posted: false }])
  })

  it('drops a link that is not a web one, or too long, and keeps the row', () => {
    for (const url of ['javascript:alert(1)', 'file:///etc/passwd', `${LINK}${'x'.repeat(MAX_REVIEW_COMMENT_URL)}`, 12]) {
      expect(result({ state: 'posted', comments: [{ ...RETRY, posted: true, url }] })?.comments, String(url))
        .toEqual([{ ...RETRY, posted: true }])
    }
  })

  it('keeps no line without a file, nor a line that is not one', () => {
    const { line: _line, ...file } = RETRY
    expect(result({
      state: 'draft',
      comments: [
        { label: 'general', line: 3, text: 'Nice split' },
        { ...RETRY, line: 0 },
        { ...RETRY, line: 4.5 },
        { ...RETRY, line: '41' },
      ],
    })?.comments).toEqual([file, file, file, { label: 'general', text: 'Nice split' }])
  })

  it('drops rows it cannot label or read, caps the rest and truncates every field', () => {
    const long = 'x'.repeat(MAX_REVIEW_TEXT + 10)
    const row = { label: 'question', kind: long, path: long, line: 3, text: long }
    const comments = result({
      state: 'draft',
      confidence: 11,
      verdict: 'APPROVE',
      comments: [null, 'nit', { label: 'nit', text: ' ' }, { label: 'praise', text: 'Nice' }, ...Array(MAX_REVIEW_COMMENTS + 5).fill(row)],
    })
    expect(comments).toMatchObject({ state: 'draft' })
    expect(comments).not.toHaveProperty('verdict')
    expect(comments).not.toHaveProperty('confidence')
    expect(comments?.comments).toHaveLength(MAX_REVIEW_COMMENTS)
    expect(comments?.comments[0]).toEqual({
      label: 'question',
      kind: 'x'.repeat(40),
      path: 'x'.repeat(MAX_REVIEW_TEXT),
      line: 3,
      text: 'x'.repeat(MAX_REVIEW_TEXT),
    })
  })

  it('keeps the head commit the review read, in every state, and only a full SHA (#406)', () => {
    const sha = '0123456789abcdef0123456789abcdef01234567'
    for (const state of ['draft', 'posted', 'not-posted']) {
      expect(result({ state, headSha: sha, comments: [] })?.headSha, state).toBe(sha)
    }
    for (const bad of [sha.slice(0, 7), sha.toUpperCase(), `${sha}0`, ` ${sha}`, 12, null]) {
      expect(result({ state: 'posted', headSha: bad, comments: [] }), String(bad)).not.toHaveProperty('headSha')
    }
  })

  it('takes a review without a comment', () => {
    expect(result({ state: 'posted', verdict: 'approve', confidence: 9, comments: [] }))
      .toEqual({ state: 'posted', verdict: 'approve', confidence: 9, comments: [] })
  })

  it('ignores a result it cannot read, and keeps the rest of the sheet', () => {
    for (const bad of [null, 'draft', [], { comments: [] }, { state: 'done', comments: [] }, { state: 'draft' }, { state: 'draft', comments: {} }]) {
      write(sheet({ result: bad }))
      expect(read(), JSON.stringify(bad)).toEqual({ source: 'ticket', ticket: TICKET, requirements: [{ text: 'One retry, never on a bank refusal' }] })
    }
  })
})

describe('reviewSheetUpdate', () => {
  const metadata = {
    repositoryMetadata: {
      '/api': { prUrl: PR, prTitle: 'Retry once', reviewStartedAt: 5 },
      '/web': { prUrl: 'https://github.com/acme/web/pull/9' },
    },
  } as unknown as TerminalMetadata
  const update = (repo: string, url: string, on: TerminalMetadata | undefined = metadata) =>
    reviewSheetUpdate(on, repo, url, 42, CONFIG)

  it('adds the sheet to what is known of the PR, and leaves the other PRs alone once merged', () => {
    write(sheet({ ticket: undefined }))
    const merged = mergeMetadata(metadata, update('/api', PR)!)
    expect(merged.repositoryMetadata).toEqual({
      '/api': {
        prUrl: PR,
        prTitle: 'Retry once',
        reviewStartedAt: 5,
        review: { source: 'ticket', requirements: [{ text: 'One retry, never on a bank refusal' }], receivedAt: 42 },
      },
      '/web': { prUrl: 'https://github.com/acme/web/pull/9' },
    })
  })

  it('ends the posting phase when the next draft arrives, and only then', () => {
    const posting = { ...metadata, phase: 'posting' } as TerminalMetadata
    write(sheet({ result: { state: 'draft', comments: [] } }))
    expect(update('/api', PR, posting)).toHaveProperty('phase', null)
    expect(update('/api', PR)).not.toHaveProperty('phase')
    write(sheet({ result: { state: 'posted', comments: [] } }))
    expect(update('/api', PR, posting)).not.toHaveProperty('phase')
  })

  it('changes nothing for a PR the agent does not hold there, or without a usable file', () => {
    expect(update('/api', PR)).toBeNull()
    write(sheet())
    expect(update('/web', PR)).toBeNull()
    expect(update('/docs', PR)).toBeNull()
    expect(update('__proto__', PR)).toBeNull()
    expect(reviewSheetUpdate(undefined, '/api', PR, 42, CONFIG)).toBeNull()
  })
})

// Both ends are silent: a key renamed in the skill alone would only show as a card that never comes.
describe('the sheet /magic:review is told to write', () => {
  const skill = fs.readFileSync(path.join(__dirname, '../../../../skills/magic-review/SKILL.md'), 'utf-8')
  const example = skill.match(/<<'REVIEW_SHEET'\n([\s\S]*?)\nREVIEW_SHEET\n/)?.[1]

  it('is one the app reads, under the name it looks for', () => {
    write(example ?? '')
    expect(read()).toMatchObject({ source: 'ticket', ticket: { id: 'PROJ-123' }, requirements: [{ text: '...' }, { text: '...' }] })
    expect(skill).toContain('.config/magic-slash/reviews"; FILE="$DIR/{owner}__{repo}__{PR_NUMBER}.json"')
  })

  it('shows a result the app reads, and names every label the app knows', () => {
    const draft = skill.match(/```json\n(\{\n {2}"state": "draft"[\s\S]*?)\n```/)?.[1]
    write(sheet({ result: JSON.parse(draft ?? 'null') }))
    expect(read()?.result).toMatchObject({ state: 'draft', verdict: 'request-changes', confidence: 5 })
    expect(read()?.result?.comments).toHaveLength(3)
    expect(skill).toContain('`to-address`, `minor`, `question`, `nit` or `general`')
    expect(skill).toContain('`approve`, `request-changes` or `comment`')
  })

  it('names every verdict the app knows, and no other', () => {
    const named = [...skill.matchAll(/^\| (?:✅|⚠️|❌|❓) \| `(\w+)` \|/gmu)].map((m) => m[1])
    expect(named).toEqual(['implemented', 'partly', 'missing', 'unknown'])
    write(sheet({ requirements: named.map((verdict) => ({ text: verdict, verdict })) }))
    expect(read()?.requirements.map((row) => row.verdict)).toEqual(named)
  })
})
