import type { RepoSwitcherRepo } from '@ds/desktop'
import type { Translate } from '../../i18n'
import type { RepositoryMetadata } from '../../../types'
import type { RepoGitData } from './types'
import { ciFailure } from './stageModel'

/**
 * WHERE A REPOSITORY STANDS, in a few words, for its row in the header's switcher. The thing
 * that waits for someone first (a failing check, comments to handle), then the files being
 * changed, then the PR. A merged or closed PR asks for nothing any more.
 */
export function repoStanding(
  metadata: RepositoryMetadata | undefined,
  git: RepoGitData | undefined,
  t: Translate,
): Pick<RepoSwitcherRepo, 'detail' | 'alert'> {
  const number = metadata?.prUrl?.match(/\/pull\/(\d+)/)?.[1]
  const pr = number ? `#${number}` : ''
  const merged = metadata?.prState === 'merged' || metadata?.prMerged === true
  if (metadata?.prUrl && !merged && metadata.prState !== 'closed') {
    if (ciFailure(metadata).failed) return { detail: t('agentInfo.repoSwitcher.ciFailed', { pr }), alert: 'red' }
    const comments = metadata.prUnresolvedThreadCount ?? metadata.prUnresolvedThreads?.length ?? 0
    if (comments > 0) {
      return {
        detail: t(comments === 1 ? 'agentInfo.repoSwitcher.comments.one' : 'agentInfo.repoSwitcher.comments.other', { count: comments, pr }),
        alert: 'orange',
      }
    }
  }
  const files = git?.stats?.isGitRepo ? git.stats.filesChanged : 0
  if (files > 0) return { detail: t(files === 1 ? 'agentInfo.stage.changes.files.one' : 'agentInfo.stage.changes.files.other', { count: files }) }
  if (metadata?.prUrl) return { detail: t(merged ? 'agentInfo.repoSwitcher.prMerged' : 'agentInfo.repoSwitcher.pr', { pr }) }
  return { detail: git?.stats ? t('agentInfo.repoSwitcher.clean') : undefined }
}
