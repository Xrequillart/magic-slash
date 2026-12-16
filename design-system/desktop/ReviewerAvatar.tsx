import { useState } from 'react'
import { Avatar } from './Avatar'
import type { PRTone } from './prTones'
import { Text } from './Text'

/** GitHub's review states, folded to the four a reader acts on. */
export type ReviewerVerdict = 'approved' | 'changes_requested' | 'commented' | 'pending'

/** The badge tone of each verdict, for a header that says the pull request's own standing. */
export const REVIEWER_VERDICT_TONE: Record<ReviewerVerdict, PRTone> = {
  approved: 'green',
  changes_requested: 'yellow',
  commented: 'blue',
  pending: 'neutral',
}

export interface ReviewerVerdictEntry {
  /** The GitHub login: the key, the tooltip and the initial when there is no photo. */
  login: string
  /** What the line reads instead of the login: "you". The login stays the tooltip. */
  name?: string
  /**
   * The avatar URL GitHub reports. Absent, or failing to load, draws the initial instead,
   * never the app's default portrait, which would make every reviewer the same stranger.
   */
  avatarUrl?: string
  verdict: ReviewerVerdict
}

/**
 * One reviewer's face, 24px: the photo, or the initial when there is none or it fails to
 * load. Dashed and stepped back while they have said nothing.
 */
export function ReviewerAvatar({ reviewer }: { reviewer: ReviewerVerdictEntry }) {
  // The URL that failed, and not a flag: a new URL for the same person is a new chance.
  const [broken, setBroken] = useState<string>()
  const pending = reviewer.verdict === 'pending'
  const src = reviewer.avatarUrl && reviewer.avatarUrl !== broken ? reviewer.avatarUrl : null

  if (pending && !src) {
    /* Drawn HERE rather than by `Avatar`: its `initials` fallback is an accent fill, and an
       outline with no fill is the whole point of this one. Same 24px box. */
    return (
      <span className="w-6 h-6 flex-shrink-0 flex items-center justify-center rounded-full border border-dashed border-ink/25 text-text-secondary">
        <Text size="2xs" weight="bold" tone="inherit">
          {(reviewer.login.trim()[0] ?? '?').toUpperCase()}
        </Text>
      </span>
    )
  }

  return (
    /* A wrapper only to hear the `<img>` fail: `Avatar` takes no handler, and React carries
       an image's error event up its own tree. */
    <span
      className="flex-shrink-0 flex"
      onErrorCapture={() => {
        if (reviewer.avatarUrl) setBroken(reviewer.avatarUrl)
      }}
    >
      <Avatar
        src={src}
        alt=""
        size="md"
        fallback="initials"
        name={reviewer.login}
        nativeTitle={false}
        className={pending ? 'border border-dashed border-ink/25 opacity-60' : ''}
      />
    </span>
  )
}
