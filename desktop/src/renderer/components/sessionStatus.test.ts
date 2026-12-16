import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { RepositoryMetadata, TerminalMetadata } from '../../types'
import { sessionStatus, SHORT_TITLES } from './sessionStatus'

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

  it('reads the workflow, with the right column’s colour', () => {
    expect(sessionStatus(meta('committed'), 'idle')).toMatchObject({ key: 'sidebar.status.committed', tone: 'accent', mark: 'commit' })
    expect(sessionStatus(meta('CI green', {}), 'idle')).toMatchObject({ key: 'sidebar.status.ciGreen', tone: 'success', mark: 'success' })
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
    })
    expect(sessionStatus(meta('PR created', {}), 'idle')?.key).toBe('sidebar.status.prCreated')
  })

  it('lets the pull request that needs somebody speak, never a merged one', () => {
    const failed: RepositoryMetadata = { prCheckList: [{ name: 'Lint', state: 'failed' }] }
    expect(sessionStatus(meta('PR created', {}, failed), 'idle')).toMatchObject({
      key: 'sidebar.status.ciFailedOn',
      params: { check: 'Lint' },
      tone: 'danger',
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

  it('has a short wording for every title the stage model can answer with', () => {
    const source = readFileSync(resolve(__dirname, 'agent-info-sidebar/stageModel.ts'), 'utf8')
    const titles = new Set(source.match(/agentInfo\.stage\.[a-zA-Z.]*([tT]itle|ciFailed|ciFailedOn|changesCount\.(one|other))(?=')/g))
    expect(titles.size).toBeGreaterThan(15)
    expect([...titles].filter((key) => !(key in SHORT_TITLES))).toEqual([])
  })
})
