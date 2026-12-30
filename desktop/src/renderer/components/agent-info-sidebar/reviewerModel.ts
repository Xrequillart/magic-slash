import type { StageTone } from '@ds/desktop/stage'
import type { MessageKey } from '../../i18n'
import type {
  PrReviewCommentLabel,
  PrReviewEvent,
  PrReviewRequirement,
  PRReviewerVerdict,
  RepositoryMetadata,
  TerminalMetadata,
  TerminalState,
  TrayQuestion,
} from '../../../types'
import { inThread } from '../../../types'
import { detectTicketProvider } from './utils'
import { normalizeTicketId } from '../../utils/taskAgents'

/**
 * WHERE A REVIEWER SESSION STANDS (#347): /magic:review on a colleague's PR, in five steps,
 * Reading, Comments, Posted, Approved and Merged. The review loops on Posted (the author
 * answers, the reviewer runs /magic:review again) until a run finds nothing to address: its
 * review is then an APPROVE, the PR moves to Approved, whose button merges it, and only a merged
 * (or closed) PR offers to close the session.
 *
 * PURE AND KEYS ONLY, for `stageModel.ts`'s reasons: the root Vitest suite has no React, and
 * the caller owns the words.
 *
 * TWO STATUSES FOR THE FIRST THREE STEPS; GitHub says the last two. The skill says `reviewing` then `reviewed`; what splits the
 * first in two is the question it asks before it posts. So the middle step exists exactly as
 * long as that question does, and a repository set to post on its own never shows it.
 * Once answered, the review still has to go out: `reviewProgress` holds the step meanwhile, so
 * the card never falls back to Reading.
 */

export type ReviewerStep = 1 | 2 | 3 | 4 | 5

export const REVIEWER_TOTAL = 5

/** The steps' names, in order. */
export const REVIEWER_STEP_NAMES: readonly MessageKey[] = [
  'agentInfo.reviewer.name.reading',
  'agentInfo.reviewer.name.comments',
  'agentInfo.reviewer.name.posted',
  'agentInfo.reviewer.name.approved',
  'agentInfo.reviewer.name.merged',
]

/**
 * THE AUTHOR PUSHED SINCE THE REVIEW (#406): what the watcher recorded of the PR's head, set
 * against the commit the review read. Undefined unless the session is `reviewed`, the PR is
 * still open, and both commits are known and differ: an older sheet without `headSha` never
 * offers anything. `count` only when it was counted from the commit this review read.
 */
export interface AuthorPush {
  count?: number
}

export function authorPush(repo: RepositoryMetadata | undefined, status: string): AuthorPush | undefined {
  if (status !== 'reviewed' || !repo) return undefined
  if (repo.prMerged || repo.prClosed || repo.prState === 'merged' || repo.prState === 'closed') return undefined
  const reviewed = repo.review?.result?.headSha
  if (!reviewed || !repo.prHeadSha || reviewed === repo.prHeadSha) return undefined
  const push = repo.prPushSinceReview
  return push?.from === reviewed && push.count ? { count: push.count } : {}
}

/**
 * How many of the review's posted comments the author answered, out of those a reply can be
 * read on (#406). Undefined when that is not known (the watcher has not read the threads yet, or
 * the PR has more threads than it reads), or when there is none to count.
 */
export function authorReplies(repo: RepositoryMetadata | undefined): { replied: number; total: number } | undefined {
  const result = repo?.review?.result
  const replied = repo?.prRepliedUrls
  if (result?.state !== 'posted' || !replied || repo?.prUnresolvedThreadCountIncomplete) return undefined
  const unknown = repo?.prReplyUnknownUrls ?? []
  const urls = result.comments.filter((comment) => comment.posted).map((comment) => comment.url).filter(inThread)
    .filter((url) => !unknown.includes(url))
  if (urls.length === 0) return undefined
  return { replied: urls.filter((url) => replied.includes(url)).length, total: urls.length }
}

/**
 * How far a round still `reviewing` has got: `drafted` once Claude's draft is in, `posting` once it
 * is on its way to GitHub (the skill's phase, or a sheet already marked posted). Undefined while
 * a PR of the session is still being read. A result older than its round counts for nothing.
 */
export type ReviewProgress = 'drafted' | 'posting'

export function reviewProgress(
  prs: readonly (RepositoryMetadata | undefined)[],
  phase: TerminalMetadata['phase'],
): ReviewProgress | undefined {
  const results = prs.map((pr) =>
    pr?.review && pr.review.receivedAt >= (pr.reviewStartedAt ?? 0) ? pr.review.result?.state : undefined)
  const drafted = results.includes('draft')
  const allOut = results.length > 0 && !drafted && results.every(Boolean)
  if (phase === 'posting' && (drafted || allOut || prs.length <= 1)) return 'posting'
  if (allOut && results.includes('posted')) return 'posting'
  return drafted || allOut ? 'drafted' : undefined
}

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
  /** The review the question would post is an APPROVE: nothing left to address. */
  approves?: true
  /** Step 4: the reviewer approved the open PR, the card offers to merge it. */
  approved?: true
  /** Step 5: the PR is merged or closed, the card offers to close the session. */
  finished?: true
  /** The author pushed since the review (#406): the card offers to review it again. */
  pushed?: true
  /** The author answered (pushed or replied): the card offers to review it again. */
  again?: true
  /** Past the reading with no question pending: Claude at work between the draft and the end. */
  underWay?: true
  /** Commits pushed since the review, when known. */
  commits?: number
  /** The author's replies to the posted comments, for the body's `{replied}` and `{total}`. */
  replies?: { replied: number; total: number }
}

export interface ReviewerStageInput {
  status: string
  state: TerminalState | undefined
  question: TrayQuestion | null | undefined
  /** How far the round got: `reviewProgress`. Only means something before `reviewed`. */
  progress?: ReviewProgress
  /** The PR's author, when the watcher knows. */
  author?: string
  /** `review.mode` is `post` for this repository: the skill will not ask. */
  postsAlone?: boolean
  /** The PR on screen has a number to name it by. */
  hasPr?: boolean
  /** The viewer's own verdict on that PR, on GitHub. */
  verdict?: PRReviewerVerdict
  /** The author pushed since the review: `authorPush`. Only means something once `reviewed`. */
  push?: AuthorPush
  /** The author's replies to the posted comments: `authorReplies`. */
  replies?: { replied: number; total: number }
  /** The PR is merged, or closed without a merge. */
  merged?: boolean
  closed?: boolean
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

/** The review the question would post is an APPROVE: its "Post all" says so, in either language. */
export function postsApproval(question: TrayQuestion, answers: ReviewAnswers): boolean {
  return /\bAPPROVE\b/.test(question.options[answers.post]?.description ?? '')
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

const PUSHED_TITLES: Record<'one' | 'other' | 'unknown', MessageKey> = {
  one: 'agentInfo.reviewer.pushed.title.one',
  other: 'agentInfo.reviewer.pushed.title.other',
  unknown: 'agentInfo.reviewer.pushed.title.unknown',
}
/** Without a known author, the sentence names nobody. */
const PUSHED_TITLES_ANON: Record<'one' | 'other' | 'unknown', MessageKey> = {
  one: 'agentInfo.reviewer.pushed.titleAnon.one',
  other: 'agentInfo.reviewer.pushed.titleAnon.other',
  unknown: 'agentInfo.reviewer.pushed.titleAnon.unknown',
}

/**
 * The step, and what its card says and offers.
 *
 * ANYTHING BUT `reviewed` IS READ AS `reviewing`: a status from another workflow on a reviewer
 * (the skill run on the user's own PR sends those) must not close the review.
 */
export function reviewerStage({
  status,
  state,
  question,
  progress,
  author,
  postsAlone,
  hasPr,
  verdict,
  push,
  replies,
  merged,
  closed,
}: ReviewerStageInput): ReviewerStage {
  // GitHub's word first: a merged or closed PR ends the review whatever the session says.
  if (status === 'reviewed' && (merged || closed)) {
    return {
      step: 5,
      tone: merged ? 'merged' : 'accent',
      eyebrowKey: 'agentInfo.stage.eyebrow.done',
      titleKey: merged ? 'agentInfo.reviewer.merged.title' : 'agentInfo.reviewer.closed.title',
      bodyKey: 'agentInfo.reviewer.merged.body',
      finished: true,
    }
  }

  if (status === 'reviewed' && verdict === 'approved') {
    return {
      step: 4,
      tone: 'success',
      eyebrowKey: 'agentInfo.stage.eyebrow.next',
      titleKey: 'agentInfo.reviewer.approved.title',
      bodyKey: 'agentInfo.reviewer.approved.body',
      approved: true,
    }
  }

  if (status === 'reviewed' && push) {
    const amount = push.count === undefined ? 'unknown' : push.count === 1 ? 'one' : 'other'
    return {
      step: 3,
      tone: 'accent',
      eyebrowKey: 'agentInfo.stage.eyebrow.next',
      titleKey: (author ? PUSHED_TITLES : PUSHED_TITLES_ANON)[amount],
      // Counts the answers only when there is something to count.
      ...(replies && replies.total > 0
        ? { bodyKey: replies.replied === 0 ? 'agentInfo.reviewer.pushed.body.none' : replies.replied === 1 ? 'agentInfo.reviewer.pushed.body.one' : 'agentInfo.reviewer.pushed.body.other', replies }
        : {}),
      pushed: true,
      again: true,
      ...(push.count !== undefined ? { commits: push.count } : {}),
    }
  }

  // Replied without pushing: there is something to read again.
  if (status === 'reviewed' && replies && replies.replied > 0) {
    return {
      step: 3,
      tone: 'accent',
      eyebrowKey: 'agentInfo.stage.eyebrow.next',
      titleKey: author
        ? replies.replied === 1 ? 'agentInfo.reviewer.answered.title.one' : 'agentInfo.reviewer.answered.title.other'
        : replies.replied === 1 ? 'agentInfo.reviewer.answered.titleAnon.one' : 'agentInfo.reviewer.answered.titleAnon.other',
      bodyKey: 'agentInfo.reviewer.answered.body',
      replies,
      again: true,
    }
  }

  // Posted, and the author has done nothing since: the review waits on them. No "review again"
  // yet, it would read the same PR.
  if (status === 'reviewed') {
    return {
      step: 3,
      tone: 'warning',
      eyebrowKey: 'agentInfo.reviewer.eyebrow.author',
      // What GitHub holds, and nothing more: the status is the same when nothing was posted.
      titleKey: hasPr
        ? (verdict && POSTED_TITLES[verdict]) ?? 'agentInfo.reviewer.posted.titleOn'
        : 'agentInfo.reviewer.posted.title',
      bodyKey: replies && replies.total > 0
        ? 'agentInfo.reviewer.posted.bodyNoReply'
        : author ? 'agentInfo.reviewer.posted.body' : 'agentInfo.reviewer.posted.bodyAnon',
      ...(replies && replies.total > 0 ? { replies } : {}),
    }
  }

  // The step the round got to, whatever stops it there. A repository that posts on its own goes
  // from its draft straight to posting.
  const posting = progress === 'posting' || (progress === 'drafted' && postsAlone === true)
  const reached: ReviewerStep = posting ? 3 : progress ? 2 : 1
  const underWay: Pick<ReviewerStage, 'underWay'> = progress ? { underWay: true } : {}

  if (state === 'error') {
    return {
      step: reached,
      ...underWay,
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
    // Nothing to address: the post is an approval, and the button says so.
    if (postsApproval(question, answers)) {
      return {
        ...asked,
        answers,
        ...(count !== undefined ? { count } : {}),
        approves: true,
        titleKey: 'agentInfo.reviewer.comments.titleApprove',
        bodyKey: count ? 'agentInfo.reviewer.comments.bodyApprove' : 'agentInfo.reviewer.comments.bodyApproveNone',
        postKey: 'agentInfo.reviewer.comments.approve',
      }
    }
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
      step: reached,
      ...underWay,
      tone: 'accent',
      eyebrowKey: 'agentInfo.stage.eyebrow.waiting',
      titleKey: 'agentInfo.reviewer.reading.waitingTitle',
      bodyKey: 'agentInfo.reviewer.reading.waitingBody',
    }
  }

  if (posting) {
    return {
      step: 3,
      ...underWay,
      tone: 'accent',
      eyebrowKey: NOW,
      titleKey: 'agentInfo.reviewer.posting.title',
      bodyKey: 'agentInfo.reviewer.posting.body',
    }
  }

  // The draft is in, and its question is not asked yet or was just answered.
  if (progress) {
    return { step: 2, ...underWay, tone: 'accent', eyebrowKey: NOW, titleKey: 'agentInfo.reviewer.drafted.title' }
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
/**
 * The name of a reviewer session WITHOUT a title of its own (a review started before the skill
 * named it): what its right column heads with, the ticket's title or else the PR's. Undefined for
 * any other session, or a review with nothing read yet: the agent's own name stays.
 */
export function reviewerSessionTitle(metadata: { type?: string; repositoryMetadata?: Record<string, RepositoryMetadata> } | undefined): string | undefined {
  if (metadata?.type !== 'reviewer') return undefined
  const pr = Object.values(metadata.repositoryMetadata ?? {}).find(isReviewedPr)
  return reviewSubject(pr, {}).title || undefined
}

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

export interface ReviewResultRow {
  labelKey: MessageKey
  /** What a minor comment is about, for `labelKey`'s `{kind}`. */
  kind?: string
  tone: 'red' | 'yellow' | 'blue' | 'neutral'
  /** `retry.ts:41`, `retry.ts` for a whole file, absent for the whole PR. */
  location?: string
  text: string
  /** Absent in a draft. */
  postedKey?: MessageKey
  /** The ink of `postedKey`, when it is not the plain "Posted" (#406). */
  postedTone?: 'accent' | 'neutral'
  /** The comment on GitHub, for a posted one. */
  url?: string
  /** A comment that did not go out. */
  muted: boolean
}

export interface ReviewResultView {
  /** The heading's far end: `{count}` comments, `{posted}` of `{total}`, or `{replied}` of `{threads}`. */
  valueKey: MessageKey
  valueParams: { count: number; posted: number; total: number; replied: number; threads: number }
  tone: 'orange' | 'green' | 'neutral'
  verdictKey: MessageKey
  verdictTone: 'orange' | 'green' | 'ink'
  /** Under the verdict. With `sentAt`, its `{time}` is how long ago that was. */
  noteKey: MessageKey
  sentAt?: number
  /** Implemented out of checked requirements. Absent when nothing was checked. */
  requirements?: { covered: number; total: number }
  /** Out of 10. Absent when the score is off. */
  confidence?: number
  rows: ReviewResultRow[]
}

const EVENT_VERDICTS: Record<PrReviewEvent, { key: MessageKey; tone: ReviewResultView['verdictTone'] }> = {
  approve: { key: 'agentInfo.reviewer.claude.verdict.approved', tone: 'green' },
  'request-changes': { key: 'agentInfo.reviewer.claude.verdict.changes', tone: 'orange' },
  comment: { key: 'agentInfo.reviewer.claude.verdict.comment', tone: 'ink' },
}

const COMMENT_LABELS: Record<PrReviewCommentLabel, { key: MessageKey; tone: ReviewResultRow['tone'] }> = {
  'to-address': { key: 'agentInfo.reviewer.claude.label.toAddress', tone: 'red' },
  minor: { key: 'agentInfo.reviewer.claude.label.minor', tone: 'yellow' },
  question: { key: 'agentInfo.reviewer.claude.label.question', tone: 'blue' },
  nit: { key: 'agentInfo.reviewer.claude.label.nit', tone: 'neutral' },
  general: { key: 'agentInfo.reviewer.claude.label.general', tone: 'neutral' },
}

/**
 * Claude's review of this PR: its draft, then what went out (#349). Undefined while there is
 * none, and while Claude reads again: a result received before this round began is the previous
 * one's, and goes when the new round starts.
 *
 * A FAILED POST NEVER SAYS "POSTED": the file reader keeps `posted` only on a posted review.
 */
export function reviewResultView(
  pr: RepositoryMetadata | undefined,
  scoreShown: boolean,
  /** The session's status: once the author pushed since the review, the rows say who answered (#406). */
  status = '',
): ReviewResultView | undefined {
  const review = pr?.review
  const result = review?.result
  if (!review || !result || review.receivedAt < (pr?.reviewStartedAt ?? 0)) return undefined
  const { state } = result
  const pushed = authorPush(pr, status) !== undefined
  const replies = pushed ? authorReplies(pr) : undefined
  const sentOnes = state === 'posted' ? result.comments.filter((comment) => comment.posted) : []
  // Once the author pushed, only what went out is listed: what stayed back has nothing to answer.
  const comments = pushed && state === 'posted' ? sentOnes : result.comments
  const posted = sentOnes.length
  const total = result.comments.length
  const verdict = state === 'not-posted'
    ? { key: 'agentInfo.reviewer.claude.verdict.notPosted' as MessageKey, tone: 'ink' as const }
    : EVENT_VERDICTS[result.verdict ?? 'comment']
  const checked = requirementsView(pr)
  return {
    valueKey: total === 0
      ? 'agentInfo.reviewer.claude.value.none'
      : replies
        ? replies.replied === 0 ? 'agentInfo.reviewer.claude.value.replies.none' : replies.replied === 1 ? 'agentInfo.reviewer.claude.value.replies.one' : 'agentInfo.reviewer.claude.value.replies.other'
        : state === 'posted'
          ? 'agentInfo.reviewer.claude.value.posted'
          : total === 1 ? 'agentInfo.reviewer.claude.value.count.one' : 'agentInfo.reviewer.claude.value.count.other',
    valueParams: { count: total, posted, total, replied: replies?.replied ?? 0, threads: replies?.total ?? 0 },
    tone: state === 'draft' ? 'orange' : state === 'posted' ? 'green' : 'neutral',
    verdictKey: verdict.key,
    verdictTone: verdict.tone,
    noteKey: state === 'draft'
      ? 'agentInfo.reviewer.claude.note.proposed'
      : state === 'posted' ? 'agentInfo.reviewer.claude.note.sent' : 'agentInfo.reviewer.claude.note.nothing',
    ...(state === 'posted' ? { sentAt: review.receivedAt } : {}),
    ...(checked?.covered !== undefined ? { requirements: { covered: checked.covered, total: checked.total } } : {}),
    ...(scoreShown && result.confidence !== undefined ? { confidence: result.confidence } : {}),
    rows: comments.map((comment) => {
      const label = COMMENT_LABELS[comment.label]
      const kind = comment.label === 'minor' ? comment.kind : undefined
      const sent = state === 'posted' && comment.posted === true
      // Who answered, once the author pushed; a comment no reply can be read on stays "Posted".
      const answer = sent && replies && inThread(comment.url) && !pr?.prReplyUnknownUrls?.includes(comment.url)
        ? pr?.prRepliedUrls?.includes(comment.url)
          ? { postedKey: (pr.prAuthor ? 'agentInfo.reviewer.claude.repliedBy' : 'agentInfo.reviewer.claude.replied') as MessageKey, postedTone: 'accent' as const }
          : { postedKey: 'agentInfo.reviewer.claude.noReply' as MessageKey, postedTone: 'neutral' as const }
        : undefined
      return {
        labelKey: kind ? 'agentInfo.reviewer.claude.label.minorKind' : label.key,
        ...(kind ? { kind } : {}),
        tone: label.tone,
        ...(comment.path ? { location: comment.line ? `${comment.path}:${comment.line}` : comment.path } : {}),
        text: comment.text,
        ...(state !== 'draft'
          ? answer ?? { postedKey: sent ? 'agentInfo.reviewer.claude.posted' : 'agentInfo.reviewer.claude.notPosted' }
          : {}),
        ...(sent && comment.url ? { url: comment.url } : {}),
        muted: state !== 'draft' && !sent,
      }
    }),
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
  /** The session's status: a PR the author pushed to since the review says so first (#406). */
  status = '',
): { key: MessageKey; params: { pr: string; count: number }; alert?: 'orange' } | undefined {
  const number = repo?.prUrl?.match(/\/pull\/(\d+)/)?.[1]
  if (!number || !isReviewedPr(repo)) return undefined
  const pr = `#${number}`
  const params = { pr, count: stage.count ?? 0 }
  // A question that names no PR is this one's only when there is no other to mistake it for.
  if (stage.step === 2 && !stage.underWay && (stage.askedPr ? stage.askedPr === pr : !severalPrs)) {
    const key: MessageKey =
      stage.count === undefined
        ? 'agentInfo.reviewer.repo.asking'
        : stage.count === 1
          ? 'agentInfo.reviewer.repo.toApprove.one'
          : 'agentInfo.reviewer.repo.toApprove.other'
    return { key, params, alert: 'orange' }
  }
  // New commits to review come before the verdict they make out of date.
  if (authorPush(repo, status)) return { key: 'agentInfo.reviewer.repo.newCommits', params }
  // While reviewing, a verdict given before this round began says nothing of it.
  const mine = repo?.prReviewerList?.find((reviewer) => reviewer.isViewer)
  const reviewing = stage.step < 3 || stage.underWay === true
  const previousRound =
    reviewing && mine?.submittedAt !== undefined && Date.parse(mine.submittedAt) < (repo?.reviewStartedAt ?? 0)
  switch (previousRound ? undefined : mine?.verdict) {
    case 'approved':
      return { key: 'agentInfo.reviewer.repo.approved', params }
    case 'changes_requested':
      return { key: 'agentInfo.reviewer.repo.changes', params }
    case 'commented':
      return { key: 'agentInfo.reviewer.repo.commented', params }
    default:
      return { key: reviewing ? 'agentInfo.reviewer.repo.reading' : 'agentInfo.reviewer.repo.reviewed', params }
  }
}
