import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { RepositoryMetadata, TerminalMetadata } from '../../types'
import { marksTheRow, sessionStatus, SHORT_TITLES } from './sessionStatus'

const PR = 'https://github.com/acme/shop/pull/7'
const meta = (status: TerminalMetadata['status'], ...repos: RepositoryMetadata[]): TerminalMetadata => ({
  status,
  repositoryMetadata: Object.fromEntries(repos.map((repo, i) => [`/repo-${i}`, { prUrl: PR, ...repo }])),
})

describe('sessionStatus', () => {
  it('says nothing of a session no skill has reported on, unless it died', () => {
    expect(sessionStatus(undefined, 'idle')).toBeUndefined()
    expect(sessionStatus({ status: '' }, 'working')).toBeUndefined()
    expect(sessionStatus({ status: '' }, 'error')).toMatchObject({ key: 'sidebar.status.error', tone: 'danger' })
  })

  it('reads the workflow, with the right column’s colour outside a pull request', () => {
    expect(sessionStatus(meta('committed'), 'idle')).toMatchObject({ key: 'sidebar.status.committed', tone: 'accent', mark: 'commit' })
    expect(sessionStatus(meta('CI green', {}), 'idle')).toMatchObject({ key: 'sidebar.status.ciGreen', tone: 'muted', mark: 'review' })
    expect(sessionStatus(meta('PR merged', { prMerged: true }), 'idle')).toMatchObject({ key: 'sidebar.status.merged', tone: 'merged', mark: 'merged' })
    expect(sessionStatus({ status: 'in progress', phase: 'code-done' }, 'idle')).toMatchObject({ key: 'sidebar.status.codeDone', mark: 'commit' })
  })

  it('counts the review comments left', () => {
    const changes = (n: number) => sessionStatus(meta('changes requested', { prUnresolvedThreadCount: n }), 'idle')
    expect(changes(7)).toMatchObject({ key: 'sidebar.status.changesCount.other', params: { count: 7 }, tone: 'review', mark: 'comments', count: 7 })
    expect(changes(1)?.key).toBe('sidebar.status.changesCount.one')
    expect(changes(0)?.key).toBe('sidebar.status.changes')
  })

  it('follows the CI of a pull request just opened', () => {
    const checks = { total: 5, passed: 3, failed: 0, running: 2, skipped: 0 }
    expect(sessionStatus(meta('PR created', { prChecks: checks }), 'idle')).toMatchObject({
      key: 'sidebar.status.ciRunning',
      params: { done: 3, total: 5 },
      tone: 'muted',
      mark: 'running',
    })
    expect(sessionStatus(meta('PR created', {}), 'idle')).toMatchObject({ key: 'sidebar.status.prCreated', tone: 'muted', mark: 'review' })
    expect(sessionStatus(meta('in review', {}), 'idle')).toMatchObject({ key: 'sidebar.status.inReview', tone: 'muted', mark: 'review' })
  })

  it('puts conflicts before the approval, and after a red CI', () => {
    expect(sessionStatus(meta('in review', { prMergeable: false, prReviewStatus: 'approved' }), 'idle'))
      .toEqual({ key: 'sidebar.status.conflicts', tone: 'review', mark: 'conflicts' })
    expect(sessionStatus(meta('in review', { prMergeable: true, prReviewStatus: 'approved' }), 'idle')?.key).toBe('sidebar.status.approved')
    // Unknown while GitHub computes it: no conflicts yet.
    expect(sessionStatus(meta('in review', {}), 'idle')?.key).toBe('sidebar.status.inReview')
    const red: RepositoryMetadata = { prCheckList: [{ name: 'Lint', state: 'failed' }], prMergeable: false }
    expect(sessionStatus(meta('PR created', red), 'idle')?.key).toBe('sidebar.status.ciFailedOn')
  })

  it('lets the pull request that needs somebody speak, never a merged one', () => {
    const failed: RepositoryMetadata = { prCheckList: [{ name: 'Lint', state: 'failed' }] }
    expect(sessionStatus(meta('PR created', {}, failed), 'idle')).toMatchObject({
      key: 'sidebar.status.ciFailedOn',
      params: { check: 'Lint' },
      tone: 'review',
      mark: 'alert',
    })
    expect(sessionStatus(meta('PR created', { ...failed, prMerged: true }, {}), 'idle')?.key).toBe('sidebar.status.prCreated')
  })

  it('words a planner’s statuses as a spec', () => {
    expect(sessionStatus({ type: 'planner', status: 'planned' }, 'idle')).toMatchObject({ key: 'sidebar.status.specReady', tone: 'success' })
  })

  it('words a reviewer by its review, whatever the PR it reads goes through', () => {
    const red: RepositoryMetadata = { prCheckList: [{ name: 'Lint', state: 'failed' }], prUnresolvedThreadCount: 4 }
    const reviewer = (status: TerminalMetadata['status']) => ({ ...meta(status, red), type: 'reviewer' as const })
    expect(sessionStatus(reviewer('reviewing'), 'idle')).toEqual({ key: 'sidebar.status.reviewing', tone: 'accent', mark: 'pr' })
    expect(sessionStatus(reviewer('reviewed'), 'idle')).toEqual({ key: 'sidebar.status.reviewed', tone: 'success', mark: 'success' })
    expect(sessionStatus(reviewer('reviewing'), 'error')).toMatchObject({ tone: 'danger', mark: 'alert' })
  })

  it('marks the PR approved, then merged, in a code session and in a review session', () => {
    expect(sessionStatus(meta('PR created', { prReviewStatus: 'approved' }), 'idle')).toEqual({ key: 'sidebar.status.approved', tone: 'success', mark: 'success' })
    expect(sessionStatus(meta('changes requested', { prReviewStatus: 'approved', prUnresolvedThreadCount: 2 }), 'idle')?.key).toBe('sidebar.status.changesCount.other')
    const reviewer = (repo: RepositoryMetadata) =>
      ({ type: 'reviewer' as const, status: 'reviewed' as const, repositoryMetadata: { '/api': { prUrl: PR, reviewStartedAt: 1, ...repo } } })
    const me = { login: 'me', isViewer: true, verdict: 'approved' as const }
    expect(sessionStatus(reviewer({ prReviewerList: [me] } as RepositoryMetadata), 'idle')?.key).toBe('sidebar.status.approved')
    expect(sessionStatus(reviewer({ prReviewerList: [me], prMerged: true } as RepositoryMetadata), 'idle')).toEqual({ key: 'sidebar.status.merged', tone: 'merged', mark: 'merged' })
    expect(marksTheRow({ key: 'sidebar.status.approved', tone: 'success', mark: 'success' })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.merged', tone: 'merged', mark: 'merged' })).toBe(true)
  })

  it('draws the commit mark, blue, once the author pushed to a PR the reviewer reviewed (#406)', () => {
    const sha = (c: string) => c.repeat(40)
    const pr = (over: RepositoryMetadata = {}): RepositoryMetadata => ({
      prUrl: 'https://github.com/acme/api/pull/527',
      prState: 'open',
      prHeadSha: sha('b'),
      review: { source: 'pr', requirements: [], result: { state: 'posted', headSha: sha('a'), comments: [] }, receivedAt: 1 },
      ...over,
    })
    const reviewer = (status: TerminalMetadata['status'], repo: RepositoryMetadata) =>
      ({ type: 'reviewer' as const, status, repositoryMetadata: { '/api': repo } })
    expect(sessionStatus(reviewer('reviewed', pr()), 'idle')).toEqual({ key: 'sidebar.status.newCommits', tone: 'accent', mark: 'commit' })
    expect(sessionStatus(reviewer('reviewed', pr({ prHeadSha: sha('a') })), 'idle')?.key).toBe('sidebar.status.reviewed')
    expect(sessionStatus(reviewer('reviewed', pr({ prState: 'merged', prMerged: true })), 'idle')?.key).toBe('sidebar.status.merged')
    expect(sessionStatus(reviewer('reviewing', pr()), 'idle')?.key).toBe('sidebar.status.reviewing')
  })

  it('has a short wording for every title the stage model can answer with', () => {
    const source = readFileSync(resolve(__dirname, 'agent-info-sidebar/stageModel.ts'), 'utf8')
    const titles = new Set(source.match(/agentInfo\.stage\.[a-zA-Z.]*([tT]itle|ciFailed|ciFailedOn|changesCount\.(one|other))(?=')/g))
    expect(titles.size).toBeGreaterThan(15)
    expect([...titles].filter((key) => !(key in SHORT_TITLES))).toEqual([])
  })
})

describe('sessionStatus, global session', () => {
  it('has no step whatever a skill reported, only an error', () => {
    expect(sessionStatus({ status: 'committed', type: 'global' }, 'completed')).toBeUndefined()
    expect(sessionStatus({ status: 'changes requested', type: 'global' }, 'idle')).toBeUndefined()
    expect(sessionStatus({ status: 'in progress', type: 'global' }, 'error')).toMatchObject({ key: 'sidebar.status.error', tone: 'danger' })
  })
})

describe('marksTheRow', () => {
  it('marks what waits on the person and a pull request’s every step, nothing else', () => {
    expect(marksTheRow({ key: 'sidebar.status.planned', tone: 'accent', mark: 'plan' })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.changesCount.other', tone: 'review', mark: 'comments', count: 3 })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.ciFailed', tone: 'danger', mark: 'alert' })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.codeDone', tone: 'accent', mark: 'commit' })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.coding', tone: 'accent', mark: 'code' })).toBe(false)
    expect(marksTheRow({ key: 'sidebar.status.inReview', tone: 'muted', mark: 'review' })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.conflicts', tone: 'review', mark: 'conflicts' })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.committed', tone: 'accent', mark: 'commit' })).toBe(false)
    expect(marksTheRow({ key: 'sidebar.status.merged', tone: 'merged', mark: 'merged' })).toBe(true)
    expect(marksTheRow({ key: 'sidebar.status.done', tone: 'success', mark: 'success' })).toBe(false)
    expect(marksTheRow(undefined)).toBe(false)
  })
})
