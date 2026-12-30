import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { RepositoryMetadata, TrayQuestion } from '../../../types'
import { t as translate, type MessageKey } from '../../../i18n'
import {
  POST_LABELS,
  POST_NOTHING_LABELS,
  REVIEWER_STEP_NAMES,
  authorPush,
  authorReplies,
  REVIEWER_TOTAL,
  isReviewedPr,
  reviewProgress,
  requirementsView,
  reviewAnswers,
  reviewResultView,
  reviewStanding,
  reviewSubject,
  reviewerRepoIds,
  reviewerStage,
  reviewerSessionTitle,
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

describe('reviewerSessionTitle', () => {
  it('names an untitled review after its PR, and nothing else', () => {
    const repositoryMetadata = { '/r': { prUrl: 'https://github.com/o/r/pull/5', prTitle: 'Add export' } }
    expect(reviewerSessionTitle({ type: 'reviewer', repositoryMetadata })).toBe('Add export')
    expect(reviewerSessionTitle({ type: 'coder', repositoryMetadata })).toBeUndefined()
    expect(reviewerSessionTitle({ type: 'reviewer' })).toBeUndefined()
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
    expect(stage({ status: 'reviewed', state: 'completed' })).toMatchObject({ step: 3, tone: 'warning' })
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
    expect(counted('The 0 comments, as a APPROVE review.')).toMatchObject({ approves: true, postKey: 'agentInfo.reviewer.comments.approve', bodyKey: 'agentInfo.reviewer.comments.bodyApproveNone' })
    expect(counted('Les 2 commentaires, en review APPROVE.')).toMatchObject({ approves: true, count: 2, bodyKey: 'agentInfo.reviewer.comments.bodyApprove' })
    expect(counted('An approval, without any comment.').postKey).toBe('agentInfo.reviewer.comments.postNone')
  })

  it('says what GitHub holds once over, and claims nothing was posted otherwise', () => {
    const over = (verdict?: ReviewerStageInput['verdict'], hasPr = true) => stage({ status: 'reviewed', hasPr, verdict }).titleKey
    expect(over('approved')).toBe('agentInfo.reviewer.approved.title')
    expect(over('changes_requested')).toBe('agentInfo.reviewer.posted.titleChanges')
    expect(over('commented')).toBe('agentInfo.reviewer.posted.titleOn')
    expect(over(undefined)).toBe('agentInfo.reviewer.posted.titleOn')
    expect(over(undefined, false)).toBe('agentInfo.reviewer.posted.title')
  })

  it('reads any other status as a review under way, and turns red when the terminal dies', () => {
    expect(stage({ status: 'in review' }).step).toBe(1)
    expect(stage({ status: '' }).step).toBe(1)
    expect(stage({ state: 'error' })).toMatchObject({ step: 1, tone: 'danger' })
    expect(stage({ status: 'reviewed', state: 'error' }).tone).toBe('warning')
  })

  it('loops on Posted, approves, merges, and only then offers to close', () => {
    // Posted: no close, the review runs again once the author answers.
    expect(stage({ status: 'reviewed', author: 'ana' })).toMatchObject({ step: 3, bodyKey: 'agentInfo.reviewer.posted.body' })
    expect(stage({ status: 'reviewed' }).bodyKey).toBe('agentInfo.reviewer.posted.bodyAnon')
    expect(stage({ status: 'reviewed' }).finished).toBeUndefined()
    // Waiting on the author: no review again until they push or reply.
    expect(stage({ status: 'reviewed', author: 'ana' })).toMatchObject({ eyebrowKey: 'agentInfo.reviewer.eyebrow.author' })
    expect(stage({ status: 'reviewed', author: 'ana' }).again).toBeUndefined()
    expect(stage({ status: 'reviewed', replies: { replied: 0, total: 3 } })).toMatchObject({ bodyKey: 'agentInfo.reviewer.posted.bodyNoReply' })
    expect(stage({ status: 'reviewed', author: 'ana', replies: { replied: 2, total: 3 } })).toMatchObject({ again: true, titleKey: 'agentInfo.reviewer.answered.title.other' })
    expect(stage({ status: 'reviewed', push: { count: 1 } })).toMatchObject({ again: true, pushed: true })
    // Approved on GitHub: the merge step, ahead of a push since the review.
    expect(stage({ status: 'reviewed', verdict: 'approved', push: {} })).toMatchObject({ step: 4, approved: true })
    // Merged or closed: the end, whatever the verdict.
    expect(stage({ status: 'reviewed', verdict: 'approved', merged: true })).toMatchObject({ step: 5, finished: true, titleKey: 'agentInfo.reviewer.merged.title' })
    expect(stage({ status: 'reviewed', closed: true })).toMatchObject({ step: 5, finished: true, titleKey: 'agentInfo.reviewer.closed.title' })
    // Not while the review is still under way.
    expect(stage({ status: 'reviewing', merged: true }).step).toBe(1)
  })

  it('never falls back to Reading once the draft is in', () => {
    // Answered, the skill has not said it posts yet.
    expect(stage({ progress: 'drafted' })).toMatchObject({ step: 2, underWay: true, titleKey: 'agentInfo.reviewer.drafted.title' })
    expect(stage({ progress: 'posting' })).toMatchObject({ step: 3, underWay: true, titleKey: 'agentInfo.reviewer.posting.title' })
    expect(stage({ progress: 'drafted', postsAlone: true }).step).toBe(3)
    // Stopped on the way: the step holds.
    expect(stage({ progress: 'drafted', state: 'idle' }).step).toBe(2)
    expect(stage({ progress: 'posting', state: 'error' })).toMatchObject({ step: 3, tone: 'danger' })
    // A question still comes first, and the end still wins.
    expect(stage({ progress: 'drafted', state: 'waiting', question: ask() })).toMatchObject({ step: 2, count: 4 })
    expect(stage({ progress: 'posting', status: 'reviewed', verdict: 'approved' }).step).toBe(4)
  })

  it('reads how far the round got from the sheets and the phase', () => {
    const pr = (state?: 'draft' | 'posted' | 'not-posted', receivedAt = 20): RepositoryMetadata => ({
      reviewStartedAt: 10,
      review: { source: 'pr', requirements: [], receivedAt, ...(state ? { result: { state, comments: [] } } : {}) },
    })
    expect(reviewProgress([pr()], undefined)).toBeUndefined()
    expect(reviewProgress([pr('draft')], undefined)).toBe('drafted')
    expect(reviewProgress([pr('draft')], 'posting')).toBe('posting')
    expect(reviewProgress([pr('posted')], undefined)).toBe('posting')
    expect(reviewProgress([pr('not-posted')], undefined)).toBe('drafted')
    // The previous round's result says nothing of this one.
    expect(reviewProgress([pr('posted', 5)], null)).toBeUndefined()
    // No sheet at all: the phase alone is enough for one PR.
    expect(reviewProgress([{}], 'posting')).toBe('posting')
    // The first of two is out, the second is being read.
    expect(reviewProgress([pr('posted'), pr()], 'posting')).toBeUndefined()
    expect(reviewProgress([pr('draft'), pr()], 'posting')).toBe('posting')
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
    // Answered, or going out: no question waits on anyone, and nothing is out yet.
    expect(key(pr(527), stage({ progress: 'drafted' }))).toBe('agentInfo.reviewer.repo.reading')
    expect(key(pr(527), stage({ progress: 'posting' }))).toBe('agentInfo.reviewer.repo.reading')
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
      valueParams: { count: 3, posted: 0, total: 3, replied: 0, threads: 0 },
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

describe('the author pushed since the review (#406)', () => {
  type Result = NonNullable<NonNullable<RepositoryMetadata['review']>['result']>
  const A = 'a'.repeat(40)
  const B = 'b'.repeat(40)
  const link = (id: number) => `https://github.com/acme/api/pull/527#discussion_r${id}`
  const RETRY = { label: 'to-address' as const, path: 'retry.ts', line: 41, text: 'Retries on a refusal', posted: true, url: link(1) }
  const TESTS = { label: 'minor' as const, path: 'retry.test.ts', text: 'Not covered', posted: true, url: link(2) }
  const BODY = { label: 'general' as const, text: 'Nice split', posted: true, url: 'https://github.com/acme/api/pull/527#pullrequestreview-9' }
  const NIT = { label: 'nit' as const, path: 'logger.ts', text: '"tmp"', posted: false }
  const result: Result = { state: 'posted', verdict: 'request-changes', headSha: A, comments: [RETRY, TESTS, BODY, NIT] }
  const pushed = (over: RepositoryMetadata = {}): RepositoryMetadata => ({
    prUrl: 'https://github.com/acme/api/pull/527',
    prState: 'open',
    prAuthor: 'paul',
    prHeadSha: B,
    prPushSinceReview: { from: A, count: 2 },
    prRepliedUrls: [link(1)],
    reviewStartedAt: 10,
    review: { source: 'pr', requirements: [], result, receivedAt: 20 },
    ...over,
  })

  it('is told by the head the watcher read, against the commit the review read', () => {
    expect(authorPush(pushed(), 'reviewed')).toEqual({ count: 2 })
    expect(authorPush(pushed(), 'reviewing')).toBeUndefined()
    expect(authorPush(pushed({ prHeadSha: A }), 'reviewed')).toBeUndefined()
    expect(authorPush(pushed({ prHeadSha: undefined }), 'reviewed')).toBeUndefined()
    expect(authorPush(pushed({ prState: 'closed', prClosed: true }), 'reviewed')).toBeUndefined()
    expect(authorPush(pushed({ prState: 'merged', prMerged: true }), 'reviewed')).toBeUndefined()
    expect(authorPush(pushed({ review: { source: 'pr', requirements: [], result: { ...result, headSha: undefined }, receivedAt: 20 } }), 'reviewed'))
      .toBeUndefined()
  })

  it('gives no number after a force-push, nor one counted from another review', () => {
    expect(authorPush(pushed({ prPushSinceReview: { from: A } }), 'reviewed')).toEqual({})
    expect(authorPush(pushed({ prPushSinceReview: { from: 'c'.repeat(40), count: 5 } }), 'reviewed')).toEqual({})
  })

  it('counts the replies on the posted comments in a thread only', () => {
    expect(authorReplies(pushed())).toEqual({ replied: 1, total: 2 })
    expect(authorReplies(pushed({ prRepliedUrls: undefined }))).toBeUndefined()
    expect(authorReplies(pushed({ prUnresolvedThreadCountIncomplete: true }))).toBeUndefined()
  })

  it('neither counts nor labels a comment whose thread was not read in full', () => {
    const repo = pushed({ prRepliedUrls: [], prReplyUnknownUrls: [link(2)] })
    expect(authorReplies(repo)).toEqual({ replied: 0, total: 1 })
    const view = reviewResultView(repo, true, 'reviewed')!
    expect(view.rows.map((row) => row.postedKey)).toEqual([
      'agentInfo.reviewer.claude.noReply',
      'agentInfo.reviewer.claude.posted',
      'agentInfo.reviewer.claude.posted',
    ])
  })

  it('offers to review again, with the count, the author and the replies', () => {
    expect(stage({ status: 'reviewed', state: 'idle', author: 'paul', push: { count: 2 }, replies: { replied: 1, total: 2 } })).toEqual({
      step: 3,
      tone: 'accent',
      eyebrowKey: 'agentInfo.stage.eyebrow.next',
      titleKey: 'agentInfo.reviewer.pushed.title.other',
      bodyKey: 'agentInfo.reviewer.pushed.body.one',
      replies: { replied: 1, total: 2 },
      pushed: true,
      again: true,
      commits: 2,
    })
    expect(stage({ status: 'reviewed', state: 'idle', author: 'paul', push: { count: 1 } }).titleKey).toBe('agentInfo.reviewer.pushed.title.one')
    expect(stage({ status: 'reviewed', state: 'idle', push: {} })).toMatchObject({ titleKey: 'agentInfo.reviewer.pushed.titleAnon.unknown' })
    expect(stage({ status: 'reviewed', state: 'idle', push: {}, replies: { replied: 0, total: 0 } })).not.toHaveProperty('bodyKey')
    expect(stage({ status: 'reviewed', state: 'idle', push: {}, replies: { replied: 0, total: 3 } }).bodyKey).toBe('agentInfo.reviewer.pushed.body.none')
    expect(stage({ status: 'reviewed', state: 'idle', push: {}, replies: { replied: 2, total: 3 } }).bodyKey).toBe('agentInfo.reviewer.pushed.body.other')
    expect(stage({ status: 'reviewing', push: { count: 2 } }).step).toBe(1)
  })

  it('lists only what went out, and says who answered each comment in a thread', () => {
    const view = reviewResultView(pushed(), true, 'reviewed')!
    expect(view.valueKey).toBe('agentInfo.reviewer.claude.value.replies.one')
    expect(view.valueParams).toMatchObject({ replied: 1, threads: 2 })
    expect(view.rows.map((row) => [row.postedKey, row.postedTone])).toEqual([
      ['agentInfo.reviewer.claude.repliedBy', 'accent'],
      ['agentInfo.reviewer.claude.noReply', 'neutral'],
      ['agentInfo.reviewer.claude.posted', undefined],
    ])
    expect(reviewResultView(pushed({ prAuthor: undefined }), true, 'reviewed')!.rows[0].postedKey).toBe('agentInfo.reviewer.claude.replied')
  })

  it('keeps "Posted" when the threads were not all read, and the plain card before any push', () => {
    const unread = reviewResultView(pushed({ prUnresolvedThreadCountIncomplete: true }), true, 'reviewed')!
    expect(unread.valueKey).toBe('agentInfo.reviewer.claude.value.posted')
    expect(unread.rows.map((row) => row.postedKey)).toEqual(Array(3).fill('agentInfo.reviewer.claude.posted'))
    const before = reviewResultView(pushed({ prHeadSha: A }), true, 'reviewed')!
    expect(before.rows).toHaveLength(4)
    expect(before.valueKey).toBe('agentInfo.reviewer.claude.value.posted')
  })

  it('names the PR with new commits in the repository menu, before its verdict', () => {
    const repo = pushed({ prReviewerList: [{ login: 'me', verdict: 'changes_requested', isViewer: true }] })
    const done = stage({ status: 'reviewed', state: 'idle' })
    expect(reviewStanding(repo, done, true, 'reviewed')?.key).toBe('agentInfo.reviewer.repo.newCommits')
    expect(reviewStanding({ ...repo, prHeadSha: A }, done, true, 'reviewed')?.key).toBe('agentInfo.reviewer.repo.changes')
  })

  it('fills every placeholder, without an em dash', () => {
    const params = { author: 'paul', commits: 2, replied: 1, total: 2, threads: 2, pr: '#527' }
    const keys: MessageKey[] = [
      'agentInfo.reviewer.pushed.title.one',
      'agentInfo.reviewer.pushed.title.other',
      'agentInfo.reviewer.pushed.title.unknown',
      'agentInfo.reviewer.pushed.titleAnon.one',
      'agentInfo.reviewer.pushed.titleAnon.other',
      'agentInfo.reviewer.pushed.titleAnon.unknown',
      'agentInfo.reviewer.pushed.body.none',
      'agentInfo.reviewer.pushed.body.one',
      'agentInfo.reviewer.pushed.body.other',
      'agentInfo.reviewer.pushed.reviewAgain',
      'agentInfo.reviewer.repo.newCommits',
      'agentInfo.reviewer.claude.value.replies.none',
      'agentInfo.reviewer.claude.value.replies.one',
      'agentInfo.reviewer.claude.value.replies.other',
      'agentInfo.reviewer.claude.repliedBy',
      'agentInfo.reviewer.claude.replied',
      'agentInfo.reviewer.claude.noReply',
      'sidebar.status.newCommits',
    ]
    for (const key of keys) {
      for (const lang of ['en', 'fr'] as const) expect(translate(key, lang, params)).not.toMatch(/[{}—]/)
    }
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
