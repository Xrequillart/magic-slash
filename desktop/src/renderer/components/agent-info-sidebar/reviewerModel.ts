import type { StageTone } from '@ds/desktop/stage'
import type { MessageKey } from '../../i18n'
import type { PrReviewRequirement, PRReviewerVerdict, RepositoryMetadata, TerminalState, TrayQuestion } from '../../../types'
import { detectTicketProvider } from './utils'
import { normalizeTicketId } from '../../utils/taskAgents'

/**
 * WHERE A REVIEWER SESSION STANDS (#347): /magic:review on a colleague's PR, in three steps,
 * Reading, Comments and Posted.
 *
 * PURE AND KEYS ONLY, for `stageModel.ts`'s reasons: the root Vitest suite has no React, and
 * the caller owns the words.
 *
 * TWO STATUSES FOR THREE STEPS. The skill says `reviewing` then `reviewed`; what splits the
 * first in two is the question it asks before it posts. So the middle step exists exactly as
 * long as that question does, and a repository set to post on its own never shows it.
 */

export type ReviewerStep = 1 | 2 | 3

export const REVIEWER_TOTAL = 3

/** The steps' names, in order. */
export const REVIEWER_STEP_NAMES: readonly MessageKey[] = [
  'agentInfo.reviewer.name.reading',
  'agentInfo.reviewer.name.comments',
  'agentInfo.reviewer.name.posted',
]

export interface ReviewerStage {
  step: ReviewerStep
  tone: StageTone
  eyebrowKey: MessageKey
  titleKey: MessageKey
  bodyKey?: MessageKey
  /** The comments waiting for a yes, when the question says how many. */
  count?: number
  /** The PR the question is about, `#527`, when it names one. */
  askedPr?: string
  /** The options the two buttons stand for. Absent: no button, the answer is given in the chat. */
  answers?: ReviewAnswers
  /** The button that posts. Only with `answers`. */
  postKey?: MessageKey
}

export interface ReviewerStageInput {
  status: string
  state: TerminalState | undefined
  question: TrayQuestion | null | undefined
  /** The PR's author, when the watcher knows. */
  author?: string
  /** `review.mode` is `post` for this repository: the skill will not ask. */
  postsAlone?: boolean
  /** The PR on screen has a number to name it by. */
  hasPr?: boolean
  /** The viewer's own verdict on that PR, on GitHub. */
  verdict?: PRReviewerVerdict
}

/**
 * The two answers the buttons give, as /magic:review words them in each language
 * (`MSG_REVIEW_ASK` in its `references/messages.md`; a test holds them to it).
 */
export const POST_LABELS: readonly string[] = ['Post all', 'Tout poster']
export const POST_NOTHING_LABELS: readonly string[] = ['Post nothing', 'Ne rien poster']

export interface ReviewAnswers {
  post: number
  nothing: number
}

/** A label without what Claude may add to it: its case, a "(Recommended)". */
const plain = (label: string) => label.replace(/\([^)]*\)/g, '').trim().toLowerCase()

/**
 * WHICH OPTIONS THE TWO BUTTONS PICK, or undefined when this question is not one they can
 * answer: several questions, several choices, one the app cannot type into, or one that does
 * not offer both answers.
 *
 * BY LABEL AND NEVER BY PLACE. The question has four options and the model writes them: a
 * reordered list answered by position would post a review its reader asked to keep.
 */
export function reviewAnswers(question: TrayQuestion | null | undefined): ReviewAnswers | undefined {
  if (!question || question.kind !== 'ask' || question.unsupported || question.multiSelect) return undefined
  if (question.questions && question.questions.length !== 1) return undefined
  const find = (labels: readonly string[]) => {
    const wanted = labels.map(plain)
    return question.options.findIndex((option) => wanted.includes(plain(option.label)))
  }
  const post = find(POST_LABELS)
  const nothing = find(POST_NOTHING_LABELS)
  return post >= 0 && nothing >= 0 ? { post, nothing } : undefined
}

/** "The 4 comments, as a REQUEST_CHANGES review." Undefined when the sentence counts nothing. */
export function commentCount(question: TrayQuestion, answers: ReviewAnswers): number | undefined {
  const figure = question.options[answers.post]?.description?.match(/^\s*(?:the|les?)\s+(\d+)\b/i)?.[1]
  return figure && Number(figure) > 0 ? Number(figure) : undefined
}

/** The PR a question names: "What do I post on PR #527?". */
function prIn(question: TrayQuestion): string | undefined {
  return question.prompt.match(/#\d+/)?.[0]
}

const NOW: MessageKey = 'agentInfo.stage.eyebrow.now'

/** The closing title for a verdict that decides something; any other only says the review is done. */
const POSTED_TITLES: Partial<Record<PRReviewerVerdict, MessageKey>> = {
  approved: 'agentInfo.reviewer.posted.titleApproved',
  changes_requested: 'agentInfo.reviewer.posted.titleChanges',
}

/**
 * The step, and what its card says and offers.
 *
 * ANYTHING BUT `reviewed` IS READ AS `reviewing`: a status from another workflow on a reviewer
 * (the skill run on the user's own PR sends those) must not close the review.
 */
export function reviewerStage({ status, state, question, author, postsAlone, hasPr, verdict }: ReviewerStageInput): ReviewerStage {
  if (status === 'reviewed') {
    return {
      step: 3,
      tone: 'success',
      eyebrowKey: 'agentInfo.stage.eyebrow.done',
      // What GitHub holds, and nothing more: the status is the same when nothing was posted.
      titleKey: hasPr
        ? (verdict && POSTED_TITLES[verdict]) ?? 'agentInfo.reviewer.posted.titleOn'
        : 'agentInfo.reviewer.posted.title',
      bodyKey: 'agentInfo.reviewer.posted.body',
    }
  }

  if (state === 'error') {
    return {
      step: 1,
      tone: 'danger',
      eyebrowKey: NOW,
      titleKey: 'agentInfo.stage.error.title',
      bodyKey: 'agentInfo.stage.error.body',
    }
  }

  // A permission prompt is not the question: it can come at any moment of the reading.
  if (question?.kind === 'ask') {
    const asked: Pick<ReviewerStage, 'step' | 'tone' | 'eyebrowKey' | 'askedPr'> = {
      step: 2,
      tone: 'warning',
      // The eyebrow of a question the buttons can answer.
      eyebrowKey: 'agentInfo.stage.eyebrow.goAhead',
      askedPr: prIn(question),
    }
    const answers = reviewAnswers(question)
    if (!answers) {
      return {
        ...asked,
        eyebrowKey: 'agentInfo.stage.eyebrow.waiting',
        titleKey: 'agentInfo.reviewer.comments.titleAsking',
        bodyKey: 'agentInfo.reviewer.comments.bodyAsking',
      }
    }
    const count = commentCount(question, answers)
    if (count === undefined) {
      return {
        ...asked,
        answers,
        titleKey: 'agentInfo.reviewer.comments.titleNone',
        bodyKey: 'agentInfo.reviewer.comments.bodyNone',
        postKey: 'agentInfo.reviewer.comments.postNone',
      }
    }
    return {
      ...asked,
      answers,
      count,
      titleKey: count === 1 ? 'agentInfo.reviewer.comments.title.one' : 'agentInfo.reviewer.comments.title.other',
      bodyKey: 'agentInfo.reviewer.comments.body',
      postKey: count === 1 ? 'agentInfo.reviewer.comments.post.one' : 'agentInfo.reviewer.comments.post.other',
    }
  }

  // Stopped before the end: on a permission, on "Edit first", or on a turn cut short.
  if (state !== 'working') {
    return {
      step: 1,
      tone: 'accent',
      eyebrowKey: 'agentInfo.stage.eyebrow.waiting',
      titleKey: 'agentInfo.reviewer.reading.waitingTitle',
      bodyKey: 'agentInfo.reviewer.reading.waitingBody',
    }
  }

  return {
    step: 1,
    tone: 'accent',
    eyebrowKey: NOW,
    titleKey: author ? 'agentInfo.reviewer.reading.titleBy' : 'agentInfo.reviewer.reading.title',
    bodyKey: postsAlone ? 'agentInfo.reviewer.reading.bodyPosts' : 'agentInfo.reviewer.reading.body',
  }
}

/**
 * Whether this entry is a PR under review: there is one, and it is not known to be the user's
 * own (a session can have opened a PR before it reviewed somebody else's).
 */
export function isReviewedPr(repo: RepositoryMetadata | undefined): boolean {
  return Boolean(repo?.prUrl) && repo?.prAuthoredByViewer !== true
}

/**
 * The rows of the repository menu: the attached repositories, then any PR under review whose
 * repository is not configured here, so it cannot be attached. A configured one that is not
 * attached was detached by its reader: its PR leaves with it.
 */
export function reviewerRepoIds(
  attached: readonly string[],
  byRepo: Record<string, RepositoryMetadata> | undefined,
  isConfigured: (path: string) => boolean,
): string[] {
  const others = Object.entries(byRepo ?? {})
    .filter(([id, repo]) => !attached.includes(id) && !isConfigured(id) && isReviewedPr(repo))
    .map(([id]) => id)
  return [...attached, ...others]
}

/**
 * The repository to show: the reader's pick, unless a review started since, then the PR whose
 * review started last, then the first row.
 */
export function shownReview(
  rowIds: readonly string[],
  byRepo: Record<string, RepositoryMetadata> | undefined,
  pick: { path: string; at: number } | undefined,
): string | undefined {
  const startedAt = (id: string) => byRepo?.[id]?.reviewStartedAt ?? 0
  const latest = rowIds
    .filter((id) => isReviewedPr(byRepo?.[id]))
    .reduce<string | undefined>((best, id) => (best === undefined || startedAt(id) > startedAt(best) ? id : best), undefined)
  if (pick && rowIds.includes(pick.path) && (latest === undefined || pick.at >= startedAt(latest))) return pick.path
  return latest ?? rowIds[0]
}

export interface ReviewSubject {
  title: string
  /** The ticket's own words, or a sentence naming the PR. */
  description?: { text: string } | { key: MessageKey; params: { pr: string; author: string } }
  /** The ticket's card. Absent without a ticket, or without an address for the click to open. */
  ticket?: { tracker: 'jira' | 'github'; ticketId: string; title: string; status?: string; url: string }
}

/**
 * What the header names: the ticket the PR delivers, else the PR itself, else the session.
 *
 * THE TICKET COMES FROM THE REVIEW'S SHEET, never from `metadata.ticketId`: that one says which
 * ticket a session WORKS on, and a reviewer works on none.
 */
export function reviewSubject(
  pr: RepositoryMetadata | undefined,
  session: { title?: string; description?: string },
): ReviewSubject {
  const ticket = pr?.review?.ticket
  if (!ticket) {
    const number = pr?.prUrl?.match(/\/pull\/(\d+)/)?.[1]
    return {
      title: pr?.prTitle || session.title || '',
      description: number
        ? {
            key: pr?.prAuthor ? 'agentInfo.reviewer.prBy' : 'agentInfo.reviewer.pr',
            params: { pr: `#${number}`, author: pr?.prAuthor ?? '' },
          }
        : session.description ? { text: session.description } : undefined,
    }
  }
  const { title, description, status, url } = ticket
  const id = normalizeTicketId(ticket.id)
  const tracker = detectTicketProvider(id) ?? (url?.startsWith('https://github.com/') ? 'github' : 'jira')
  return {
    title,
    description: description ? { text: description } : undefined,
    ticket: url ? { tracker, ticketId: /^\d+$/.test(id) ? `#${id}` : id, title, status, url } : undefined,
  }
}

export interface RequirementsView {
  titleKey: MessageKey
  total: number
  /** How many are implemented. Absent while nothing has been checked. */
  covered?: number
  items: PrReviewRequirement[]
}

/**
 * What was asked of this PR, and how its code answers once checked. Undefined with nothing to
 * list: no card, rather than an empty one.
 *
 * Verdicts received before this round began are the previous one's: the requirements stay, their
 * marks go until the code has been checked again.
 */
export function requirementsView(pr: RepositoryMetadata | undefined): RequirementsView | undefined {
  const review = pr?.review
  if (!review || review.requirements.length === 0) return undefined
  const stale = review.receivedAt < (pr?.reviewStartedAt ?? 0)
  const items: PrReviewRequirement[] = stale ? review.requirements.map(({ text }) => ({ text })) : review.requirements
  return {
    titleKey: review.source === 'ticket' ? 'agentInfo.reviewer.requirements.ticket' : 'agentInfo.reviewer.requirements.pr',
    total: items.length,
    covered: items.some((item) => item.verdict)
      ? items.filter((item) => item.verdict === 'implemented').length
      : undefined,
    items,
  }
}

/** The viewer's own line among the PR's reviewers. */
export function viewerVerdict(repo: RepositoryMetadata | undefined): PRReviewerVerdict | undefined {
  return repo?.prReviewerList?.find((reviewer) => reviewer.isViewer)?.verdict
}

/**
 * Where ONE review stands, for its row in the repository menu: the question waiting on it
 * first, then the verdict GitHub holds, then the session's status. One status covers every PR
 * of the session, so it is what the verdict overrides: the first of two reviews is already out
 * while the second is being read.
 */
export function reviewStanding(
  repo: RepositoryMetadata | undefined,
  stage: ReviewerStage,
  severalPrs: boolean,
): { key: MessageKey; params: { pr: string; count: number }; alert?: 'orange' } | undefined {
  const number = repo?.prUrl?.match(/\/pull\/(\d+)/)?.[1]
  if (!number || !isReviewedPr(repo)) return undefined
  const pr = `#${number}`
  const params = { pr, count: stage.count ?? 0 }
  // A question that names no PR is this one's only when there is no other to mistake it for.
  if (stage.step === 2 && (stage.askedPr ? stage.askedPr === pr : !severalPrs)) {
    const key: MessageKey =
      stage.count === undefined
        ? 'agentInfo.reviewer.repo.asking'
        : stage.count === 1
          ? 'agentInfo.reviewer.repo.toApprove.one'
          : 'agentInfo.reviewer.repo.toApprove.other'
    return { key, params, alert: 'orange' }
  }
  // While reviewing, a verdict given before this round began says nothing of it.
  const mine = repo?.prReviewerList?.find((reviewer) => reviewer.isViewer)
  const previousRound =
    stage.step !== 3 && mine?.submittedAt !== undefined && Date.parse(mine.submittedAt) < (repo?.reviewStartedAt ?? 0)
  switch (previousRound ? undefined : mine?.verdict) {
    case 'approved':
      return { key: 'agentInfo.reviewer.repo.approved', params }
    case 'changes_requested':
      return { key: 'agentInfo.reviewer.repo.changes', params }
    case 'commented':
      return { key: 'agentInfo.reviewer.repo.commented', params }
    default:
      return { key: stage.step === 3 ? 'agentInfo.reviewer.repo.reviewed' : 'agentInfo.reviewer.repo.reading', params }
  }
}
