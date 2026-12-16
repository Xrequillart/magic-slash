import { describe, expect, it } from 'vitest'
import type { Translate } from '../../i18n'
import type { RepositoryMetadata } from '../../../types'
import type { RepoGitData } from './types'
import { repoStanding } from './repoStanding'

const t = ((key: string, params?: Record<string, unknown>) =>
  `${key.split('.').slice(-2).join('.')} ${params?.count ?? ''}${params?.pr ?? ''}`.trim()) as unknown as Translate
const prUrl = 'https://github.com/o/r/pull/88'
const git = (filesChanged: number) =>
  ({ stats: { isGitRepo: true, filesChanged, additions: 0, deletions: 0, files: [] } }) as unknown as RepoGitData
const pr = (more: Partial<RepositoryMetadata>) => ({ prUrl, prState: 'open', ...more }) as RepositoryMetadata
const failing = { prChecks: { total: 2, passed: 1, failed: 1, pending: 0 } } as unknown as Partial<RepositoryMetadata>

describe('repoStanding', () => {
  it('says the failing CI first, in red', () => {
    expect(repoStanding(pr({ ...failing, prUnresolvedThreadCount: 2 }), git(3), t)).toEqual({ detail: 'repoSwitcher.ciFailed #88', alert: 'red' })
  })
  it('then the comments to handle, in orange', () => {
    expect(repoStanding(pr({ prUnresolvedThreadCount: 2 }), git(3), t).alert).toBe('orange')
  })
  it('then the files, then the PR, without a dot', () => {
    expect(repoStanding(pr({}), git(3), t)).toEqual({ detail: 'files.other 3' })
    expect(repoStanding(pr({}), git(0), t)).toEqual({ detail: 'repoSwitcher.pr #88' })
    expect(repoStanding(undefined, git(0), t)).toEqual({ detail: 'repoSwitcher.clean' })
  })
  it('asks for nothing once the PR is merged', () => {
    expect(repoStanding(pr({ ...failing, prState: 'merged', prUnresolvedThreadCount: 2 }), git(0), t)).toEqual({ detail: 'repoSwitcher.prMerged #88' })
  })
  it('says nothing before the first read', () => {
    expect(repoStanding(undefined, undefined, t)).toEqual({ detail: undefined })
  })
})
