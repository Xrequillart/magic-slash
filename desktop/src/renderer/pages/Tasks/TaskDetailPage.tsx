import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ArrowLeft, BotMessageSquare, ExternalLink, MessagesSquare, Play, Unlink } from '@ds/desktop/icons'
import type {
  PlanTicketOrigin,
  TicketComment,
  JiraTaskIssue,
  JiraTaskIssueDetail,
  JiraTaskStatusError,
  PRStatusError,
  TaskIssue,
  TaskIssueDetail,
} from '../../../types'
import { isJiraStatusError, isPRStatusError } from '../../../types'
import { useLocale, useT, type Translate } from '../../i18n'
import {
  Banner,
  Button,
  ButtonIcon,
  CommentCard,
  CopyButton,
  Label,
  Loader,
  MetaBlock,
  PersonLine,
  ProgressBar,
  RailPage,
  StickyBar,
  Text,
  TicketDocument,
  TrackerBadge,
} from '@ds/desktop'
import MarkdownView from '../../components/file-preview/MarkdownView'
import { JiraEpicBadge, JiraErrorLines, JiraPriorityWord, JiraStatusPill, StateChip, TaskErrorLines } from './parts'
import { useTaskAgent, type TaskAgentRepo } from '../../hooks/useTaskAgent'
import { findAgentTerminalId, terminalAgentSignature } from '../../utils/taskAgents'
import { useStore } from '../../store'
import { discussAgentTitle, discussPrompt } from '../../utils/discussPrompt'
import { planLabel } from '../../utils/planRows'

/**
 * One ticket, given the whole page — the Tasks page's second view, not a panel
 * beside its first.
 *
 * TWO TICKETS, in fact: a GitHub issue and a Jira sprint ticket, discriminated by
 * `tracker`. They are one page and not two because everything that makes this a
 * PAGE is common to both — the pinned bar that takes over from the title, the
 * rail of facts, the sweep it arrives on, the Escape that goes back — while
 * what differs is the identity (a number against a key), the read behind it, and
 * the blocks of metadata in the rail. Two components would have been two
 * copies of the chrome, drifting.
 *
 * This started as a 500px right-hand column and the width was the problem: an
 * issue body is prose with headings, code blocks and tables in it, and 500px
 * turned every one of those into a column two words wide. So the list steps
 * aside instead: the switch is the `SweepPane` sub-page idiom the settings
 * repository detail already uses, and this is the page that arrives.
 *
 * THE FACTS ARE DOWN THE LEFT AND THE TICKET IS A DOCUMENT. It was GitHub's anatomy
 * before: the state and the epic under the title, the people in cards on the right, and
 * half of it repeated in that column once the title had scrolled away. The rail holds
 * every field once and never moves, so nothing has to be said twice, and what is left
 * beside it is a title, a description and the replies.
 *
 * No scroll container of its own: the Tasks page's pane is the one scrolling
 * element, which is what lets the sweep animate a page taller than the frame.
 */

/**
 * The pinned bar's height, and therefore the page's top inset.
 *
 * 48 around a 32px button leaves 8px a side, which is the rail's own top inset: the two
 * columns start on one line.
 *
 * The scroll observer's `rootMargin`, which decides when the bar takes the title over,
 * is derived from it.
 */
const TOP_BAR_H = 48

/**
 * "24 Aug 2026" — a written month, not `08/24/2026`.
 *
 * Day-and-month digits alone are ambiguous across the two locales this app ships
 * in, and unlike the settings pages' compact dates this one sits in a sentence
 * with room for the word. Empty for a date that will not parse, so the byline
 * around it drops the date rather than printing "Invalid Date".
 */
function formatIssueDate(iso: string, locale: string): string {
  const at = new Date(iso).getTime()
  if (Number.isNaN(at)) return ''
  return new Date(at).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * "24 Aug 2026, 14:32" — `formatIssueDate` plus the clock, for a comment.
 *
 * The time is not decoration here. A ticket is opened once, so the day is enough to
 * place it; a conversation happens within days and often within one, and a thread
 * whose every entry reads "24 Aug 2026" cannot be followed at all. `timeStyle`
 * rather than a hand-built `HH:mm`, so a locale that writes 2:32 PM gets to.
 */
function formatCommentDate(iso: string, locale: string): string {
  const at = new Date(iso).getTime()
  if (Number.isNaN(at)) return ''
  return new Date(at).toLocaleString(locale, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

/**
 * The parent issue, as a link when there is one to make.
 *
 * `url` rides along in the list query rather than being spelled out from this
 * issue's own address: GitHub's sub-issues can be tracked across repositories, so
 * swapping the number in `.../issues/233` would silently point at the wrong repo's
 * #232. A parent GitHub reported without a url is still named, just not clickable —
 * which is why the field is optional rather than the parent being dropped.
 */
function ParentLink({ parent }: { parent: NonNullable<TaskIssue['parent']> }) {
  const { url } = parent

  if (!url) {
    return (
      <Text tone="secondary" className="min-w-0 break-words">
        {`#${parent.number} — ${parent.title}`}
      </Text>
    )
  }

  return (
    <button
      onClick={() => window.electronAPI.shell.openExternal(url)}
      title={parent.title}
      className="group text-left min-w-0 break-words bg-transparent border-none p-0 cursor-pointer"
    >
      <Text tone="inherit" className="text-accent/80 group-hover:text-accent">{`#${parent.number}`}</Text>{' '}
      <Text tone="secondary" className="group-hover:underline">{parent.title}</Text>
    </button>
  )
}

/** "there are none", said rather than left blank — an empty block reads as "not loaded yet". */
function NoneYet({ t }: { t: Translate }) {
  return <Text tone="secondary" className="opacity-40">{t('tasks.detail.none')}</Text>
}

/**
 * The ticket's body, or the reason it is not there yet.
 *
 * The failure arrives ALREADY WORDED, as a node, rather than as an error this
 * component looks up. The two trackers fail into two different named unions with
 * two different tables behind them — a Jira error code is not a member of
 * `ERROR_KEYS` and would render two blank lines through it — so the caller, which
 * is the side that knows which read it made, picks the table. What stays here is
 * the box, the loader and the empty state, which are the same either way.
 *
 * `document` rather than `panel` markdown: this is the variant for markdown with
 * a page to itself, and a full-width ticket body is exactly that.
 */
function DetailBody({
  content,
  errorLines,
  loading,
  t,
}: {
  /** The markdown to render. `''` for a ticket with no description, and while the read is out. */
  content: string
  /** The read's failure, worded by whichever tracker's table owns it. Null when there is none. */
  errorLines: ReactNode
  loading: boolean
  t: Translate
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2">
        <Loader tone="accent" />
        <Text size="sm" tone="secondary">{t('tasks.detail.loading')}</Text>
      </div>
    )
  }

  if (errorLines) return <>{errorLines}</>

  if (!content) {
    return <Text size="sm" tone="secondary" className="opacity-40">{t('tasks.detail.emptyBody')}</Text>
  }

  return <MarkdownView content={content} variant="document" />
}

/**
 * Which tracker a ticket came from, as the several pieces of this page that branch on
 * it take it.
 *
 * The same two values `TaskDetailPageProps` is discriminated on, named once so the
 * components below the discriminated union can be given it as a plain prop. They are
 * past the point where narrowing is available — a `CommentCard` holds a comment, not
 * an issue — and still need to know, because a login wears an `@` and a display name
 * does not.
 */
type TaskTracker = 'github' | 'jira'

/**
 * One comment — `CommentCard` from `@ds/desktop`, with this page's words in it.
 *
 * What is left here is the half a design system may not hold: which tracker decorates a
 * name with an `@`, and every string.
 */
function TicketComment({
  comment,
  tracker,
  locale,
  t,
}: {
  comment: TicketComment
  tracker: TaskTracker
  locale: string
  t: Translate
}) {
  const postedOn = formatCommentDate(comment.createdAt, locale)
  const editedOn = comment.updatedAt ? formatCommentDate(comment.updatedAt, locale) : ''

  return (
    <CommentCard
      // Both trackers report an author for every comment a person wrote; the ones they do
      // not are an app posting through Jira's API or a GitHub account since deleted, and
      // "commented" with nobody in front of it is not a sentence — so the card falls back
      // to naming the field instead.
      //
      // The `@` on the GitHub half only, matching the issue's own byline above the thread:
      // a login is a handle and wears one everywhere in that product, while "Ada Lovelace"
      // is a name and `@Ada Lovelace` reads as a mention of an account that does not exist.
      // The decoration is the caller's for exactly that reason; see `CommentCard.author`.
      {...(comment.author
        ? {
          author: tracker === 'github' ? `@${comment.author}` : comment.author,
          verb: t('tasks.detail.commented'),
          avatar: { src: null, alt: '', fallback: 'initials' as const, name: comment.author },
        }
        : { title: t('tasks.detail.comment') })}
      {...(postedOn ? { date: postedOn } : {})}
      // Only when it says something the posting date does not — see `TicketComment.updatedAt`.
      {...(editedOn
        ? { edited: { label: t('tasks.detail.edited'), title: t('tasks.detail.editedOn', { date: editedOn }) } }
        : {})}
      empty={t('tasks.detail.emptyComment')}
    >
      {/* `variant="document"`, matching the description above it — a comment on a Jira
          ticket routinely carries a code block or a list, and the panel variant would set
          those in the narrow measure meant for a sidebar. */}
      {comment.body ? <MarkdownView content={comment.body} variant="document" /> : undefined}
    </CommentCard>
  )
}

/**
 * The ticket's conversation, under its description — on EITHER half of the page.
 *
 * NO HEADING OVER IT: the byline already counts the replies, and a card with a person's
 * name on it says what it is. The one line that can precede them says that some are missing.
 *
 * The GitHub half used to have no counterpart to this: its panel carried a count and
 * sent the reader to github.com. That was a real trade once — the count was one field
 * and the bodies were not — but it was never a large one, and it left one screen
 * showing a conversation on one tracker and a number on the other. Both reads now
 * bring the bodies back in the response the panel already makes (`DETAIL_FIELDS` on
 * Jira, `ISSUE_DETAIL_QUERY` on GitHub), so not rendering them would be discarding
 * content already paid for.
 *
 * WHICH END OF A LONG THREAD ARRIVED differs by tracker and this says so rather than
 * papering over it: Jira pages its comment field from the start, GitHub is asked for
 * the last fifty. A reader who reaches the bottom of a truncated thread must not
 * believe they have read all of it — and must not think they have read the END of it
 * when what they have is the beginning.
 */
function TicketComments({
  comments,
  total,
  tracker,
  locale,
  t,
}: {
  comments: TicketComment[]
  /** How many the ticket HAS, when the tracker said so and it is more than arrived. */
  total?: number
  tracker: TaskTracker
  locale: string
  t: Translate
}) {
  return (
    <>
      {total !== undefined && (
        <Text tone="secondary">
          {t(tracker === 'github' ? 'tasks.detail.commentsShowingLast' : 'tasks.detail.commentsShowingFirst', {
            count: comments.length,
          })}
        </Text>
      )}
      {comments.map((comment) => (
        <TicketComment key={comment.id} comment={comment} tracker={tracker} locale={locale} t={t} />
      ))}
    </>
  )
}

/**
 * One of the repositories the ticket's card stands for, with its configuration.
 *
 * The launcher's own shape — this page and the board's cards hand it the same list, so
 * there is one definition of "a repository an agent might open in".
 */
export type TaskDetailRepo = TaskAgentRepo

/** What the page needs whichever tracker the ticket came from. */
interface TaskDetailPageBaseProps {
  /**
   * EVERY repository the ticket's card stands for, in config order, never empty.
   *
   * One is the ordinary case. Two or more is a shared tracker target — one Jira
   * project planned for two services — and then the ticket genuinely belongs to
   * none of them in particular, which is what the launch below has to respect
   * rather than guess at. See `TaskRow.repos`.
   *
   * The FIRST is the card's identity, and the key the detail read is made on: the
   * repositories of a card share their coordinates, so any of them would fetch the
   * same ticket, and using the first keeps that read stable across reloads.
   */
  repos: TaskDetailRepo[]
  /**
   * Whether an agent is already on this ticket — the same answer the list's dot gives.
   *
   * Computed by the Tasks page rather than here: `buildAgentedIssues` unions the org
   * roster with the local terminals in one pass for the whole page, and asking the
   * question again per detail page would be a second, differently-shaped answer to it.
   * It is also the side that knows to fold a Jira key through `normalizeTicketId`.
   */
  hasAgent: boolean
  /**
   * The scrolling pane this page sits in — the Tasks page owns it, because the
   * list scrolls in it too.
   *
   * Needed as the IntersectionObserver's ROOT, not for convenience: the pane's top
   * edge is where the bar sits, and the viewport's is 48px plus a modal inset away
   * from it. An observer watching the viewport could not express "hidden behind the
   * bar", which is the only moment the bar has anything to say.
   */
  paneRef: RefObject<HTMLElement>
  /** Back to the list. Also what Escape does. */
  onBack: () => void
}

/**
 * The ticket on screen, and which tracker it belongs to — CORRELATED, as a union
 * rather than as two independent props.
 *
 * Mounted only for a selected ticket, so `issue` is never null. Pairing it with the
 * tracker in one member is what stops a Jira ticket being handed to the GitHub
 * branch: the two shapes share three field names (`title`, `url`, `createdAt`) and
 * differ in the only one that matters, so a mismatched pair would compile and then
 * read `undefined` as an issue number.
 */
type TaskDetailPageProps = TaskDetailPageBaseProps & (
  | { tracker: 'github'; issue: TaskIssue }
  | { tracker: 'jira'; issue: JiraTaskIssue }
)

export function TaskDetailPage(props: TaskDetailPageProps) {
  const { repos, hasAgent, paneRef, onBack } = props

  /**
   * The repository the detail read is keyed by, and the repositories the agent could
   * be started in.
   *
   * `primary` is the first and nothing more — see `repos`. `startable` is every one
   * of them the app could actually open a terminal in: the same question
   * `AgentInfoSidebar` asks of a repository before offering it, since a team repo
   * nobody has bound to a folder on this machine has no directory to launch in.
   */
  const primary = repos[0]
  const configKey = primary.configKey
  // The rail names what the card names: both repositories when they share this ticket,
  // in the order the list gives them.
  const repoName = repos.map((entry) => entry.name).join(' · ')
  // The launcher, shared with the board's cards — see `useTaskAgent`, which is where
  // every rule about WHERE an agent opens now lives.
  const { canStart, startFailed, clearStartFailed, openAgent, startAgent: launchAgent } = useTaskAgent(repos)
  const t = useT()
  const locale = useLocale()

  // The ticket's identity, narrowed once. Everything downstream — the read, the
  // agent launch, the prompt, the effect's dependencies — wants a primitive rather
  // than the union, and narrowing it here means the correlation is checked in one
  // place instead of at every use.
  const tracker = props.tracker
  const issueNumber = props.tracker === 'github' ? props.issue.number : 0
  const issueKey = props.tracker === 'jira' ? props.issue.key : ''
  /**
   * The identity `/magic:start` writes into `agents.ticket_id`, and the one this
   * page hands to `pickUpTask`.
   *
   * `String(issue.number)` was the only form before, and on a Jira ticket it
   * stringifies to `"undefined"` — which is what made every one of the three uses
   * below a bug the moment a Jira row became clickable.
   */
  const ticketId = tracker === 'jira' ? issueKey : String(issueNumber)

  /**
   * The `/magic:plan` session that FILED this ticket, or null — which is what most
   * tickets answer, since most were filed by hand. It draws one block in the column on
   * the right and nothing else.
   *
   * A READ PER OPENED TICKET, and cheap enough to be one: two indexed lookups in the
   * cloud, no tracker involved, and it goes out alongside the tracker detail read rather
   * than after it. Nothing on the page waits for it — the block appears when it lands.
   *
   * THE KEY IS SENT IN BOTH SPELLINGS on the GitHub side. `plan_tickets` holds what the
   * skill filed, which is `#412` (skills/magic-plan §7.2), while the table's own comment
   * gives `456` — so rows written by either are in the wild and a single spelling would
   * silently miss half of them. Jira has only ever had one spelling, upper-cased because
   * Jira resolves `per-1` and `PER-1` to the same ticket.
   *
   * THE REPOSITORIES ARE THE CLOUD UUIDS, not the config keys, and a repository this
   * machine has bound to no cloud row contributes none — which is what makes the block
   * absent rather than wrong for a repo the reader has only locally.
   */
  const [plan, setPlan] = useState<PlanTicketOrigin | null>(null)
  const openPlansModal = useStore((s) => s.openPlansModal)

  /**
   * THE CLOUD IDS AS A STRING, and the effect below keys on this rather than on `repos`.
   *
   * `repos` is built with a `.map()` in the parent's render, so it is a NEW ARRAY on
   * every render of the Tasks page — and that page re-renders on every pty tick, like
   * `terminalsKey` below says. Depending on the array meant re-running the read several
   * times a second, each run clearing the block to null first: the link visibly blinked
   * on a ticket that has a plan. The ids are what the read actually varies with, so they
   * are what the dependency has to be.
   */
  const repoIdsKey = useMemo(
    () => repos
      .map((repo) => repo.config?.id)
      .filter((id): id is string => typeof id === 'string' && id !== '')
      .join(','),
    [repos],
  )

  useEffect(() => {
    setPlan(null)
    if (repoIdsKey === '') return
    const repoIds = repoIdsKey.split(',')
    const keys = tracker === 'jira' ? [issueKey.toUpperCase()] : [`#${issueNumber}`, String(issueNumber)]

    let cancelled = false
    window.electronAPI.plans.forTicket(repoIds, keys)
      .then((found) => {
        if (!cancelled) setPlan(found)
      })
      .catch(() => {
        // Left null, which is also "no plan filed this": there is no sentence the page
        // could add here that a reader would act on. See `plans:forTicket`.
      })
    return () => { cancelled = true }
  }, [repoIdsKey, tracker, issueKey, issueNumber])

  /**
   * The three fields both shapes carry, so the chrome can read them without branching.
   *
   * `url` comes off the issue for BOTH halves, including Jira — the main process
   * already built it as `browseUrl(repo.siteUrl || credentialSiteUrl, key)`, which
   * keeps the credential-site fallback for a repository that declares only a project
   * key and normalises the trailing `/browse` that would otherwise produce
   * `…/browse/browse/PROJ-1`. Rebuilding it here from `resolveJiraSite(repo)` would
   * lose the fallback and duplicate the normalisation.
   *
   * It is `''` when no site could be resolved at all, which is why both controls in
   * the bar are guarded: a dead "Open" button is a worse answer than no button.
   */
  const { title, url, createdAt } = props.issue

  /**
   * Whether the title has gone behind the top bar, which is when that bar starts
   * carrying the title itself.
   *
   * An observer rather than a scroll handler: this is one boolean that flips twice
   * per read of an issue, and a `scroll` listener would recompute a rectangle on
   * every frame of every scroll to answer it. The negative top margin shrinks the
   * pane's rectangle by the bar's own height, so "not intersecting" means hidden
   * BEHIND the bar rather than merely level with the top of the pane.
   */
  const titleRef = useRef<HTMLDivElement>(null)
  const [condensed, setCondensed] = useState(false)
  useEffect(() => {
    const titleEl = titleRef.current
    const pane = paneRef.current
    if (!titleEl || !pane) return
    const observer = new IntersectionObserver(
      ([entry]) => setCondensed(!entry.isIntersecting),
      { root: pane, rootMargin: `-${TOP_BAR_H}px 0px 0px 0px` },
    )
    observer.observe(titleEl)
    return () => observer.disconnect()
  }, [paneRef])

  /**
   * TWO detail states and TWO error states, one pair per tracker.
   *
   * The errors could not be folded even if the details could: `PRStatusError` and
   * `JiraTaskStatusError` are disjoint unions with two different tables behind them,
   * and a Jira code sent through `ERROR_KEYS` misses every row of it — which renders
   * as two empty lines where the reason should be. Keeping them apart is what makes
   * a failed Jira read say something.
   *
   * Only one pair is ever populated, because only one read is ever made.
   */
  const [detail, setDetail] = useState<TaskIssueDetail | null>(null)
  const [detailError, setDetailError] = useState<PRStatusError | null>(null)
  const [jiraDetail, setJiraDetail] = useState<JiraTaskIssueDetail | null>(null)
  const [jiraError, setJiraError] = useState<JiraTaskStatusError | null>(null)
  const [loading, setLoading] = useState(false)

  /**
   * The rest of the ticket, read on mount.
   *
   * The page exists only while a ticket is selected, so "on selection" and "on
   * mount" are now the same moment — which is what the panel's guard against
   * fetching while closed used to be for. `cancelled` is still needed, and is
   * the same guard `useTasks` explains at length: the IPC call has no
   * cancellation, so a response for a ticket that is no longer on screen is
   * ignored rather than aborted.
   *
   * Keyed on the tracker and on PRIMITIVES, not on the issue object: the object is
   * re-derived from a fresh snapshot on every reload, so an object dependency would
   * re-read the ticket every time the list behind the page was refreshed.
   */
  useEffect(() => {
    let cancelled = false
    setDetail(null)
    setDetailError(null)
    setJiraDetail(null)
    setJiraError(null)
    clearStartFailed()
    setLoading(true)

    const read = tracker === 'jira'
      ? window.electronAPI.tasks.getJiraIssueDetail(configKey, issueKey).then((result) => {
        if (cancelled) return
        if (isJiraStatusError(result)) setJiraError(result)
        else setJiraDetail(result)
      })
      : window.electronAPI.tasks.getIssueDetail(configKey, issueNumber).then((result) => {
        if (cancelled) return
        if (isPRStatusError(result)) setDetailError(result)
        else setDetail(result)
      })

    read
      .catch(() => {
        // The IPC call itself failed, which the handler's own try/catch cannot
        // cover. Reported as the named failure of whichever half asked, so each
        // tracker keeps one error path rather than borrowing the other's.
        if (cancelled) return
        if (tracker === 'jira') setJiraError({ error: 'offline', message: 'IPC call failed' })
        else setDetailError({ error: 'network', message: 'IPC call failed' })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [configKey, tracker, issueKey, issueNumber])

  /**
   * Escape goes back to the LIST, not out of the whole page.
   *
   * PageModal listens for Escape on `window` too and closes the modal, so this
   * has to run first AND stop the other listener — which is what capture phase
   * plus `stopImmediatePropagation` does. Plain `stopPropagation` would not help:
   * both listeners are on the same target, and only the "immediate" form stops
   * the others there. Mounted with this page, so Escape goes on closing the
   * modal from the list itself.
   */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopImmediatePropagation()
      onBack()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onBack])

  /**
   * The page's one affirmative action. `useTaskAgent` owns the launch itself and the
   * rule about which identity each tracker is started on; this only names the ticket.
   */
  const startAgent = useCallback(
    () => launchAgent(ticketId, tracker === 'jira' ? issueKey : url),
    [launchAgent, ticketId, tracker, issueKey, url],
  )

  /**
   * The other thing a reader might want from a ticket: to think about it rather than do it.
   *
   * A plain-prose prompt rather than a skill, because there is no `/magic:` verb for this and
   * inventing one would be a second surface to keep in step with eight others.
   *
   * A GitHub issue is named by its URL, which is what `gh` reads it through; a Jira ticket is
   * named by its KEY, which is what the Atlassian MCP server resolves. Both are prerequisites
   * the app already checks for.
   *
   * DRAFTED, not run, and that is the difference between the two buttons: starting work needs
   * no elaboration, whereas a discussion is worth little without the sentence the person wanted
   * to say — which side of it they want to talk about, what they are unsure of, who asked. So
   * this fills the input box and stops, and the trailing space is where they carry on typing.
   * Everything the draft used to spell out about not implementing it lived in the way of that
   * sentence; see `discussPrompt`, which also picks the repository's discussion language.
   *
   * It is the only launch that names its agent, and it has to: `/magic:start` titles its own
   * agent off the ticket it reads, whereas nothing in a discussion ever would — so without
   * this it would sit in the sidebar as "Claude 3", attached to no ticket. The ticket goes on
   * `ticketId` for the same reason it does there: it is what the Tasks page, the info sidebar
   * and the org roster all read to know what an agent is about. NO status goes with it — the
   * agent has done nothing yet, and a discussion is not a workflow step.
   */
  const discussAgent = useCallback(() => openAgent(
    ticketId,
    discussPrompt(tracker === 'jira' ? issueKey : url, primary.config?.languages),
    'draft',
    { title: discussAgentTitle(ticketId), ticketId },
  ), [openAgent, tracker, issueKey, url, ticketId, primary.config])

  /**
   * The terminal the agent on this ticket is running in, when it is running HERE.
   *
   * Subscribed to a SIGNATURE and read non-reactively, the idiom `pages/Tasks/index.tsx`
   * states in full: the store rewrites `terminals` on every pty tick, and the two fields
   * this lookup reads change only when an agent picks up or drops a ticket.
   *
   * `hasAgent` and this are deliberately two different questions. That one is true for a
   * teammate's agent as well, because it comes from the org roster — and a teammate's
   * agent has no terminal this window could show. So the banner below states the fact on
   * `hasAgent` and offers its button only on this.
   */
  const terminalsKey = useStore((s) => terminalAgentSignature(s.terminals))
  const agentTerminalId = useMemo(
    () => findAgentTerminalId(useStore.getState().terminals, ticketId, repos),
    [ticketId, repos, terminalsKey],
  )

  /**
   * Go and look at the agent that is already on this ticket.
   *
   * The tray's own "focus agent" move (`App.tsx`), for the same reason: the Tasks page is
   * a modal over the terminals, so selecting one behind it and leaving the modal up would
   * look like nothing happened. Closing first is what makes the agent appear.
   */
  const viewAgent = useCallback(() => {
    if (!agentTerminalId) return
    const { setActiveTerminal, closeModal } = useStore.getState()
    closeModal()
    setActiveTerminal(agentTerminalId)
  }, [agentTerminalId])

  /**
   * Take the agent off this ticket — the undo for attaching one, wherever the
   * attachment came from: `/magic:start`, or the badge in the agent's own sidebar.
   *
   * IT DOES NOT TOUCH THE AGENT. The terminal keeps running, keeps its title, its
   * worktree and its history; only the ticket id goes. That is the whole distinction
   * from closing an agent, and it is why the button is worded as a link being cut
   * rather than as a deletion, and why it needs no confirmation: the ticket is one
   * click away from being attached again, from this very page.
   *
   * Gated on `agentTerminalId` like the button beside it, and for the same reason: a
   * teammate's agent is a row in the org roster with no terminal here, and nothing this
   * window can write to.
   */
  const detachAgent = useCallback(() => {
    if (!agentTerminalId) return
    useStore.getState().detachTicketFromAgent(agentTerminalId)
  }, [agentTerminalId])

  /**
   * What the agent banner offers: go and look, or cut the link.
   *
   * `undefined` AND NOT AN EMPTY ARRAY when there is no local terminal: a teammate's
   * agent is a row in the org roster, and nothing in this window can act on it.
   */
  const agentBannerActions = useMemo(
    () =>
      agentTerminalId
        ? [
            { label: t('tasks.viewAgent'), icon: BotMessageSquare, onClick: viewAgent, primary: true },
            { label: t('tasks.detachAgent'), icon: Unlink, onClick: detachAgent, title: t('tasks.detachAgentHint') },
          ]
        : undefined,
    [agentTerminalId, viewAgent, detachAgent, t],
  )

  const openedOn = formatIssueDate(createdAt, locale)

  /**
   * How many comments the byline announces, from whichever read knows.
   *
   * `commentTotal` first on the Jira side: it is the number the TICKET has, where
   * `comments.length` is the number that fitted in the page Jira sent. The byline
   * says how big the conversation is; the line above the thread says how much of it
   * is on screen.
   *
   * 0 while either read is out, which is what keeps the counter from appearing and
   * then correcting itself.
   */
  const commentCount = tracker === 'jira'
    ? jiraDetail?.commentTotal ?? jiraDetail?.comments.length ?? 0
    : detail?.commentCount ?? 0

  /**
   * The thread to render, and how many the ticket has when that is MORE than arrived.
   *
   * The two trackers report the same fact through opposite conventions, and this is
   * where they are reconciled into the one pair `TicketComments` takes. Jira sends a
   * `commentTotal` only when it paged (see `JiraTaskIssueDetail.commentTotal`), so it
   * passes straight through; GitHub always sends a `totalCount`, so the comparison
   * that Jira makes on its own side is made here instead. Either way `total` is
   * `undefined` exactly when the whole conversation is on screen, which is what keeps
   * "showing the last 50" off a thread of three.
   */
  const thread = tracker === 'jira'
    ? jiraDetail && { comments: jiraDetail.comments, total: jiraDetail.commentTotal }
    : detail && {
      comments: detail.comments,
      total: detail.commentCount > detail.comments.length ? detail.commentCount : undefined,
    }

  /**
   * The status as of THIS read, falling back to the row's until it lands.
   *
   * The detail read asks for the status again precisely so a ticket transitioned
   * since the list was drawn stops showing the stale word — but showing nothing at
   * all while the read is out would make the pill blink on every open, so the row's
   * value stands in until it is replaced.
   */
  const jiraStatus = tracker === 'jira'
    ? jiraDetail ?? { statusName: props.issue.statusName, statusCategory: props.issue.statusCategory }
    : null

  /**
   * The priority as of THIS read, on the same terms — with one difference that has
   * to be written as a branch rather than a `??`.
   *
   * A landed detail read with NO priority is an answer: the ticket was
   * de-prioritised, or its project never had the field. Falling through to the row's
   * value there would leave the badge showing a priority Jira has just said the
   * ticket does not have, which is the one case this whole re-read exists to catch.
   */
  const jiraPriority = tracker !== 'jira'
    ? undefined
    : jiraDetail ? jiraDetail.priority : props.issue.priority

  /**
   * The read's failure, already worded by whichever tracker's table owns it.
   *
   * Picked HERE rather than inside `DetailBody`, because this is the side that knows
   * which of the two reads it made: a Jira code sent through the GitHub table misses
   * every row of it and renders as two blank lines.
   */
  const errorLines = tracker === 'jira'
    ? jiraError && <JiraErrorLines error={jiraError} surface="detail" />
    : detailError && <TaskErrorLines error={detailError} />

  /** The status chip, once its read has landed. The Jira one has the row's value until then. */
  const statusChip = jiraStatus
    ? <JiraStatusPill name={jiraStatus.statusName} category={jiraStatus.statusCategory} />
    : detail && <StateChip state={detail.state} t={t} />

  /**
   * Whether the ticket is FINISHED, which is what withholds the Start button below.
   *
   * The board's `done` column, asked on this page's own reads: the Jira status category
   * fixed by Jira, the GitHub issue's state. Both fall back to the row's value until the
   * detail read lands, for `jiraStatus`' reason — a button that appeared for a moment and
   * then withdrew itself would be worse than one held back a beat.
   *
   * The GitHub fallback is `closedAt` because that is the only thing the LIST read knows
   * about a closed issue; the detail read answers properly with `state`.
   */
  const isDone = tracker === 'jira'
    ? jiraStatus?.statusCategory === 'done'
    : detail
      ? detail.state === 'CLOSED'
      : props.tracker === 'github' && !!props.issue.closedAt

  const ticketLabel = tracker === 'jira' ? issueKey : `#${issueNumber}`

  /** Who opened it, already decorated: a login is a handle and wears its `@`, a name does not. */
  const openedBy = props.tracker === 'github'
    ? props.issue.author && `@${props.issue.author}`
    : jiraDetail?.reporter ?? props.issue.reporter

  const byline = [
    openedBy
      ? t('tasks.detail.openedBy', { name: openedBy, date: openedOn })
      : t('tasks.detail.openedOn', { date: openedOn }),
    ...(commentCount > 0
      ? [t(commentCount === 1 ? 'tasks.detail.commentCount.one' : 'tasks.detail.commentCount.other', { count: commentCount })]
      : []),
  ].join(' · ')

  /**
   * Everybody the ticket is assigned to. The GitHub half and the assignee on Jira are
   * known only to the detail read, so the field says "none" while it is out.
   */
  const assignees = tracker === 'jira'
    ? jiraDetail?.assignee ? [jiraDetail.assignee] : []
    : (detail?.assignees ?? []).map((login) => `@${login}`)

  const labels = tracker === 'jira' && jiraDetail ? jiraDetail.labels : props.issue.labels

  /**
   * The rail. A field EVERY ticket has says "none" when it is empty; one that only some
   * tickets have (an epic, a priority, a parent, a plan) is not drawn at all.
   */
  const rail = (
    <>
      {/* Held back until the state is known: a chip reading "Open" before the read lands
          would be a guess, wrong for exactly the issue that was just closed. */}
      {statusChip && <MetaBlock title={t('tasks.detail.status')}>{statusChip}</MetaBlock>}
      {jiraPriority && (
        <MetaBlock title={t('tasks.jira.detail.priority')}>
          <JiraPriorityWord priority={jiraPriority} t={t} />
        </MetaBlock>
      )}
      {/* Off the ROW and not re-read, unlike the two above: an epic link changes by
          re-planning, not between the list read and the click. */}
      {props.tracker === 'jira' && props.issue.epic && (
        <MetaBlock title={t('tasks.jira.detail.epic')}>
          <JiraEpicBadge epic={props.issue.epic} t={t} />
        </MetaBlock>
      )}
      <MetaBlock title={t('tasks.detail.assignees')}>
        {assignees.length > 0
          ? assignees.map((name) => <PersonLine key={name} name={name} />)
          : <NoneYet t={t} />}
      </MetaBlock>
      {tracker === 'jira' && (
        <MetaBlock title={t('tasks.jira.detail.reporter')}>
          {openedBy ? <Text size="sm" className="min-w-0 break-words">{openedBy}</Text> : <NoneYet t={t} />}
        </MetaBlock>
      )}
      <MetaBlock title={t('tasks.detail.labels')}>
        {labels.length > 0
          ? labels.map((label) => <Label key={label} title={label} truncate className="max-w-full">{label}</Label>)
          : <NoneYet t={t} />}
      </MetaBlock>
      {props.tracker === 'github' && props.issue.subIssues && (
        <MetaBlock title={t('tasks.detail.subIssues')}>
          <div className="w-full flex flex-col gap-1.5">
            <Text tone="secondary">
              {t('tasks.detail.subIssuesDone', {
                completed: props.issue.subIssues.completed,
                count: props.issue.subIssues.total,
              })}
            </Text>
            {/* Rounded to the pixel by the browser, so the bar can read as full one issue
                early: the count above it is the number of record. */}
            <ProgressBar
              value={(props.issue.subIssues.completed / props.issue.subIssues.total) * 100}
              track="strong"
            />
          </div>
        </MetaBlock>
      )}
      {props.tracker === 'github' && props.issue.parent && (
        <MetaBlock title={t('tasks.detail.parent')}>
          <ParentLink parent={props.issue.parent} />
        </MetaBlock>
      )}
      <MetaBlock title={t('tasks.detail.repository')}>
        <Text size="sm" className="min-w-0 break-words">{repoName}</Text>
      </MetaBlock>
      {/* Last, because it is the one field that leaves the page. `planLabel` and not
          `plan.title`: a session whose title is not written yet must not read as a blank
          link when the Plans list is calling it something. */}
      {plan && (
        <MetaBlock title={t('tasks.detail.plannedIn')}>
          <button
            type="button"
            onClick={() => openPlansModal(plan.id)}
            title={t('tasks.detail.openPlan')}
            className="min-w-0 text-left text-accent hover:text-accent-hover hover:underline bg-transparent border-none p-0 cursor-pointer"
          >
            <Text size="sm" tone="inherit" className="break-words">{planLabel(plan)}</Text>
          </button>
        </MetaBlock>
      )}
    </>
  )

  /**
   * The bar: the way out on the left, the moves on the right, and the ticket's own id and
   * title between them once the heading has gone behind it. One bar doing both rather than
   * a second that appears on scroll, which would push the page or float over it.
   *
   * NEITHER LAUNCH ONCE A SESSION IS ON THE TICKET: a second `/magic:start` is a second
   * worktree and a second branch for one piece of work. The banner says so at the top of
   * the page, and the bar takes its "view" button over when that has scrolled away.
   *
   * No Start on a FINISHED ticket either, which is not work to pick up. Discuss stays: a
   * finished ticket is very much a thing to ask about.
   */
  const bar = (
    <StickyBar height={TOP_BAR_H} stuck={condensed} className="-mx-6 px-6 flex-shrink-0">
      {/* The document's own measure, so the last button ends where its lines do. */}
      <div className="flex w-full max-w-[780px] items-center gap-2 min-w-0">
        {/* `-ml-3.5` puts the arrow on the text's left edge, past the button's own padding. */}
        <Button tone="ghost" size="md" icon={ArrowLeft} onClick={onBack} className="-ml-3.5">
          {t('tasks.detail.back')}
        </Button>
        {condensed && (
          <>
            <TrackerBadge tracker={tracker} ticketId={ticketLabel} />
            <Text className="truncate min-w-0" title={title}>{title}</Text>
          </>
        )}
        <div className="ml-auto flex items-center gap-2 flex-shrink-0">
          {/* Guarded on the URL: a ticket with no site resolved has nothing to copy or open. */}
          {url && (
            <>
              <CopyButton value={url} label={t('tasks.copyLink')} copiedLabel={t('tasks.copyLinkDone')} size="lg" />
              <ButtonIcon
                icon={ExternalLink}
                tone="ghost"
                size="lg"
                title={t(tracker === 'jira' ? 'tasks.jira.openIssue' : 'tasks.openIssue')}
                onClick={() => window.electronAPI.shell.openExternal(url)}
              />
            </>
          )}
          {/* An icon beside the worded Start: both sentences and a title do not fit one bar
              in a narrow window, and this is the second offer of the two. */}
          {!hasAgent && (
            <ButtonIcon
              icon={MessagesSquare}
              tone="neutral"
              size="lg"
              title={t('tasks.discussAgent')}
              onClick={discussAgent}
              disabled={!canStart}
            />
          )}
          {!hasAgent && !isDone && (
            <Button tone="accent" size="md" icon={Play} onClick={startAgent} disabled={!canStart}>
              {t('tasks.startAgent')}
            </Button>
          )}
          {hasAgent && condensed && agentTerminalId && (
            <Button tone="accent" size="md" icon={BotMessageSquare} onClick={viewAgent}>
              {t('tasks.viewAgent')}
            </Button>
          )}
        </div>
      </div>
    </StickyBar>
  )

  return (
    <RailPage className="-mx-6 -mb-6" rail={rail} bar={bar}>
      {hasAgent && (
        <Banner variant="success" icon={BotMessageSquare} actions={agentBannerActions}>
          {t('tasks.hasAgentHint')}
        </Banner>
      )}
      {/* Said in place instead of failing on the click: a repository nobody has bound to a
          folder on this machine has no directory to open a terminal in. */}
      {!hasAgent && !canStart && (
        <Banner variant="warning" layout="tile" hint={t('tasks.noLocalRepoHint')}>{t('tasks.noLocalRepo')}</Banner>
      )}
      {!hasAgent && startFailed && <Banner variant="danger">{t('tasks.startFailed')}</Banner>}

      <TicketDocument
        tracker={tracker}
        ticketId={ticketLabel}
        title={title}
        byline={byline}
        headingRef={titleRef}
        // Nothing while the read is out or after it failed, and nothing on a ticket nobody
        // has replied to: `thread` is null in the first two and empty in the third.
        thread={thread && thread.comments.length > 0 ? (
          <TicketComments
            comments={thread.comments}
            total={thread.total}
            tracker={tracker}
            locale={locale}
            t={t}
          />
        ) : undefined}
      >
        <DetailBody
          content={tracker === 'jira' ? jiraDetail?.description ?? '' : detail?.body ?? ''}
          errorLines={errorLines}
          loading={loading}
          t={t}
        />
      </TicketDocument>
    </RailPage>
  )
}
