import { describe, it, expect } from 'vitest'
import {
  CODER_STATUS_ORDER,
  carryPendingReviewers,
  detectPRStatusEvent,
  isFirstRead,
  nextSessionStatus,
  planStatusWrite,
} from './status-advance'
// The test is the one place allowed to reach across: it pins main's copy of the order
// to the renderer's, which is what the select actually offers.
import { STATUSES_BY_TYPE } from '../../renderer/components/agent-info-sidebar/utils'
import type { PRReviewer, PRStatusSnapshot, RepositoryMetadata } from '../../types'

type Existing = Parameters<typeof detectPRStatusEvent>[0]
type Snapshot = Parameters<typeof detectPRStatusEvent>[1]

/** A PR read once already, open, nobody has said anything. */
function seen(overrides: Partial<Existing> = {}): Existing {
  return {
    prState: 'open',
    prMerged: false,
    prReviewStatus: 'pending',
    prReviewerList: [],
    prLastFeedbackAt: 0,
    prLastCheckedAt: 1,
    ...overrides,
  }
}

/** A row from before `prReviewerList` existed: watched already, no reviewer baseline. */
function legacy(overrides: Partial<Existing> = {}): Existing {
  return { prState: 'open', prMerged: false, prReviewStatus: 'pending', prLastFeedbackAt: 0, prLastCheckedAt: 1, ...overrides }
}

function read(overrides: Partial<Snapshot> = {}): Snapshot {
  return { merged: false, status: 'pending', reviewerList: [], ...overrides }
}

const alice = (verdict: PRReviewer['verdict']): PRReviewer => ({ login: 'alice', verdict })
const bob = (verdict: PRReviewer['verdict']): PRReviewer => ({ login: 'bob', verdict })

describe('CODER_STATUS_ORDER', () => {
  it('is the order the session select offers', () => {
    expect([...CODER_STATUS_ORDER]).toEqual([...STATUSES_BY_TYPE.coder])
  })
})

describe('detectPRStatusEvent', () => {
  it('stays silent on the first read about anything but a review request', () => {
    // A verdict or a merge already there on a first read is not known to be news.
    const empty: Partial<RepositoryMetadata> = {}
    expect(detectPRStatusEvent(empty, read({ merged: true }))).toBeNull()
    expect(detectPRStatusEvent(empty, read({ status: 'changes-requested', reviewerList: [alice('changes_requested')] }))).toBeNull()
    expect(detectPRStatusEvent(empty, read({ reviewerList: [alice('commented')], latestReview: { at: 5, author: 'alice' } }))).toBeNull()
  })

  it('reads the reviewers requested at creation as fresh on the very first read', () => {
    // Right after /magic:pr announced the PR: only `prUrl` is there.
    expect(detectPRStatusEvent({}, read({ reviewerList: [alice('pending')] }))).toBe('in review')
    // A first read that failed stamped `prLastCheckedAt`, but learnt nothing.
    expect(
      detectPRStatusEvent({ prLastCheckedAt: 1, prWatchError: 'network' }, read({ reviewerList: [alice('pending')] })),
    ).toBe('in review')
    // Not when GitHub withheld the requests.
    expect(
      detectPRStatusEvent({}, read({ reviewerList: [alice('pending')], reviewRequestsUnavailable: true })),
    ).toBeNull()
  })

  it('stays silent on a request on a row from before the reviewer list, already watched', () => {
    expect(detectPRStatusEvent(legacy(), read({ reviewerList: [alice('pending')] }))).toBeNull()
    expect(detectPRStatusEvent({ prLastCheckedAt: 1 }, read({ reviewerList: [alice('pending')] }))).toBeNull()
  })

  it('reads a merge the last read saw open as PR merged', () => {
    expect(detectPRStatusEvent(seen(), read({ merged: true }))).toBe('PR merged')
  })

  it('does not re-announce a merge already persisted', () => {
    expect(detectPRStatusEvent(seen({ prMerged: true, prState: 'merged' }), read({ merged: true }))).toBeNull()
  })

  it('reads the verdict turning to changes-requested as changes requested', () => {
    expect(
      detectPRStatusEvent(seen({ prReviewStatus: 'commented' }), read({ status: 'changes-requested' })),
    ).toBe('changes requested')
  })

  it('reads a second reviewer asking for changes as a fresh request', () => {
    // The PR-wide verdict was already changes-requested: only the per-reviewer list
    // can tell that somebody new asked.
    expect(
      detectPRStatusEvent(
        seen({ prReviewStatus: 'changes-requested', prReviewerList: [alice('changes_requested')] }),
        read({
          status: 'changes-requested',
          reviewerList: [alice('changes_requested'), { ...bob('changes_requested'), submittedAt: '2026-01-01T00:00:00Z' }],
        }),
      ),
    ).toBe('changes requested')
  })

  it('reads the same reviewer asking for changes again as a fresh request', () => {
    // Never re-requested in between, so neither verdict moves: only the date does.
    const before = { ...alice('changes_requested'), submittedAt: '1970-01-01T00:00:01Z' }
    const existing = seen({ prReviewStatus: 'changes-requested', prReviewerList: [before], prLastFeedbackAt: 1000 })
    expect(detectPRStatusEvent(existing, read({ status: 'changes-requested', reviewerList: [before] }))).toBeNull()
    expect(
      detectPRStatusEvent(
        existing,
        read({ status: 'changes-requested', reviewerList: [{ ...before, submittedAt: '1970-01-01T00:00:02Z' }] }),
      ),
    ).toBe('changes requested')
  })

  describe('a request for changes that only re-surfaces', () => {
    // Alice asked for changes at 100, the author re-requested her review, and the
    // persisted list reads her `pending`. Nothing she submitted is newer than 1000.
    const old = '1970-01-01T00:00:00.100Z'
    const reRequested = seen({
      prReviewStatus: 'changes-requested',
      prReviewerList: [alice('pending')],
      prLastFeedbackAt: 1000,
    })

    it('does not fire when the re-request is withdrawn', () => {
      expect(
        detectPRStatusEvent(
          reRequested,
          read({ status: 'changes-requested', reviewerList: [{ ...alice('changes_requested'), submittedAt: old }] }),
        ),
      ).toBeNull()
    })

    it('does not fire when GitHub withholds the requests', () => {
      expect(
        detectPRStatusEvent(
          reRequested,
          read({
            status: 'changes-requested',
            reviewerList: [{ ...alice('changes_requested'), submittedAt: old }],
            reviewRequestsUnavailable: true,
          }),
        ),
      ).toBeNull()
    })

    it('fires on a request for changes submitted since the last read', () => {
      expect(
        detectPRStatusEvent(
          reRequested,
          read({
            status: 'changes-requested',
            reviewerList: [{ ...alice('changes_requested'), submittedAt: '1970-01-01T00:00:02Z' }],
          }),
        ),
      ).toBe('changes requested')
    })
  })

  it('reads a new review request as in review', () => {
    expect(detectPRStatusEvent(seen(), read({ reviewerList: [alice('pending')] }))).toBe('in review')
  })

  it('does not read a request already awaited as fresh', () => {
    expect(
      detectPRStatusEvent(seen({ prReviewerList: [alice('pending')] }), read({ reviewerList: [alice('pending')] })),
    ).toBeNull()
  })

  it('reads a review posted by a human as in review', () => {
    expect(
      detectPRStatusEvent(
        seen({ prReviewerList: [alice('pending')], prLastFeedbackAt: 100 }),
        read({ status: 'approved', reviewerList: [alice('approved')], latestReview: { at: 200, author: 'alice' } }),
      ),
    ).toBe('in review')
  })

  it('reads a new human review under an unchanged verdict as in review', () => {
    // A second `commented` review moves no verdict; the review stamp still does.
    expect(
      detectPRStatusEvent(
        seen({ prReviewStatus: 'commented', prReviewerList: [alice('commented')], prLastFeedbackAt: 100 }),
        read({ status: 'commented', reviewerList: [alice('commented')], latestReview: { at: 200, author: 'alice' } }),
      ),
    ).toBe('in review')
  })

  it('does not read a bot or a conversation comment as a review', () => {
    // A deploy bot commented, or a bot reviewed: the snapshot's `latestReview` leaves
    // both out, so nothing newer than the baseline is there.
    expect(
      detectPRStatusEvent(
        seen({ prLastFeedbackAt: 100 }),
        read({ status: 'commented', reviewerList: [{ login: 'copilot', verdict: 'commented' }] }),
      ),
    ).toBeNull()
    expect(
      detectPRStatusEvent(
        seen({ prLastFeedbackAt: 100 }),
        read({ latestReview: { at: 50, author: 'alice' } }),
      ),
    ).toBeNull()
  })

  it('does not read a request as fresh when GitHub withheld the requests', () => {
    expect(
      detectPRStatusEvent(seen(), read({ reviewerList: [alice('pending')], reviewRequestsUnavailable: true })),
    ).toBeNull()
  })

})

describe('isFirstRead', () => {
  it('tells a PR never read from one already watched', () => {
    expect(isFirstRead({})).toBe(true)
    expect(isFirstRead({ prLastCheckedAt: 1, prWatchError: 'rate-limited' })).toBe(true)
    expect(isFirstRead({ prLastCheckedAt: 1 })).toBe(false)
    expect(isFirstRead(legacy())).toBe(false)
    expect(isFirstRead({ prLastCheckedAt: 1, prWatchError: 'network', prState: 'open' })).toBe(false)
  })
})

describe('nextSessionStatus', () => {
  it('moves forward', () => {
    expect(nextSessionStatus('PR created', 'in review')).toBe('in review')
    expect(nextSessionStatus('CI green', 'changes requested')).toBe('changes requested')
    expect(nextSessionStatus('in review', 'PR merged')).toBe('PR merged')
    expect(nextSessionStatus(undefined, 'in review')).toBe('in review')
    expect(nextSessionStatus('', 'in review')).toBe('in review')
  })

  it('never moves backwards', () => {
    expect(nextSessionStatus('Review addressed', 'in review')).toBeNull()
    expect(nextSessionStatus('changes requested', 'in review')).toBeNull()
  })

  it('reopens Review addressed on a new round of changes requested', () => {
    expect(nextSessionStatus('Review addressed', 'changes requested')).toBe('changes requested')
    expect(nextSessionStatus('PR merged', 'changes requested')).toBeNull()
  })

  it('does not rewrite the status it is already at', () => {
    expect(nextSessionStatus('in review', 'in review')).toBeNull()
  })

  it('never overwrites done', () => {
    expect(nextSessionStatus('done', 'PR merged')).toBeNull()
  })

  it('holds a status chosen by hand when nothing happened', () => {
    expect(nextSessionStatus('committed', null)).toBeNull()
  })

  it('leaves a status outside the coder workflow alone', () => {
    expect(nextSessionStatus('planning', 'in review')).toBeNull()
  })
})

describe('carryPendingReviewers', () => {
  it('keeps the previously awaited reviewers when the requests were withheld', () => {
    expect(carryPendingReviewers([alice('pending'), bob('commented')], [bob('commented')])).toEqual([
      bob('commented'),
      alice('pending'),
    ])
  })

  it('drops a carried request once that reviewer has reviewed', () => {
    expect(carryPendingReviewers([alice('pending')], [alice('approved')])).toEqual([alice('approved')])
  })

  it('carries nothing from a row without a list', () => {
    const current: PRStatusSnapshot['reviewerList'] = [bob('approved')]
    expect(carryPendingReviewers(undefined, current)).toEqual(current)
  })
})

describe('planStatusWrite', () => {
  it('writes nothing and suppresses nothing when nothing happened', () => {
    expect(planStatusWrite(seen(), read(), 'PR created')).toEqual({
      suppressHistory: { changesRequested: false, merged: false },
    })
  })

  it('moves to in review on the first read of a PR with requested reviewers', () => {
    expect(planStatusWrite({}, read({ reviewerList: [alice('pending')] }), 'PR created').status).toBe('in review')
    expect(planStatusWrite({}, read({ reviewerList: [alice('pending')] }), 'CI green').status).toBe('in review')
    // Never backwards, never over done.
    expect(planStatusWrite({}, read({ reviewerList: [alice('pending')] }), 'Review addressed').status).toBeUndefined()
    expect(planStatusWrite({}, read({ reviewerList: [alice('pending')] }), 'done').status).toBeUndefined()
  })

  describe('a request for changes already read, still unanswered', () => {
    // Nothing is fresh: the last read saw this very review.
    const existing = seen({
      prReviewStatus: 'changes-requested',
      prReviewerList: [alice('changes_requested')],
      prLastFeedbackAt: 1000,
    })
    const standing = { status: 'changes-requested', reviewerList: [alice('changes_requested')] } as const

    it('catches the session up', () => {
      const snapshot = read({ ...standing, reviewerList: [...standing.reviewerList], unansweredBy: ['alice'] })
      for (const status of ['PR created', 'CI green', 'in review', 'Review addressed']) {
        expect(planStatusWrite(existing, snapshot, status).status).toBe('changes requested')
      }
      // Not while the agent works on something else, nor once it is over.
      for (const status of ['in progress', 'changes requested', 'PR merged', 'done', 'planning']) {
        expect(planStatusWrite(existing, snapshot, status).status).toBeUndefined()
      }
    })

    it('leaves Review addressed once every thread has its reply, or the review is re-requested', () => {
      const answered = read({ ...standing, reviewerList: [...standing.reviewerList] })
      expect(planStatusWrite(existing, answered, 'Review addressed').status).toBeUndefined()
      const awaited = read({ ...standing, reviewerList: [alice('pending')], unansweredBy: ['alice'] })
      expect(planStatusWrite(existing, awaited, 'Review addressed').status).toBeUndefined()
    })
  })

  describe('a review that only commented, its thread unanswered', () => {
    const existing = seen({ prReviewStatus: 'commented', prReviewerList: [alice('commented')], prLastFeedbackAt: 1000 })

    it('asks for the comments to be treated, like a request for changes', () => {
      const snapshot = read({ status: 'commented', reviewerList: [alice('commented')], unansweredBy: ['alice'] })
      for (const status of ['PR created', 'CI green', 'in review', 'Review addressed']) {
        expect(planStatusWrite(existing, snapshot, status).status).toBe('changes requested')
      }
    })

    it('waits for nobody once the author has the last word, or the review is re-requested', () => {
      const answered = read({ status: 'commented', reviewerList: [alice('commented')] })
      expect(planStatusWrite(existing, answered, 'in review').status).toBeUndefined()
      expect(planStatusWrite(existing, answered, 'Review addressed').status).toBeUndefined()
      const rerequested = read({ status: 'commented', reviewerList: [alice('pending')], unansweredBy: ['alice'] })
      expect(planStatusWrite(existing, rerequested, 'Review addressed').status).toBeUndefined()
    })
  })

  it('suppresses the changes-requested entry the status write already logs', () => {
    expect(
      planStatusWrite(seen({ prReviewStatus: 'commented' }), read({ status: 'changes-requested' }), 'in review'),
    ).toEqual({ status: 'changes requested', suppressHistory: { changesRequested: true, merged: false } })
  })

  it('keeps the changes-requested entry when the status was held', () => {
    expect(
      planStatusWrite(seen({ prReviewStatus: 'commented' }), read({ status: 'changes-requested' }), 'done'),
    ).toEqual({ suppressHistory: { changesRequested: false, merged: false } })
  })

  it('suppresses the merged entry the status write already logs', () => {
    expect(planStatusWrite(seen(), read({ merged: true }), 'in review')).toEqual({
      status: 'PR merged',
      suppressHistory: { changesRequested: false, merged: true },
    })
  })

  it('keeps the merged entry when done holds the status', () => {
    expect(planStatusWrite(seen(), read({ merged: true }), 'done')).toEqual({
      suppressHistory: { changesRequested: false, merged: false },
    })
  })

  it('does not suppress an approval entry', () => {
    expect(
      planStatusWrite(
        seen({ prLastFeedbackAt: 100 }),
        read({ status: 'approved', reviewerList: [alice('approved')], latestReview: { at: 200, author: 'alice' } }),
        'CI green',
      ),
    ).toEqual({ status: 'in review', suppressHistory: { changesRequested: false, merged: false } })
  })
})
