import { describe, it, expect } from 'vitest'
import { reviewNotificationEvent, reviewerPushEvent, reviewerPushState } from './review-notification'
import type { PrReviewSheet } from '../../types'

const T0 = Date.parse('2026-09-24T09:00:00Z')
const T1 = Date.parse('2026-09-24T10:00:00Z')

describe('reviewNotificationEvent', () => {
  it('announces nothing on the first read of a PR, whatever GitHub reports', () => {
    expect(reviewNotificationEvent({}, {
      status: 'approved',
      latestFeedback: { at: T1, author: 'alice' },
    })).toBeNull()
  })

  it('announces a verdict change against the persisted status', () => {
    // The restart case: nothing in memory, but the row remembers `pending`.
    expect(reviewNotificationEvent(
      { prReviewStatus: 'pending', prLastFeedbackAt: 0 },
      { status: 'changes-requested', latestFeedback: { at: T1, author: 'alice' } },
    )).toEqual({ kind: 'status', status: 'changes-requested' })
  })

  it('announces a new comment when the verdict stays `commented`', () => {
    expect(reviewNotificationEvent(
      { prReviewStatus: 'commented', prLastFeedbackAt: T0 },
      { status: 'commented', latestFeedback: { at: T1, author: 'bob' } },
    )).toEqual({ kind: 'feedback', author: 'bob', at: T1 })
  })

  it('announces a new review round on a PR already in changes-requested', () => {
    expect(reviewNotificationEvent(
      { prReviewStatus: 'changes-requested', prLastFeedbackAt: T0 },
      { status: 'changes-requested', latestFeedback: { at: T1, author: 'alice' } },
    )).toEqual({ kind: 'feedback', author: 'alice', at: T1 })
  })

  it('announces the very first feedback on a PR that had none', () => {
    // 0 is "read, and nobody had spoken", distinct from absent.
    expect(reviewNotificationEvent(
      { prReviewStatus: 'commented', prLastFeedbackAt: 0 },
      { status: 'commented', latestFeedback: { at: T1, author: 'bob' } },
    )).toEqual({ kind: 'feedback', author: 'bob', at: T1 })
  })

  it('stays silent when the feedback is the one already recorded', () => {
    expect(reviewNotificationEvent(
      { prReviewStatus: 'commented', prLastFeedbackAt: T1 },
      { status: 'commented', latestFeedback: { at: T1, author: 'bob' } },
    )).toBeNull()
  })

  it('takes no feedback baseline from a row written by an older version', () => {
    // Upgrading must not announce every comment already on every open PR.
    expect(reviewNotificationEvent(
      { prReviewStatus: 'commented' },
      { status: 'commented', latestFeedback: { at: T1, author: 'bob' } },
    )).toBeNull()
  })
})

const SHA_A = 'a'.repeat(40)
const SHA_B = 'b'.repeat(40)
const SHA_C = 'c'.repeat(40)
const LINK = (id: number) => `https://github.com/acme/api/pull/527#discussion_r${id}`

const sheet = (headSha: string | undefined, urls: (string | undefined)[] = []): PrReviewSheet => ({
  source: 'pr',
  requirements: [],
  result: {
    state: 'posted',
    verdict: 'request-changes',
    ...(headSha ? { headSha } : {}),
    comments: urls.map((url) => ({ label: 'to-address' as const, text: 'x', posted: url !== undefined, ...(url ? { url } : {}) })),
  },
  receivedAt: 1,
})

describe('reviewerPushState (#406)', () => {
  it('keeps the head alone while the review is on it, whatever a comment or a CI run did', () => {
    expect(reviewerPushState(sheet(SHA_A), { headSha: SHA_A, commitOids: [SHA_A] })).toEqual({ prHeadSha: SHA_A })
  })

  it('counts the commits pushed since the commit the review read', () => {
    expect(reviewerPushState(sheet(SHA_A), { headSha: SHA_C, commitOids: [SHA_A, SHA_B, SHA_C] }))
      .toEqual({ prHeadSha: SHA_C, prPushSinceReview: { from: SHA_A, count: 2 } })
  })

  it('gives no number after a force-push, or when the reviewed commit is out of the oids read', () => {
    expect(reviewerPushState(sheet(SHA_A), { headSha: SHA_C, commitOids: [SHA_B, SHA_C] }))
      .toEqual({ prHeadSha: SHA_C, prPushSinceReview: { from: SHA_A } })
    expect(reviewerPushState(sheet(SHA_A), { headSha: SHA_C, commitOids: [] }).prPushSinceReview).toEqual({ from: SHA_A })
  })

  it('offers nothing to a review that never said which commit it read', () => {
    expect(reviewerPushState(sheet(undefined), { headSha: SHA_C, commitOids: [SHA_A, SHA_C] })).toEqual({ prHeadSha: SHA_C })
    expect(reviewerPushState(undefined, { headSha: SHA_C })).toEqual({ prHeadSha: SHA_C })
  })

  it('keeps the links of the posted comments the author replied to, by discussion key', () => {
    const review = sheet(SHA_A, [LINK(1), LINK(2), 'https://github.com/acme/api/pull/527#pullrequestreview-9', undefined])
    expect(reviewerPushState(review, { headSha: SHA_A, repliedThreadUrls: ['discussion_r2', 'discussion_r7'] }).prRepliedUrls)
      .toEqual([LINK(2)])
    expect(reviewerPushState(review, { headSha: SHA_A, repliedThreadUrls: [] }).prRepliedUrls).toEqual([])
    expect(reviewerPushState(sheet(SHA_A), { headSha: SHA_A, repliedThreadUrls: ['discussion_r2'] })).not.toHaveProperty('prRepliedUrls')
  })

  it('keeps apart the posted comments whose thread was not read in full', () => {
    const review = sheet(SHA_A, [LINK(1), LINK(2)])
    const state = reviewerPushState(review, { headSha: SHA_A, repliedThreadUrls: [], unreadReplyThreadUrls: ['discussion_r1'] })
    expect(state.prReplyUnknownUrls).toEqual([LINK(1)])
    expect(reviewerPushState(review, { headSha: SHA_A, repliedThreadUrls: [] })).not.toHaveProperty('prReplyUnknownUrls')
  })
})

describe('reviewerPushEvent (#406)', () => {
  const open = { headSha: SHA_C, merged: false, closed: false, author: 'paul' }
  const existing = { prHeadSha: SHA_A, review: sheet(SHA_A) }

  it('announces a push past the reviewed commit, with the count counted from it', () => {
    expect(reviewerPushEvent(existing, open, 'reviewed', { from: SHA_A, count: 2 }))
      .toEqual({ sha: SHA_C, count: 2, author: 'paul' })
  })

  it('gives no number it did not count from the reviewed commit', () => {
    expect(reviewerPushEvent(existing, open, 'reviewed', { from: SHA_B, count: 2 })).toEqual({ sha: SHA_C, author: 'paul' })
    expect(reviewerPushEvent(existing, { ...open, author: undefined }, 'reviewed', { from: SHA_A })).toEqual({ sha: SHA_C })
  })

  it('announces nothing without a recorded head, or when the head did not move since the last read', () => {
    expect(reviewerPushEvent({ review: sheet(SHA_A) }, open, 'reviewed')).toBeNull()
    expect(reviewerPushEvent({ ...existing, prHeadSha: SHA_C }, open, 'reviewed')).toBeNull()
  })

  it('announces nothing while reviewing, on a closed or merged PR, or once the review read the head', () => {
    expect(reviewerPushEvent(existing, open, 'reviewing')).toBeNull()
    expect(reviewerPushEvent(existing, { ...open, merged: true }, 'reviewed')).toBeNull()
    expect(reviewerPushEvent(existing, { ...open, closed: true }, 'reviewed')).toBeNull()
    expect(reviewerPushEvent({ prHeadSha: SHA_A, review: sheet(SHA_C) }, open, 'reviewed')).toBeNull()
    expect(reviewerPushEvent({ prHeadSha: SHA_A, review: sheet(undefined) }, open, 'reviewed')).toBeNull()
  })
})
