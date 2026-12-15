import { useCallback, useEffect, useRef, useState } from 'react'
import type { PRReviewThread, PRWatchError, RepositoryMetadata } from '../../../types'
import { isPRStatusError } from '../../../types'

/**
 * A PULL REQUEST'S THREADS, read on demand: the one reader of `prWatcher.comments` in the
 * sidebar. The pull request card's comments fold and the Review step's comments section
 * (#396) both draw from it; the stage-driven column owns ONE instance and hands it to
 * both, so the same PR is never read twice at once.
 *
 * Nothing polls the threads and nothing persists them. They are read when a reader asks
 * (`enabled`), then again whenever the watcher reports that the comments moved: the
 * signature is the comment counts and the last review timestamp together. A failed read
 * clears it, so the next time it is wanted is a genuine retry. `reload()` forces a re-read
 * regardless, which is what a reply or a resolve posted from the app needs: the watcher
 * has not seen it yet.
 */
export interface PRCommentsFeed {
  /** The threads, or null until a read has landed (a failed re-read keeps the last list). */
  threads: PRReviewThread[] | null
  error: PRWatchError | null
  loading: boolean
  /** Read again now, whatever the signature says. A no-op while disabled. */
  reload: () => void
}

export interface UsePRCommentsInput {
  /** '' reads nothing. */
  prUrl: string
  /** The watcher's snapshot, for the counts and the review timestamp the signature is made of. */
  metadata: RepositoryMetadata | undefined
  /** Somebody wants the list on screen. Off, nothing is read (what was read is kept). */
  enabled: boolean
}

/** What the loaded list is a picture of: every comment counted, and the last review. */
export function commentsSignature(metadata: RepositoryMetadata | undefined): string {
  const counts = metadata?.prCommentCounts
  const total = counts
    ? counts.inline + counts.conversation + counts.reviewSummaries
    : metadata?.prReviewCommentCount ?? 0
  return `${total}:${metadata?.prReviewUpdatedAt ?? 0}`
}

export function usePRComments({ prUrl, metadata, enabled }: UsePRCommentsInput): PRCommentsFeed {
  const [threads, setThreads] = useState<PRReviewThread[] | null>(null)
  const [error, setError] = useState<PRWatchError | null>(null)
  const [loading, setLoading] = useState(false)
  // Bumped by `reload()`: part of what the effect reads, so a bump re-runs it.
  const [generation, setGeneration] = useState(0)
  /**
   * What the loaded list is a picture OF. A ref rather than state: it gates the fetch
   * inside the effect that also writes it, and as state that write would re-run the effect
   * it just satisfied.
   */
  const loadedSignature = useRef<string | null>(null)

  const signature = `${commentsSignature(metadata)}:${generation}`

  /**
   * Another PR, another list. The column calls this once for whichever agent is inspected,
   * so the same instance outlives a switch between two PRs: what was loaded for the first
   * must not be shown for the second. Declared before the read so a reader left open
   * re-reads for the new PR in the same commit.
   */
  useEffect(() => {
    loadedSignature.current = null
    setThreads(null)
    setError(null)
  }, [prUrl])

  useEffect(() => {
    if (!enabled || !prUrl || loadedSignature.current === signature) return
    loadedSignature.current = signature
    let cancelled = false
    setLoading(true)
    window.electronAPI.prWatcher.comments(prUrl)
      .then((result) => {
        if (cancelled) return
        if (isPRStatusError(result)) {
          // What was read before is kept: a re-read that fails leaves the last good list on
          // screen beside the error, rather than blanking it.
          loadedSignature.current = null
          setError(result.error)
        } else {
          setThreads(result)
          setError(null)
        }
      })
      .catch(() => {
        if (cancelled) return
        loadedSignature.current = null
        setError('network')
      })
      .finally(() => {
        setLoading(false)
        // Closed (or replaced) before the read landed: nothing was stored, so the
        // signature must not claim otherwise.
        if (cancelled) loadedSignature.current = null
      })
    return () => { cancelled = true }
  }, [enabled, signature, prUrl])

  const reload = useCallback(() => setGeneration((n) => n + 1), [])

  return { threads, error, loading, reload }
}
