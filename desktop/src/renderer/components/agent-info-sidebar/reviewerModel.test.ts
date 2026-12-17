import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { RepositoryMetadata, TrayQuestion } from '../../../types'
import { t as translate, type MessageKey } from '../../../i18n'
import {
  POST_LABELS,
  POST_NOTHING_LABELS,
  REVIEWER_STEP_NAMES,
  REVIEWER_TOTAL,
  isReviewedPr,
  requirementsView,
  reviewAnswers,
  reviewResultView,
  reviewStanding,
  reviewSubject,
  reviewerRepoIds,
  reviewerStage,
  shownReview,
  type ReviewerStageInput,
} from './reviewerModel'

const OPTIONS = [
  { label: 'Post all', description: 'The 4 comments, as a REQUEST_CHANGES review.' },
  { label: 'Choose', description: 'Pick the comments to post in a second question.' },
  { label: 'Edit first', description: 'Tell me what to change, I show the draft again.' },
  { label: 'Post nothing', description: 'Keep the review here, nothing goes to GitHub.' },
]
const ask = (over: Partial<TrayQuestion> = {}): TrayQuestion => ({
  token: 't',
  kind: 'ask',
  prompt: 'What do I post on PR #527?',
  options: OPTIONS,
  receivedAt: 0,
  ...over,
})
const stage = (over: Partial<ReviewerStageInput> = {}) =>
  reviewerStage({ status: 'reviewing', state: 'working', question: null, ...over })

describe('reviewAnswers', () => {
  it('finds the two answers among the four options', () => {
    expect(reviewAnswers(ask())).toEqual({ post: 0, nothing: 3 })
  })

  it('follows the labels, not the places', () => {
    const options = [OPTIONS[3], OPTIONS[1], { ...OPTIONS[0], label: 'post all (Recommended)' }]
    expect(reviewAnswers(ask({ options }))).toEqual({ post: 2, nothing: 0 })
    expect(reviewAnswers(ask({ options: [{ label: 'Ne rien poster' }, { label: 'Tout poster' }] }))).toEqual({ post: 1, nothing: 0 })
  })

  it('answers nothing it cannot answer whole', () => {
    expect(reviewAnswers(null)).toBeUndefined()
    expect(reviewAnswers(ask({ kind: 'permission', options: [] }))).toBeUndefined()
    expect(reviewAnswers(ask({ unsupported: true }))).toBeUndefined()
    expect(reviewAnswers(ask({ multiSelect: true }))).toBeUndefined()
    expect(reviewAnswers(ask({ questions: [{ prompt: 'a', options: OPTIONS }, { prompt: 'b', options: OPTIONS }] }))).toBeUndefined()
    expect(reviewAnswers(ask({ options: OPTIONS.slice(0, 3) }))).toBeUndefined()
    // Close is not the same: "Post all but the nits" is another answer.
    expect(reviewAnswers(ask({ options: [{ label: 'Post all but the nits' }, OPTIONS[3]] }))).toBeUndefined()
  })
})

describe('reviewerStage', () => {
  it('reads, then asks, then is done', () => {
    expect(stage()).toMatchObject({ step: 1, tone: 'accent', titleKey: 'agentInfo.reviewer.reading.title' })
    expect(stage({ author: 'paul' }).titleKey).toBe('agentInfo.reviewer.reading.titleBy')
    expect(stage({ state: 'waiting', question: ask() })).toMatchObject({
      step: 2, tone: 'warning', count: 4, askedPr: '#527', answers: { post: 0, nothing: 3 },
      postKey: 'agentInfo.reviewer.comments.post.other',
    })
    expect(stage({ status: 'reviewed', state: 'completed' })).toMatchObject({ step: 3, tone: 'success' })
  })

  it('goes back to Reading when the review runs again', () => {
    expect(stage({ status: 'reviewing', verdict: 'changes_requested', hasPr: true }).step).toBe(1)
  })

  it('never shows the buttons while the skill posts on its own, whatever Claude Code asks', () => {
    expect(stage({ postsAlone: true }).bodyKey).toBe('agentInfo.reviewer.reading.bodyPosts')
    const permission = stage({ postsAlone: true, state: 'waiting', question: ask({ kind: 'permission', options: [] }) })
    expect(permission).toMatchObject({ step: 1, eyebrowKey: 'agentInfo.stage.eyebrow.waiting' })
    expect(permission.answers).toBeUndefined()
  })

  it('sends to the chat for a question two buttons cannot answer', () => {
    const choose = stage({ state: 'waiting', question: ask({ prompt: 'Which comments do I post?', multiSelect: true }) })
    expect(choose).toMatchObject({ step: 2, bodyKey: 'agentInfo.reviewer.comments.bodyAsking' })
    expect(choose.answers).toBeUndefined()
    expect(choose.postKey).toBeUndefined()
  })

  it('words one comment, and none, apart from several', () => {
    const counted = (description: string) => stage({ question: ask({ options: [{ label: 'Post all', description }, OPTIONS[3]] }) })
    expect(counted('The 1 comments, as a COMMENT review.').postKey).toBe('agentInfo.reviewer.comments.post.one')
    expect(counted('Les 2 commentaires, en review COMMENT.').count).toBe(2)
    expect(counted('The 0 comments, as a APPROVE review.').postKey).toBe('agentInfo.reviewer.comments.postNone')
    expect(counted('An approval, without any comment.').postKey).toBe('agentInfo.reviewer.comments.postNone')
  })

  it('says what GitHub holds once over, and claims nothing was posted otherwise', () => {
    const over = (verdict?: ReviewerStageInput['verdict'], hasPr = true) => stage({ status: 'reviewed', hasPr, verdict }).titleKey
    expect(over('approved')).toBe('agentInfo.reviewer.posted.titleApproved')
    expect(over('changes_requested')).toBe('agentInfo.reviewer.posted.titleChanges')
    expect(over('commented')).toBe('agentInfo.reviewer.posted.titleOn')
    expect(over(undefined)).toBe('agentInfo.reviewer.posted.titleOn')
    expect(over(undefined, false)).toBe('agentInfo.reviewer.posted.title')
  })

  it('reads any other status as a review under way, and turns red when the terminal dies', () => {
    expect(stage({ status: 'in review' }).step).toBe(1)
    expect(stage({ status: '' }).step).toBe(1)
    expect(stage({ state: 'error' })).toMatchObject({ step: 1, tone: 'danger' })
    expect(stage({ status: 'reviewed', state: 'error' }).tone).toBe('success')
  })

  it('names as many steps as it counts', () => {
    expect(REVIEWER_STEP_NAMES).toHaveLength(REVIEWER_TOTAL)
  })
})

describe('several PRs in one session', () => {
  const pr = (n: number, over: RepositoryMetadata = {}): RepositoryMetadata => ({ prUrl: `https://github.com/acme/x/pull/${n}`, ...over })
  const mine = (verdict: 'approved' | 'changes_requested' | 'commented' | 'pending') =>
    ({ prReviewerList: [{ login: 'alice', verdict: 'approved' as const }, { login: 'me', isViewer: true as const, verdict }] })
  const key = (repo: RepositoryMetadata, at = stage()) => reviewStanding(repo, at, true)?.key

  it('lists a PR whose repository is not configured, but never the user’s own nor a detached one', () => {
    const byRepo = { '/api': pr(527), 'acme/web': pr(318), '/mine': pr(9, { prAuthoredByViewer: true }), '/gone': pr(4) }
    expect(reviewerRepoIds(['/api', '/docs'], byRepo, (id) => id === '/gone')).toEqual(['/api', '/docs', 'acme/web'])
    expect(isReviewedPr(byRepo['/mine'])).toBe(false)
    expect(isReviewedPr({})).toBe(false)
  })

  it('puts the question on the PR it names, and each verdict on its own', () => {
    const asking = stage({ state: 'waiting', question: ask() })
    expect(reviewStanding(pr(527), asking, true)).toEqual({
      key: 'agentInfo.reviewer.repo.toApprove.other', params: { pr: '#527', count: 4 }, alert: 'orange',
    })
    expect(reviewStanding(pr(318, mine('changes_requested')), asking, true)).toEqual({
      key: 'agentInfo.reviewer.repo.changes', params: { pr: '#318', count: 4 },
    })
    // A number that starts the same is another PR.
    expect(key(pr(52), asking)).toBe('agentInfo.reviewer.repo.reading')
  })

  it('opens on the review that started last, and keeps only a pick made since', () => {
    const byRepo = { '/api': pr(527, { reviewStartedAt: 10 }), 'acme/web': pr(318, { reviewStartedAt: 20 }) }
    const ids = ['/docs', '/api', 'acme/web']
    expect(shownReview(ids, byRepo, undefined)).toBe('acme/web')
    expect(shownReview(ids, byRepo, { path: '/api', at: 15 })).toBe('acme/web')
    expect(shownReview(ids, byRepo, { path: '/api', at: 25 })).toBe('/api')
    expect(shownReview(ids, byRepo, { path: '/gone', at: 25 })).toBe('acme/web')
    expect(shownReview(['/docs'], {}, undefined)).toBe('/docs')
    expect(shownReview([], undefined, undefined)).toBeUndefined()
  })

  it('reads the previous round’s verdict as nothing while the PR is reviewed again', () => {
    const list = [{ login: 'me', verdict: 'changes_requested' as const, isViewer: true as const, submittedAt: '2026-12-16T10:00:00Z' }]
    const again = pr(1, { prReviewerList: list, reviewStartedAt: Date.parse('2026-12-16T11:00:00Z') })
    expect(key(again)).toBe('agentInfo.reviewer.repo.reading')
    expect(key(again, stage({ status: 'reviewed' }))).toBe('agentInfo.reviewer.repo.changes')
    expect(key(pr(1, { prReviewerList: list, reviewStartedAt: Date.parse('2026-12-16T09:00:00Z') }))).toBe('agentInfo.reviewer.repo.changes')
  })

  it('reads somebody else’s verdict as nobody’s, and an awaited one as none', () => {
    expect(key(pr(1, { prReviewerList: [{ login: 'alice', verdict: 'approved' }] }))).toBe('agentInfo.reviewer.repo.reading')
    expect(key(pr(1, mine('pending')))).toBe('agentInfo.reviewer.repo.reading')
    expect(key(pr(1), stage({ status: 'reviewed' }))).toBe('agentInfo.reviewer.repo.reviewed')
  })
})

describe('the ticket under review', () => {
  const PR: RepositoryMetadata = { prUrl: 'https://github.com/acme/api/pull/527', prTitle: 'fix: retry once', prAuthor: 'paul' }
  const TICKET = { id: 'pay-88', title: 'Retry once', description: 'On a network cut.', status: 'In Review', url: 'https://acme.atlassian.net/browse/PAY-88' }
  const reading = (over: Partial<NonNullable<RepositoryMetadata['review']>> = {}, pr: RepositoryMetadata = {}): RepositoryMetadata => ({
    ...PR,
    reviewStartedAt: 10,
    review: { source: 'ticket', ticket: TICKET, requirements: [{ text: 'a' }, { text: 'b' }, { text: 'c' }], receivedAt: 20, ...over },
    ...pr,
  })
  const SESSION = { title: 'Claude 3', description: 'mine' }
  const CHECKED = [
    { text: 'a', verdict: 'partly' as const, detail: 'Also on code 05' },
    { text: 'b', verdict: 'implemented' as const, detail: 'logger.ts:8' },
    { text: 'c', verdict: 'unknown' as const },
  ]

  it('names the header by the ticket, and opens it where it lives', () => {
    expect(reviewSubject(reading(), SESSION)).toEqual({
      title: 'Retry once',
      description: { text: 'On a network cut.' },
      ticket: { tracker: 'jira', ticketId: 'PAY-88', title: 'Retry once', status: 'In Review', url: TICKET.url },
    })
    const card = (id: string, url: string) => reviewSubject(reading({ ticket: { id, title: 'x', url } }), SESSION).ticket
    expect(card('348', 'https://github.com/acme/api/issues/348')).toMatchObject({ tracker: 'github', ticketId: '#348' })
    expect(card('#348', 'https://github.com/acme/api/issues/348')).toMatchObject({ tracker: 'github', ticketId: '#348' })
    expect(card('acme/web#9', 'https://github.com/acme/web/issues/9')).toMatchObject({ tracker: 'github', ticketId: 'acme/web#9' })
  })

  it('says the ticket without its card when there is no address to open', () => {
    const { url: _url, description: _description, ...ticket } = TICKET
    expect(reviewSubject(reading({ ticket }), SESSION)).toEqual({ title: 'Retry once', description: undefined, ticket: undefined })
  })

  it('names the PR without a ticket, and the session without a PR', () => {
    const byPr = { title: 'fix: retry once', description: { key: 'agentInfo.reviewer.prBy', params: { pr: '#527', author: 'paul' } } }
    expect(reviewSubject(reading({ source: 'pr', ticket: undefined }), SESSION)).toEqual(byPr)
    expect(reviewSubject(PR, SESSION)).toEqual(byPr)
    // Before the first read of the PR, only its address is known.
    expect(reviewSubject({ prUrl: PR.prUrl }, SESSION)).toEqual({
      title: 'Claude 3', description: { key: 'agentInfo.reviewer.pr', params: { pr: '#527', author: '' } },
    })
    expect(reviewSubject(undefined, SESSION)).toEqual({ title: 'Claude 3', description: { text: 'mine' } })
    expect(reviewSubject(undefined, {})).toEqual({ title: '', description: undefined })
  })

  it('lists what was asked before any verdict, then counts what is covered', () => {
    expect(requirementsView(reading())).toEqual({
      titleKey: 'agentInfo.reviewer.requirements.ticket', total: 3, covered: undefined, items: [{ text: 'a' }, { text: 'b' }, { text: 'c' }],
    })
    expect(requirementsView(reading({ requirements: CHECKED }))).toMatchObject({ total: 3, covered: 1, items: CHECKED })
    expect(requirementsView(reading({ requirements: [{ text: 'a', verdict: 'missing' }] }))?.covered).toBe(0)
  })

  it('titles the list by where it comes from, and has none for an empty one', () => {
    expect(requirementsView(reading({ source: 'pr', ticket: undefined }))?.titleKey).toBe('agentInfo.reviewer.requirements.pr')
    expect(requirementsView(reading({ requirements: [] }))).toBeUndefined()
    expect(requirementsView(PR)).toBeUndefined()
    expect(requirementsView(undefined)).toBeUndefined()
  })

  it('drops the previous round’s verdicts while the PR is reviewed again', () => {
    expect(requirementsView(reading({ requirements: CHECKED }, { reviewStartedAt: 30 }))).toMatchObject({
      covered: undefined, items: [{ text: 'a' }, { text: 'b' }, { text: 'c' }],
    })
  })
})

describe('reviewResultView', () => {
  type Result = NonNullable<NonNullable<RepositoryMetadata['review']>['result']>
  const RETRY = { label: 'to-address' as const, path: 'retry.ts', line: 41, text: 'Also retries on a bank refusal' }
  const TESTS = { label: 'minor' as const, kind: 'tests', path: 'retry.test.ts', line: 12, text: 'Two failures in a row' }
  const NIT = { label: 'nit' as const, path: 'logger.ts', line: 12, text: '"tmp" says nothing' }
  const LINK = 'https://github.com/acme/api/pull/527#discussion_r1'
  const reviewed = (result: Result, pr: RepositoryMetadata = {}): RepositoryMetadata => ({
    prUrl: 'https://github.com/acme/api/pull/527',
    reviewStartedAt: 10,
    review: {
      source: 'ticket',
      requirements: [{ text: 'a', verdict: 'implemented' }, { text: 'b', verdict: 'missing' }, { text: 'c', verdict: 'partly' }],
      result,
      receivedAt: 20,
    },
    ...pr,
  })
  const DRAFT: Result = { state: 'draft', verdict: 'request-changes', confidence: 5, comments: [RETRY, TESTS, NIT] }

  it('shows the draft: proposed verdict, figures and every comment, without a word on posting', () => {
    expect(reviewResultView(reviewed(DRAFT), true)).toEqual({
      valueKey: 'agentInfo.reviewer.claude.value.count.other',
      valueParams: { count: 3, posted: 0, total: 3 },
      tone: 'orange',
      verdictKey: 'agentInfo.reviewer.claude.verdict.changes',
      verdictTone: 'orange',
      noteKey: 'agentInfo.reviewer.claude.note.proposed',
      requirements: { covered: 1, total: 3 },
      confidence: 5,
      rows: [
        { labelKey: 'agentInfo.reviewer.claude.label.toAddress', tone: 'red', location: 'retry.ts:41', text: RETRY.text, muted: false },
        { labelKey: 'agentInfo.reviewer.claude.label.minorKind', kind: 'tests', tone: 'yellow', location: 'retry.test.ts:12', text: TESTS.text, muted: false },
        { labelKey: 'agentInfo.reviewer.claude.label.nit', tone: 'neutral', location: 'logger.ts:12', text: NIT.text, muted: false },
      ],
    })
  })

  it('names no line for a whole file, and no place for the whole PR', () => {
    const rows = reviewResultView(reviewed({ state: 'draft', comments: [{ label: 'question', path: 'retry.ts', text: 'Why?' }, { label: 'general', text: 'Nice' }] }), true)?.rows
    expect(rows?.map((row) => row.location)).toEqual(['retry.ts', undefined])
    expect(rows?.map((row) => row.tone)).toEqual(['blue', 'neutral'])
    expect(rows?.[1].labelKey).toBe('agentInfo.reviewer.claude.label.general')
  })

  it('says which comments went out after a partial post, and links the posted ones', () => {
    const view = reviewResultView(reviewed({
      state: 'posted',
      verdict: 'request-changes',
      comments: [{ ...RETRY, posted: true, url: LINK }, { ...TESTS, posted: true }, { ...NIT, posted: false }],
    }), true)
    expect(view).toMatchObject({
      valueKey: 'agentInfo.reviewer.claude.value.posted',
      valueParams: { posted: 2, total: 3 },
      tone: 'green',
      noteKey: 'agentInfo.reviewer.claude.note.sent',
      sentAt: 20,
    })
    expect(view?.rows.map(({ postedKey, url, muted }) => ({ postedKey, url, muted }))).toEqual([
      { postedKey: 'agentInfo.reviewer.claude.posted', url: LINK, muted: false },
      { postedKey: 'agentInfo.reviewer.claude.posted', url: undefined, muted: false },
      { postedKey: 'agentInfo.reviewer.claude.notPosted', url: undefined, muted: true },
    ])
  })

  it('reads "Not posted" when nothing was, and keeps every comment readable', () => {
    const view = reviewResultView(reviewed({ state: 'not-posted', confidence: 5, comments: [RETRY, NIT] }), true)
    expect(view).toMatchObject({
      tone: 'neutral',
      verdictKey: 'agentInfo.reviewer.claude.verdict.notPosted',
      verdictTone: 'ink',
      noteKey: 'agentInfo.reviewer.claude.note.nothing',
      valueKey: 'agentInfo.reviewer.claude.value.count.other',
    })
    expect(view?.sentAt).toBeUndefined()
    expect(view?.rows.map((row) => [row.text, row.postedKey, row.muted])).toEqual([
      [RETRY.text, 'agentInfo.reviewer.claude.notPosted', true],
      [NIT.text, 'agentInfo.reviewer.claude.notPosted', true],
    ])
  })

  it('never says "Posted" for a comment of a review that did not go out', () => {
    const view = reviewResultView(reviewed({ state: 'not-posted', comments: [{ ...RETRY, posted: true, url: LINK }] }), true)
    expect(view?.rows[0]).toMatchObject({ postedKey: 'agentInfo.reviewer.claude.notPosted', muted: true })
    expect(view?.rows[0].url).toBeUndefined()
  })

  it('shows the verdict and the figures of a review without a comment', () => {
    expect(reviewResultView(reviewed({ state: 'posted', verdict: 'approve', confidence: 9, comments: [] }), true)).toMatchObject({
      valueKey: 'agentInfo.reviewer.claude.value.none',
      verdictKey: 'agentInfo.reviewer.claude.verdict.approved',
      verdictTone: 'green',
      confidence: 9,
      rows: [],
    })
  })

  it('leaves the confidence out when the score is off or was not given', () => {
    expect(reviewResultView(reviewed(DRAFT), false)).not.toHaveProperty('confidence')
    expect(reviewResultView(reviewed({ ...DRAFT, confidence: undefined }), true)).not.toHaveProperty('confidence')
  })

  it('leaves the requirements out when none was checked', () => {
    const pr = reviewed(DRAFT)
    pr.review!.requirements = [{ text: 'a' }]
    expect(reviewResultView(pr, true)).not.toHaveProperty('requirements')
  })

  it('is absent before a result, and once a new round has started', () => {
    expect(reviewResultView(undefined, true)).toBeUndefined()
    expect(reviewResultView(reviewed(DRAFT, { review: { source: 'pr', requirements: [], receivedAt: 20 } }), true)).toBeUndefined()
    expect(reviewResultView(reviewed(DRAFT, { reviewStartedAt: 30 }), true)).toBeUndefined()
  })
})

describe('the question of /magic:review', () => {
  const messages = readFileSync(resolve(__dirname, '../../../../../skills/magic-review/references/messages.md'), 'utf8')
  const section = messages.split(/^## /m).find((part) => part.startsWith('MSG_REVIEW_ASK'))!
  const [, en, fr] = section.split(/^### /m)
  /** The question a language's section describes, its placeholders filled. */
  const questionIn = (text: string) => ask({
    prompt: text.match(/- Question ?: `([^`]+)`/)![1].replace('{PR_NUMBER}', '527'),
    options: [...text.matchAll(/^\s+\d\. `([^`]+)` ?: `([^`]+)`/gm)].map(([, label, description]) => ({
      label,
      description: description.replace('{count}', '4'),
    })),
  })

  it.each([['en', en], ['fr', fr]])('is answered by the two buttons in %s, count and PR included', (_lang, text) => {
    const question = questionIn(text)
    expect(question.options).toHaveLength(4)
    expect(stage({ question })).toMatchObject({ step: 2, answers: { post: 0, nothing: 3 }, count: 4, askedPr: '#527' })
  })

  it('knows no label the skill does not use', () => {
    for (const label of [...POST_LABELS, ...POST_NOTHING_LABELS]) expect(section).toContain(`\`${label}\``)
  })
})

describe('the copy', () => {
  it('fills every placeholder of the sentences that take one', () => {
    const params = { count: 4, pr: '#527', author: 'paul', title: 'x' }
    const keys: MessageKey[] = ['agentInfo.reviewer.comments.title.other', 'agentInfo.reviewer.posted.titleChanges', 'agentInfo.reviewer.reading.titleBy']
    for (const key of keys) for (const lang of ['en', 'fr'] as const) expect(translate(key, lang, params)).not.toMatch(/[{}]/)
  })

  it('fills every placeholder of the review card', () => {
    const params = { count: 4, posted: 3, total: 4, time: '1 min ago', score: 5, kind: 'tests' }
    const keys: MessageKey[] = [
      'agentInfo.reviewer.claude.value.count.other',
      'agentInfo.reviewer.claude.value.posted',
      'agentInfo.reviewer.claude.note.sent',
      'agentInfo.reviewer.claude.score',
      'agentInfo.reviewer.claude.label.minorKind',
    ]
    for (const key of keys) for (const lang of ['en', 'fr'] as const) expect(translate(key, lang, params)).not.toMatch(/[{}]/)
  })
})
