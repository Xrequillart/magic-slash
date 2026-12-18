import { useEffect, useRef, useState } from 'react'
import type { RepositoryStanding, RepositoryStatusTile } from '@ds/desktop'
import { Download, GitBranchPlus, GitPullRequest, Upload } from '@ds/desktop/icons'
import type { Translate } from '../../i18n'
import type { RepositoryMetadata, TerminalState } from '../../../types'
import type { RepoGitData } from './types'
import { ciFailure, primaryLock } from './stageModel'
import { formatTimestamp } from './utils'
import { runCommand, useIsRunning } from './commandRuns'

/**
 * What the repository card of a GLOBAL SESSION says and does: the branch against origin,
 * three figures, the last commit, and Pull / Push / New branch.
 *
 * Pull and Push are git commands the app runs itself (`config:pullRepo` / `pushRepo`):
 * fast-forward only, never forced, git's own reason said under the buttons when it refuses.
 * A new branch is Claude's: it names the branch after the work in progress, which is the
 * one thing a button cannot know.
 *
 * Returns undefined when the card would describe nothing: no repository, or not a git one.
 */

/** How long the line under the buttons stays. */
const NOTICE_MS = 6000

type Running = 'pull' | 'push' | 'fetch' | null

export function useRepoStanding({
  agentId,
  path,
  repoName,
  git,
  repoMetadata,
  state,
  t,
}: {
  agentId: string
  path: string | undefined
  repoName: string
  git: RepoGitData | undefined
  repoMetadata: RepositoryMetadata | undefined
  state: TerminalState | undefined
  t: Translate
}): RepositoryStanding | undefined {
  const [running, setRunning] = useState<Running>(null)
  const [notice, setNotice] = useState<RepositoryStanding['notice']>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const branchKey = `repo-branch:${path ?? ''}`
  const branching = useIsRunning(agentId)(branchKey)

  // A notice belongs to the repository it was about: switching repositories drops it.
  useEffect(() => {
    setNotice(undefined)
    setRunning(null)
  }, [path])
  useEffect(() => () => clearTimeout(timer.current), [])

  if (!path || !git?.stats?.isGitRepo) return undefined

  const say = (next: RepositoryStanding['notice']) => {
    setNotice(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNotice(undefined), NOTICE_MS)
  }

  const run = async (kind: 'pull' | 'push') => {
    setRunning(kind)
    const result = kind === 'pull'
      ? await window.electronAPI.config.pullRepo(path).catch(() => ({ ok: false, error: t('agentInfo.unknownError') }))
      : await window.electronAPI.config.pushRepo(path).catch(() => ({ ok: false, error: t('agentInfo.unknownError') }))
    setRunning(null)
    say(result.ok
      ? { text: t(kind === 'pull' ? 'agentInfo.repoCard.pulled' : 'agentInfo.repoCard.pushed'), tone: 'green' }
      : { text: t(kind === 'pull' ? 'agentInfo.repoCard.pullFailed' : 'agentInfo.repoCard.pushFailed', { reason: result.error ?? '' }), tone: 'red' })
  }

  const fetchRemote = async () => {
    setRunning('fetch')
    await window.electronAPI.config.getRepoSync(path, true).catch(() => undefined)
    setRunning(null)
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

  const busy = running !== null
  const lock = primaryLock(state)
  return {
    sync: !sync
      ? undefined
      : sync.upstream
        ? {
            upstream: true,
            ahead: { count: sync.ahead, label: t(sync.ahead === 1 ? 'agentInfo.repoCard.toPush.one' : 'agentInfo.repoCard.toPush.other', { count: sync.ahead }) },
            behind: { count: sync.behind, title: t('agentInfo.repoCard.behind', { count: sync.behind, upstream: sync.upstream }) },
          }
        : { upstream: false, label: t('agentInfo.repoCard.unpublished') },
    tiles,
    lastCommit: sync?.lastCommit
      ? {
          shortHash: sync.lastCommit.shortHash,
          subject: sync.lastCommit.subject,
          when: sync.lastCommit.at > 0 ? t('relative.ago', { time: formatTimestamp(sync.lastCommit.at, undefined, t) }) : '',
        }
      : undefined,
    actions: [
      {
        id: 'pull',
        label: t('agentInfo.repoCard.pull'),
        icon: Download,
        onClick: () => void run('pull'),
        busy: running === 'pull',
        disabled: (busy && running !== 'pull') || !sync?.upstream,
        title: sync?.upstream ? t('agentInfo.repoCard.pullHint') : t('agentInfo.repoCard.unpublished'),
      },
      {
        id: 'push',
        label: t('agentInfo.repoCard.push'),
        icon: Upload,
        onClick: () => void run('push'),
        busy: running === 'push',
        disabled: (busy && running !== 'push') || Boolean(sync?.upstream && sync.ahead === 0),
        title: sync?.upstream && sync.ahead === 0 ? t('agentInfo.repoCard.nothingToPush') : t('agentInfo.repoCard.pushHint'),
      },
      {
        id: 'branch',
        label: t('agentInfo.repoCard.newBranch'),
        icon: GitBranchPlus,
        // Claude's: it names the branch after the work. Not while it is busy or waiting.
        onClick: () => void runCommand(agentId, branchKey, t('agentInfo.repoCard.newBranchPrompt', { repo: repoName }), t, t('agentInfo.repoCard.newBranch')),
        busy: branching,
        disabled: Boolean(lock),
        title: lock ? t(lock) : t('agentInfo.repoCard.newBranchHint'),
      },
    ],
    refresh: { title: t('agentInfo.repoCard.fetch'), onClick: () => void fetchRemote(), busy: running === 'fetch' },
    notice,
  }
}
