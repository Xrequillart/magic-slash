import { useEffect, useRef, useState } from 'react'
import type { RepositoryStanding, RepositoryStandingCommit, RepositoryStatusTile } from '@ds/desktop'
import { GitPullRequest } from '@ds/desktop/icons'
import type { Translate } from '../../i18n'
import type { RepositoryMetadata, RepoSyncCommit } from '../../../types'
import type { RepoGitData } from './types'
import { ciFailure } from './stageModel'
import { formatTimestamp } from './utils'

/**
 * What the repository card of a GLOBAL SESSION says: the branch, two or three figures and
 * the latest commits as the commits card's timeline: those not yet pushed, then the last
 * one origin has (HEAD alone when the branch has no upstream). No Pull, Push or New branch: a
 * global session is not where a branch is shipped from.
 *
 * ALWAYS A STANDING, empty while git has not answered (or could not): without one the header
 * falls back to the bar of a coder's session, which a global session must never show.
 */

/** How long the copied tick stays on the hash. */
const COPIED_MS = 2000

export function useRepoStanding({
  path,
  git,
  repoMetadata,
  t,
}: {
  path: string | undefined
  git: RepoGitData | undefined
  repoMetadata: RepositoryMetadata | undefined
  t: Translate
}): RepositoryStanding {
  const [copied, setCopied] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => clearTimeout(timer.current), [])

  if (!path || !git?.stats?.isGitRepo) return { tiles: [], commits: [] }

  const copy = (hash: string) => {
    void navigator.clipboard.writeText(hash)
    setCopied(hash)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(null), COPIED_MS)
  }

  const sync = git.sync
  const files = git.stats.filesChanged
  const tiles: RepositoryStatusTile[] = [
    files > 0
      ? {
          id: 'changes',
          value: t(files === 1 ? 'agentInfo.repoCard.files.one' : 'agentInfo.repoCard.files.other', { count: files }),
          caption: t('agentInfo.repoCard.uncommitted', { additions: git.stats.additions, deletions: git.stats.deletions }),
          tone: 'orange',
        }
      : { id: 'changes', value: t('agentInfo.repoCard.clean'), caption: t('agentInfo.repoCard.cleanCaption'), tone: 'green' },
  ]
  if (sync?.upstream) {
    tiles.push(sync.ahead > 0
      ? {
          id: 'ahead',
          value: t(sync.ahead === 1 ? 'agentInfo.repoCard.commits.one' : 'agentInfo.repoCard.commits.other', { count: sync.ahead }),
          caption: t('agentInfo.repoCard.notOnOrigin'),
          tone: 'accent',
        }
      : { id: 'ahead', value: t('agentInfo.repoCard.upToDate'), caption: t('agentInfo.repoCard.allOnOrigin') })
  }
  const prUrl = repoMetadata?.prUrl
  const prNumber = prUrl?.match(/\/pull\/(\d+)/)?.[1]
  if (prUrl && prNumber) {
    const merged = repoMetadata?.prState === 'merged' || repoMetadata?.prMerged === true
    const closed = repoMetadata?.prState === 'closed'
    const ciRed = !merged && !closed && ciFailure(repoMetadata).failed
    tiles.push({
      id: 'pr',
      value: `PR #${prNumber}`,
      caption: t(merged ? 'agentInfo.repoCard.prMerged' : closed ? 'agentInfo.repoCard.prClosed' : ciRed ? 'agentInfo.repoCard.prCiRed' : 'agentInfo.repoCard.prOpen'),
      tone: merged ? 'accent' : closed ? 'neutral' : ciRed ? 'red' : 'green',
      icon: GitPullRequest,
      onClick: () => void window.electronAPI.shell.openExternal(prUrl),
    })
  }

  const row = (c: RepoSyncCommit, pushed: boolean): RepositoryStandingCommit => ({
    commit: {
      hash: c.shortHash,
      shortHash: c.shortHash,
      subject: c.subject,
      relativeDate: c.at > 0 ? t('relative.ago', { time: formatTimestamp(c.at, undefined, t) }) : '',
      copyLabel: t('agentInfo.copyHash', { hash: c.shortHash }),
    },
    pushed,
    copied: copied === c.shortHash,
    onCopy: () => copy(c.shortHash),
  })
  // With an upstream: what a push would send, then origin's tip. Without one, HEAD alone,
  // as before: which of its commits origin has is not known.
  const commits = sync?.upstream
    ? [...(sync.unpushed ?? []).map((c) => row(c, false)), ...(sync.lastPushed ? [row(sync.lastPushed, true)] : [])]
    : sync?.lastCommit ? [row(sync.lastCommit, true)] : []
  return { tiles, commits }
}
