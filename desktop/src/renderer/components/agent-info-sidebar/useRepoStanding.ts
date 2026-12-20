import { useEffect, useRef, useState } from 'react'
import type { RepositoryStanding, RepositoryStatusTile } from '@ds/desktop'
import { GitPullRequest } from '@ds/desktop/icons'
import type { Translate } from '../../i18n'
import type { RepositoryMetadata } from '../../../types'
import type { RepoGitData } from './types'
import { ciFailure } from './stageModel'
import { formatTimestamp } from './utils'

/**
 * What the repository card of a GLOBAL SESSION says: the branch, two or three figures and
 * the last commit, drawn as one line of the commits card's timeline. No Pull, Push or New branch: a
 * global session is not where a branch is shipped from.
 *
 * Returns undefined when the card would describe nothing: no repository, or not a git one.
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
}): RepositoryStanding | undefined {
  const [copied, setCopied] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => clearTimeout(timer.current), [])

  if (!path || !git?.stats?.isGitRepo) return undefined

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

  const last = sync?.lastCommit
  return {
    tiles,
    lastCommit: last
      ? {
          commit: {
            hash: last.shortHash,
            shortHash: last.shortHash,
            subject: last.subject,
            relativeDate: last.at > 0 ? t('relative.ago', { time: formatTimestamp(last.at, undefined, t) }) : '',
            copyLabel: t('agentInfo.copyHash', { hash: last.shortHash }),
          },
          copied: copied === last.shortHash,
          onCopy: () => copy(last.shortHash),
        }
      : undefined,
  }
}
