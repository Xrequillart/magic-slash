import { useState } from 'react'
import { Avatar } from './Avatar'
import { PR_BADGE, type PRTone } from './prTones'
import { Text } from './Text'

/**
 * Who has been asked to review a pull request, and what each of them said — a face and
 * a word per person, on one wrapping row, or one under the other (`stacked`) with the
 * login spelled out, as the pull request card draws them down its right side.
 *
 * ONE VERDICT PER PERSON, THEIR LATEST. Not a timeline of reviews (the review threads
 * are that), and not one verdict for the PR (the card's badge is that): the question
 * this row answers is "who am I waiting on, and who has already answered".
 *
 * `pending` IS A PERSON TOO. A review that was requested and never posted is the
 * verdict a reader most needs to see, so it keeps its slot — drawn quieter, a dashed
 * outline where the others have a plate, because nobody has spoken yet.
 *
 * THE WORDS ARE THE CALLER'S. "Approved", "Changes", "Pending" need a catalogue, and
 * this folder has none; the colours are ours, so two surfaces listing reviewers cannot
 * disagree about what "changes requested" looks like.
 */

/** GitHub's review states, folded to the four a reader acts on. */
export type ReviewerVerdict = 'approved' | 'changes_requested' | 'commented' | 'pending'

/**
 * The pill each verdict wears, on `PR_BADGE`'s capsules.
 *
 * Changes requested is YELLOW and not red: it is a request to the author, not a broken
 * build, and red on this card already means a failed check or a conflict. Commented is
 * blue — something was said, nothing was decided. Pending is the neutral capsule.
 */
export const REVIEWER_VERDICT_TONE: Record<ReviewerVerdict, PRTone> = {
  approved: 'green',
  changes_requested: 'yellow',
  commented: 'blue',
  pending: 'neutral',
}

export interface ReviewerVerdictEntry {
  /** The GitHub login — the key, the tooltip and the initial when there is no photo. */
  login: string
  /**
   * The avatar URL GitHub reports. Absent, or failing to load, draws the initial instead
   * — never the app's default portrait, which would make every reviewer the same
   * stranger.
   */
  avatarUrl?: string
  verdict: ReviewerVerdict
}

export interface ReviewerVerdictsProps {
  /** The reviewers, in the order to draw them. The order is the caller's. */
  reviewers: ReviewerVerdictEntry[]
  /**
   * The word for each verdict, already translated — the board says "Changements",
   * "Approuvé", "En attente". Short: four of these share a 288px row.
   */
  labels: Record<ReviewerVerdict, string>
  /**
   * One reviewer per line, top to bottom, the login beside the face and the verdict at
   * the end of the line. Off: one wrapping row of faces and verdicts, the login in the
   * tooltip.
   */
  stacked?: boolean
  /** Margins and placement. Not the gap, the avatar size or the pills. */
  className?: string
}

export function ReviewerVerdicts({ reviewers, labels, stacked = false, className = '' }: ReviewerVerdictsProps) {
  // Photos that failed to load, by URL, so the row falls back to the initial rather than
  // drawing a broken box. By URL and not by login: a new URL for the same person is a
  // new chance to load.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())

  if (reviewers.length === 0) return null

  return (
    <div className={`${stacked ? 'flex flex-col gap-2' : 'flex flex-wrap items-center gap-x-3 gap-y-2'} ${className}`.trim()}>
      {reviewers.map((reviewer) => {
        const pending = reviewer.verdict === 'pending'
        const label = labels[reviewer.verdict]
        const src = reviewer.avatarUrl && !broken.has(reviewer.avatarUrl) ? reviewer.avatarUrl : null
        return (
          <span
            key={reviewer.login}
            className={`flex items-center gap-1.5 min-w-0 ${stacked ? 'w-full' : ''}`}
            title={`${reviewer.login} · ${label}`}
          >
            {pending && !src ? (
              /* The pending plate is drawn HERE rather than by `Avatar`: its `initials`
                 fallback is an accent fill, and an outline with no fill is the whole
                 point of this one. Same box (`md`, 24px) and the same one-letter rule. */
              <span className="w-6 h-6 flex-shrink-0 flex items-center justify-center rounded-full border border-dashed border-ink/25 text-text-secondary">
                <Text size="2xs" weight="bold" tone="inherit">
                  {(reviewer.login.trim()[0] ?? '?').toUpperCase()}
                </Text>
              </span>
            ) : (
              /* A wrapper only to hear the `<img>` fail — `Avatar` takes no handler, and
                 React carries an image's error event up its own tree. */
              <span
                className="flex-shrink-0 flex"
                onErrorCapture={() => {
                  if (!reviewer.avatarUrl) return
                  const url = reviewer.avatarUrl
                  setBroken((prev) => new Set(prev).add(url))
                }}
              >
                <Avatar
                  src={src}
                  alt=""
                  size="md"
                  fallback="initials"
                  name={reviewer.login}
                  nativeTitle={false}
                  /* A pending reviewer WITH a photo keeps the dashed outline, stepped
                     back. Inside the 24px box: preflight's border-box sizing. */
                  className={pending ? 'border border-dashed border-ink/25 opacity-60' : ''}
                />
              </span>
            )}
            {stacked && (
              <Text size="xs" tone="inherit" className={`flex-1 min-w-0 truncate ${pending ? 'text-text-secondary' : 'text-ink'}`}>
                {reviewer.login}
              </Text>
            )}
            <span
              className={`flex-shrink-0 h-5 inline-flex items-center px-2 rounded-lg text-[10px] font-semibold ${PR_BADGE[REVIEWER_VERDICT_TONE[reviewer.verdict]]}`}
            >
              {label}
            </span>
          </span>
        )
      })}
    </div>
  )
}
