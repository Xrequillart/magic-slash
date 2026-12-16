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

  it('names every verdict the app knows, and no other', () => {
    const named = [...skill.matchAll(/^\| (?:✅|⚠️|❌|❓) \| `(\w+)` \|/gmu)].map((m) => m[1])
    expect(named).toEqual(['implemented', 'partly', 'missing', 'unknown'])
    write(sheet({ requirements: named.map((verdict) => ({ text: verdict, verdict })) }))
    expect(read()?.requirements.map((row) => row.verdict)).toEqual(named)
  })
})
