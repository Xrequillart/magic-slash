import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { AlertTriangle, ArrowLeft, BotMessageSquare, CloudOff, FileText, FileWarning, History, Lightbulb, Link2, NotebookPen, RotateCcw, Ticket, Unlink } from '@ds/desktop/icons'
import { PLAN_STATUSES, type PlanComment, type PlanDetail, type PlanEditPolicy, type PlanLocalSpec, type PlanStatus, type PlanStatusUpdateResult, type PlanTicketRead, type PlanTicketStates } from '../../../types'
import { useT, type MessageKey } from '../../i18n'
import { BTN_PRIMARY } from '../../theme/controls'
import MarkdownView from '../../components/file-preview/MarkdownView'
import MarkdownCommentLayer, { type CommentSource } from '../../components/file-preview/MarkdownCommentLayer'
import { SpecList, SpecTable } from './SpecBlocks'
import {
  CommentBody, Quote,
  type CommentThread, type CommentTurn,
} from '../../components/file-preview/CommentCard'
import { RepoColorChip } from '../../components/agent-info-sidebar/RepoMark'
import { formatTimestamp } from '../../components/agent-info-sidebar/utils'
import { useStore, type FileComment } from '../../store'
import { useAuth } from '../../hooks/useAuth'
import { useAvatar } from '../../hooks/useAvatar'
import { usePlanComments } from '../../hooks/usePlanComments'
import { usePlanLive } from '../../hooks/usePlanLive'
import { useMemberAvatars } from '../../hooks/useMemberAvatars'
import { createLatestWriter } from '../../utils/latestWrite'
import { configKeyForRepoId } from '../../utils/projectColors'
import type { PlanCard, PlanTicketGroup } from '../../utils/planRows'
import { groupPlanTickets, planAuthor, planLabel, toStatus } from '../../utils/planRows'
import type { PlanCommentThread } from '../../utils/planComments'
import {
  buildPlanCommentThreads, canEditPlanComment, isOrphanedPlanCommentThread,
} from '../../utils/planComments'
import { taskSelectionFor } from '../../utils/taskSelection'
import { planChangePrompt } from '../../utils/planChangePrompt'
import type { NewTerminalDetail } from '../Terminals'
import { detectTicketProvider } from '../../components/agent-info-sidebar/utils'
import {
  AvatarStack, Banner, Button, CommentCard as TurnCard, Label, PageOutline, Status, StickyBar, Text, TrackerBadge,
  type AvatarStackPerson,
} from '@ds/desktop'
import { JiraStatusPill, StateChip } from '../Tasks/parts'
import { STATUS_LOOK } from './PlanRow'
import { PlanIdBadge } from './PlanIdBadge'
import { PlanLinks } from './PlanLinks'
import { PlanAccess } from './PlanAccess'
import { PlanHistory } from './PlanHistory'
import { usePlanOutline, type PlanOutlineSection } from './usePlanOutline'

/**
 * One plan, given the whole page — the Plans page's second view, not a panel beside its
 * first. Structurally `Tasks/TaskDetailPage`: the same pinned bar taking over from the
 * list, the same sweep it arrives on, the same Escape that goes back.
 *
 * THE SPEC COMES OUT OF THE CLOUD ROW, NEVER OFF THIS MACHINE. `plan_sessions.spec` is
 * the copy every reader shares; the `.magic/spec-*.md` it was uploaded from exists only
 * on the author's disk, and most of the plans in this list were written by somebody
 * else. Reading the file would make a colleague's plan open on an empty page — which is
 * precisely what this view exists to stop.
 *
 * THE HEADER COMES FROM THE CARD, NOT FROM THE READ. The repository name, the author and
 * their photo are already resolved on the `PlanCard` of the row that was clicked, so
 * `plans:detail` fetches neither: doing so would cost an org roster and an avatar
 * download per open, to produce a header that at best agrees with the row underneath it
 * and at worst contradicts it. What the read brings is what the list deliberately does
 * not carry — the markdown, and the tickets rather than a count of them.
 *
 * TICKETS BEFORE THE SPEC, the order the webapp's `/plans/[id]` settled on: the spec is
 * the longer document, but the question that brings someone here is almost always "what
 * got filed?" — they arrive from a ticket, or they are about to pick one up. The spec
 * answers the second question, "why was it cut this way", and reads better once you know
 * what the tickets are.
 *
 * THE SPEC IS NEVER WRITTEN FROM HERE. A plan's text is Claude's: `/magic:plan` writes it,
 * and a change goes through "Rework the plan", which opens `/magic:plan-change` on the
 * author's spec file. The database holds everyone to it (20261222090000): it takes a new
 * spec from the author's app uploading its agent's work, and from nobody else.
 *
 * WHAT HERE WRITES is what stays a person's: comments on the spec, the links, the status,
 * and, for its author or an org admin, who may see the plan and set its status
 * (`PlanAccess`, #305). The database decides who may, through the row's `viewerCanEdit`,
 * and this page only offers what that says.
 *
 * No scroll container of its own: the Plans page's pane is the one scrolling element,
 * which is what lets the sweep animate a page taller than the frame.
 */

/**
 * The height of the bar pinned at the top of the page, in pixels.
 *
 * A height and no vertical padding, so the row inside is centred by `items-center` and
 * the space above and below it is equal by construction. The bar IS the page's top inset
 * rather than something sitting on one, which is why the Plans pane carries its padding
 * on the sweep layers and not on itself: an opaque band stopping short of the pane's edge
 * would leave a strip of the spec sliding past above it.
 */
/**
 * The pinned bar's height, and therefore the page's top inset. Kept at the number
 * `TaskDetailPage` settled on: the two pages are the same shape opened from two lists,
 * and a reader moving between them would see the heading start at a different place.
 *
 * 48 rather than 56 for that page's reason — the bar holds one 30px control, so eight of
 * those pixels were slack sitting directly between the back link and the title.
 */
const TOP_BAR_H = 48

/** The sentence a disabled "Rework the plan" button owes the reader, per reason. */
const CHANGE_BLOCKED_KEY: Record<Extract<PlanLocalSpec, { ok: false }>['reason'], MessageKey> = {
  not_owner: 'plans.detail.changeNotOwner',
  no_file: 'plans.detail.changeNoFile',
  failed: 'plans.detail.changeFailed',
}

/** One heading over one block, in the type the webapp's detail page uses for the same. */
function SectionHeading({ children, hint }: { children: string; hint?: string }) {
  if (!hint) return <h2 className="text-sm font-semibold text-ink mt-8 mb-3">{children}</h2>
  // A caption beside the heading, a step quieter than the heading's own grey: it says where
  // the section comes from, and is not a second title.
  return (
    <div className="mt-8 mb-3 flex items-baseline gap-2 min-w-0">
      <h2 className="shrink-0 text-sm font-semibold text-ink">{children}</h2>
      <span className="truncate text-xs text-text-secondary/60">{hint}</span>
    </div>
  )
}

/** The idea, the plan and its history share one place on the page, behind three tabs. */
/**
 * The spec itself, behind a memo boundary — the same one `pr-comments/PRThread` puts
 * around a comment body, and for the same reason: `MarkdownView` is `react-markdown`,
 * which memoises NOTHING. It builds a fresh unified processor and re-parses the whole
 * document on every render it is handed.
 *
 * It matters more here than anywhere else in the app. This page re-renders while the
 * reader SCROLLS — `condensed` flips as the title passes behind the pinned bar — and the
 * document being re-parsed is a spec, which the uploader admits up to `MAX_SPEC_BYTES`,
 * synchronously on the renderer's thread, at the one moment a frame budget exists.
 * `content` is a string, so the default shallow compare is exact and the scroll stops
 * here.
 */
/**
 * Everything the spec needs in order to be COMMENTABLE, as one object.
 *
 * Bundled rather than passed as four props for the memo boundary's sake: `SpecBody` is
 * memoised precisely because this page re-renders while the reader scrolls, and a prop
 * rebuilt every render would defeat that as thoroughly as not memoising at all. One object,
 * built in one `useMemo`, is one identity to keep stable.
 *
 * `null` while the comments have not come back, when the read failed, and when there is no
 * session to write against: the spec then renders exactly as it did before this story, with
 * no selection affordance. That is deliberate — offering to comment before the existing
 * comments have arrived invites writing a second note about a passage somebody has already
 * covered.
 */
interface SpecComments {
  source: CommentSource
  renderOrphans: (lost: readonly FileComment[]) => ReactNode
  /**
   * The threads that have no passage to look for at all — the layer cannot tell, so the
   * page names them. See `isOrphanedPlanCommentThread`.
   */
  anchorless: readonly FileComment[]
}

const SpecBody = memo(function SpecBody({
  content,
  comments,
}: {
  content: string
  comments: SpecComments | null
}) {
  /**
   * The spec as it was before this story: rendered, and not selectable for comment.
   *
   * Drawn for the three cases `specComments` answers `null` for — the read still in flight,
   * the read failed, no session to write against. WHO is reading is not one of them:
   * `specComments` never consults the viewer's id, so a reader with no account lands here
   * only by way of a read that could not be made, and never by a test on them.
   *
   * It is `MarkdownView` rather than the layer with an inert source, which would be the same
   * pixels and a different promise: selecting a passage would open a composer whose Save
   * went nowhere. Offering an affordance that cannot work is worse than not offering it.
   */
  if (!comments) return <MarkdownView content={content} variant="document" table={SpecTable} list={SpecList} />
  return (
    <MarkdownCommentLayer
      content={content}
      /**
       * A plan's spec has NO LOCAL FILE, which is what these three empty strings are
       * saying. They key the renderer's zustand comment map, and this layer does not use
       * it — `source` overrides the reads and the writes both — so what they key is an
       * entry nothing ever writes to. Empty rather than an invented `plan:<uuid>` path,
       * which would look like a location and be none.
       */
      repoPath=""
      filePath=""
      fingerprint=""
      /* Prose on a page of its own, not in a 70%-wide drawer: the same scale the spec was
         rendered at before it gained a comment layer. */
      variant="document"
      /* Prose, so the card gets its radius back and drops the echoed quote — the passage is
         highlighted a few lines above it. See `CommentCard`'s own `spec`. */
      spec
      /* A DOCUMENT DRAWN AS LINES, which is this page and no other. A spec is read from top
         to bottom by people deciding whether it is right, and every note left on it used to
         push the sentences it was about a screen further apart — the page grew by the size
         of its own conversation. Here the comments live in the gutter and open over the
         margin, so the plan reads at the length it was written whatever has been said about
         it. The review's own views keep their cards: a diff is read once, and there the
         notes are the point. */
      lines
      source={comments.source}
      renderOrphans={comments.renderOrphans}
      anchorless={comments.anchorless}
      /* The framing decisions and the sizing, drawn as what they hold: see `SpecBlocks`. */
      table={SpecTable}
      list={SpecList}
    />
  )
})

/**
 * One comment whose passage the spec no longer contains, drawn OUTSIDE the document.
 *
 * THE ONLY PLACE IT CAN BE. A comment on prose is drawn by portalling its card into a node
 * spliced in after the block its passage ends in; a comment whose passage has gone gets no
 * range, therefore no host, therefore nowhere in the flow to exist. So the orphans are
 * listed under the notice at the top, which is what `CommentAnchorNotice`'s disclosure is
 * for — and they are listed WHOLE, with their author, the passage they were left on and
 * what was said, because a comment reduced to a number in a sentence is a comment deleted
 * with extra steps.
 *
 * The passage is missing on one kind of orphan, and `Quote` already draws nothing for an
 * empty one: a reply promoted by its head being deleted never had a quote of its own — it
 * inherited the head's. What is left is still the author, the date and the words, which is
 * the whole of what there is to keep. See `isOrphanedPlanCommentThread`.
 *
 * Read-only, and that is not a shortcut. The actions a card offers are about a passage —
 * reply to this, rewrite what I said about this — and there is no this. What the reader
 * needs here is to be able to READ what was written and go and find where it went; editing
 * it in place would be the surest way to lose the context that makes it meaningful.
 */
function OrphanedThread({
  thread,
  turnOf,
}: {
  thread: PlanCommentThread
  turnOf: (comment: PlanComment) => CommentTurn
}) {
  return (
    <div className="rounded-lg bg-surface-subtle p-3 flex flex-col gap-2">
      {/* The passage it WAS left on, drawn by the same `Quote` the inline card uses. Printed
          here where that card deliberately does not print it (`spec` hides the echo, because
          the highlight is right there) — the whole point of an orphan is that there is no
          highlight to look at. */}
      <Quote quote={thread.head.quote} />
      {[thread.head, ...thread.replies].map(turnOf).map((turn) => (
        <TurnCard
          key={turn.id}
          ground="bare"
          avatar={{ src: turn.author.avatarUrl ?? null, alt: '', size: 'sm' }}
          author={turn.author.name}
          date={turn.date}
        >
          <CommentBody body={turn.body} />
        </TurnCard>
      ))}
    </div>
  )
}

/**
 * One ticket, as a row of the tree, and as ONE click target.
 *
 * THE ROW OPENS TASKS, AND NOTHING HERE OPENS THE TRACKER. It used to be a single button
 * onto `shell.openExternal`; when it learned to open the ticket in the app, the browser
 * kept a glyph at the end of the row for a while, and that glyph is now gone too. It was
 * paying for itself in the wrong currency: an outbound arrow on every row of every plan,
 * to reach a page this app already renders in full — body, labels, state, and the one
 * action that matters here, starting an agent on it. The tracker is still one click
 * further on, from the ticket's own page, where a reader who wants github.com is
 * actually asking for it.
 *
 * With the glyph went the second button, and with that the wrapper the two needed: a
 * button inside a button is invalid HTML, so they had to be siblings under a div that
 * carried the hover. One button carries its own hover again.
 *
 * `taskSelectionFor` CAN RETURN NULL, and that is not a dead click: a plan belonging to
 * a repository this machine has never configured — the ordinary case for a teammate's
 * plan — has no config key to open a board on, and a key of neither tracker's shape has
 * no tracker. Tasks then opens on the list narrowed to this ticket, which says "no open
 * ticket matches" on its own rather than dropping the reader on a generic backlog. The
 * query is `ticket.key` RAW, because that is already the form the list matches on:
 * `taskRows`' own `issueId` spells a GitHub issue `#194` and a Jira one `PROJ-12`,
 * exactly as this column does.
 *
 * The badge is drawn from the ticket's OWN `kind`, narrowed once in `main/cloud/plans.ts`,
 * and never from where the tree happens to place it: a row that knows what it is must not
 * have to be told by its caller, or the next surface to render one labels every ticket an
 * epic.
 */
function TicketRow({
  ticket,
  configKey,
  state,
}: {
  ticket: PlanTicketRead
  configKey?: string
  /** Off the tracker, live. Absent means "no answer" — see `PlanTicketStates`. */
  state?: PlanTicketStates[string]
}) {
  const t = useT()
  const openTasksModal = useStore((s) => s.openTasksModal)
  const label = ticket.title?.trim() || ticket.key
  /**
   * Which tracker filed this, off the KEY and off nothing else — `#412` is GitHub,
   * `PROJ-1234` is Jira. Not off the plan's repository, which can be tracked in both and
   * whose one `plan.tracker` setting would mislabel every ticket of a mixed plan; and
   * not off the url's host, which is absent on a ticket the tracker gave no browse link
   * for. `null` for a key of neither shape, which falls back to the plain mono id: a row
   * written by a future version must still be readable, just unlabelled.
   */
  const tracker = detectTicketProvider(ticket.key)

  return (
    <button
      type="button"
      onClick={() => openTasksModal({
        selection: taskSelectionFor(ticket.key, configKey),
        query: ticket.key,
      })}
      title={t('plans.detail.openInTasks')}
      className="w-full text-left flex items-center gap-2.5 px-3 py-1.5 rounded-lg min-w-0 transition-colors
        hover:bg-surface-strong focus:outline-none focus-visible:bg-surface-strong"
    >
      {/* The id and its tracker as ONE label, which is what `TrackerBadge` exists to
          say: Atlassian's blue behind a Jira key, our own grey behind a GitHub number.
          The board's cards and the ticket page's bar wear the same label for the same
          ticket, so a plan's tree is now recognisably a list of the same objects. */}
      {tracker
        ? <TrackerBadge tracker={tracker} ticketId={ticket.key} />
        : <span className="shrink-0 font-mono text-xs text-text-secondary">{ticket.key}</span>}
      <span className="min-w-0 text-sm text-ink truncate">{label}</span>
      {ticket.kind === 'epic' && (
        <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-accent/10 text-accent">
          {t('plans.kind.epic')}
        </span>
      )}
      {/* PINNED RIGHT and CENTRED ON THE ROW, drawn by the same two components the Tasks
          page draws it with: GitHub's open/closed chip, Jira's site-named pill coloured
          by category.

          The wrapper is a flex box of its own rather than a bare span, and that is what
          does the centring. `items-center` on the row aligns the wrapper, but a span with
          an inline-flex child inherits the row's `text-sm` line box and sits the pill a
          pixel or two proud of the middle; making the wrapper a flex container puts the
          pill on its own cross axis instead of on a line of text. `ml-auto` on the
          wrapper rather than a spacer, so a row still waiting on its answer has nothing
          there instead of a gap holding a place. */}
      {state && (
        <span className="ml-auto pl-2 flex items-center flex-shrink-0">
          {state.tracker === 'github'
            ? <StateChip state={state.state} t={t} />
            : <JiraStatusPill name={state.name} category={state.category} />}
        </span>
      )}
    </button>
  )
}

/**
 * The epic → story tree, in the order the tracker created it.
 *
 * The hierarchy is RENDERED, not flattened: an epic with five stories under it and five
 * loose issues are different plans, and a flat list says the same thing about both. The
 * trailing group with no epic is kept and labelled rather than silently promoted to top
 * level, because "the epic is missing" is exactly what a partial creation looks like —
 * see `groupPlanTickets`.
 */
function TicketTree({
  groups,
  configKey,
  states,
}: {
  groups: PlanTicketGroup[]
  configKey?: string
  states: PlanTicketStates
}) {
  const t = useT()
  return (
    <div className="rounded-xl bg-surface-subtle p-2 divide-y divide-line-subtle">
      {groups.map((group, index) => (
        <div key={group.epic?.key ?? `orphans-${index}`} className="py-1.5">
          {group.epic ? (
            <TicketRow ticket={group.epic} configKey={configKey} state={states[group.epic.key]} />
          ) : (
            <p className="px-3 py-2 text-[11px] uppercase tracking-wider text-text-secondary/60">
              {t('plans.detail.noEpic')}
            </p>
          )}
          <div className="ml-4 border-l border-line-subtle pl-2">
            {group.stories.map((story) => (
              <TicketRow
                key={story.key}
                ticket={story}
                configKey={configKey}
                state={states[story.key]}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The block both of this page's two nothings are drawn in: a failed read, and no plan. */
function Notice({
  Icon,
  title,
  body,
  children,
}: {
  Icon: typeof AlertTriangle
  title: string
  body: string
  children?: ReactNode
}) {
  return (
    <div className="py-10 flex flex-col items-center justify-center text-text-secondary text-sm gap-2 bg-surface-subtle rounded-xl">
      <Icon className="w-8 h-8 text-icon-muted" />
      <p>{title}</p>
      <p className="text-xs text-text-secondary/60 max-w-sm text-center">{body}</p>
      {children}
    </div>
  )
}

export function PlanDetailPage({
  card,
  now,
  paneRef,
  onBack,
  onStatusChange,
}: {
  card: PlanCard
  /** The list's instant, not one of this page's own: see `Plans/index.tsx`. */
  now: number
  paneRef: RefObject<HTMLElement>
  onBack: () => void
  /** A status set on this page, so the list behind it says the same. */
  onStatusChange?: (id: string, status: PlanStatus) => void
}) {
  const t = useT()
  const repositories = useStore((s) => s.config?.repositories)

  // `null` = the read has not come back yet, which is a third state from a read that
  // came back with no session: the first is a line of text, the second an explanation.
  const [detail, setDetail] = useState<PlanDetail | null>(null)
  /** Bumped by Retry, for the reason `Plans/index.tsx` gives: one effect owns `detail`. */
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  /**
   * The card this page is on NOW, for a write answering after the reader moved on: its
   * result belongs to the plan it was made on, and must not land on the next one.
   */
  const cardIdRef = useRef(card.id)
  cardIdRef.current = card.id

  /**
   * Whether the title has gone up behind the pinned bar, which is the one thing the bar
   * needs to know to draw its own bottom edge: a hairline under a band with the page
   * flush beneath it would be a rule across the page for no reason, and no hairline once
   * the spec slides underneath would leave the markdown dissolving into it.
   *
   * A sentinel and an observer rather than a scroll handler, the idiom `TaskDetailPage`
   * and the Tasks filter bar both use: this is one boolean that flips twice per visit,
   * where a `scroll` listener would remeasure a rectangle on every frame to answer it.
   * A plain ref, down to the effect body, because the heading it watches is OUTSIDE the
   * read's three branches — it is drawn from the card, before anything comes back — so
   * the node is there from the first commit and stays for the life of the page.
   *
   * `rootMargin` is the bar's own height: without it the title counts as visible while
   * it sits UNDER the band, which is the moment the rule is most needed.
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

  useEffect(() => {
    let cancelled = false
    setDetail(null)
    window.electronAPI.plans.detail(card.id)
      .then((next) => {
        if (!cancelled) setDetail(next)
      })
      .catch(() => {
        // The BRIDGE failed, not the query: `listPlanDetail` answers whatever the
        // database does. Either way nothing was read, so it is reported as a failed
        // read rather than as a plan that does not exist.
        if (!cancelled) setDetail({ session: null, tickets: [], collaborators: null, failed: true })
      })
    return () => { cancelled = true }
  }, [card.id, attempt])

  /**
   * This repository's key IN THE LOCAL CONFIG, resolved the way `PlanRow` resolves it:
   * from the cloud `repoId`, never from the name. Names are unique only within one
   * organization, and both things keyed by this are keyed by the LOCAL config's keys —
   * the colour map the `RepoMark` below draws from, and the board `TicketTree`'s rows
   * open on. Undefined for a repository this machine has never cloned, which is the
   * ordinary case for a teammate's plan: the mark falls back to the generic folder icon,
   * and a ticket click falls back to the list narrowed to its id.
   */
  const repoConfigKey = configKeyForRepoId(card.repoId, repositories)

  /**
   * Every ticket's state as its tracker reports it NOW — the pills on the right of the
   * tree. Empty until the read lands, and empty for good whenever there is no answer.
   *
   * A SECOND READ, deliberately after the first rather than beside it. `plans:detail` is
   * a cloud read that cannot fail slowly and is what the page is made of; this one goes
   * to github.com and to an Atlassian site, and is decoration. Sequenced on `detail`
   * because the keys come out of it, and that ordering is also what makes the tree
   * render at cloud speed and gain its pills a moment later rather than waiting on a
   * tracker to draw a list the cloud already answered.
   *
   * SKIPPED ENTIRELY for a plan on a repository this machine has not configured — the
   * ordinary case for a teammate's — because `tasks:ticketStatuses` would have nothing
   * to resolve the tracker coordinates against and could only answer `{}`. Asking is
   * then two IPC hops and a promise for a known answer.
   *
   * Never throws into the page: a rejected bridge call leaves the map empty, which is
   * the same thing an unreadable tracker leaves, and the same thing the rows already
   * draw. There is no error state here because there is nothing a reader would do with
   * one — see `PlanTicketStates`.
   */
  const [ticketStates, setTicketStates] = useState<PlanTicketStates>({})

  /**
   * THE COMMENTS ON THIS PLAN, and everything the spec needs to draw them.
   *
   * Keyed on the SESSION the read came back with, not on `card.id`: a plan that turned out
   * not to be visible has no session, and asking for its comments would be one more query
   * answering nothing. The hook treats `undefined` as "no plan", which is an answer rather
   * than a pending read.
   */
  const comments = usePlanComments(detail?.session?.id)
  /**
   * Bumped whenever a link is added or removed, so the history below reads itself again —
   * the database logged the change, and nothing else would tell the history it happened.
   * A spec save needs no counter of its own: it moves the session's `updatedAt`, which is
   * the other half of the history's `version`.
   */
  const [linksVersion, setLinksVersion] = useState(0)
  const bumpLinks = useCallback(() => setLinksVersion((n) => n + 1), [])
  const { status } = useAuth()
  const viewerId = status.user?.id
  /**
   * The reader themselves, for the box they write a comment in — their address and their
   * photo.
   *
   * THE PHOTO COMES FROM THE ACCOUNT STORE AND NOT FROM `avatarByAuthor`, which is the only
   * subtle thing here. That map is built by `fetchAuthors` from the authors of the comments
   * that EXIST, so on a plan the reader has never written on it does not contain them —
   * their own composer would be the one card on the page drawing a generic glyph. `useAvatar`
   * is the same photo the sidebar and the settings rail draw, already in hand, with no read.
   *
   * MEMOISED because it goes into `specComments`, which is memoised precisely so that the
   * spec is not re-parsed while the reader scrolls.
   */
  const viewerAvatar = useAvatar()
  const viewer = useMemo(
    () => (viewerId
      ? { name: status.user?.email ?? viewerId.slice(0, 8), avatarUrl: viewerAvatar ?? undefined }
      : undefined),
    [viewerId, status.user?.email, viewerAvatar],
  )

  /**
   * The threads, built once per read — MEMOISED BECAUSE THE LAYER DEPENDS ON THE IDENTITY.
   *
   * The relocation pass keys on the comments array it was handed: a fresh array per render
   * would re-walk the whole rendered document and re-search every quotation on every
   * render, including the ones this page does while the reader merely scrolls.
   */
  const threads = useMemo(
    () => buildPlanCommentThreads(comments.read?.comments ?? []),
    [comments.read],
  )

  /**
   * One turn, decorated: who, when, and whether this reader may touch it.
   *
   * THE ONE PLACE A COMMENT BECOMES SOMETHING DRAWABLE, which is why the orphan list takes
   * turns rather than comments: a second spelling of "whose photo, and how the timestamp
   * reads" would be two answers to keep in step for the same person on the same page.
   *
   * The author is resolved the way the plans list resolves the author of a plan, so a
   * colleague is one person across the two surfaces. `canEditPlanComment` is the
   * interface's half of AC4 and is deliberately the weaker half — `plan_comments`' policies
   * are what actually refuse a write on somebody else's comment. What this buys is that the
   * ordinary case looks ordinary.
   */
  const turnOf = useCallback((comment: PlanComment): CommentTurn => {
    const at = comment.createdAt ? new Date(comment.createdAt).getTime() : NaN
    return {
      id: comment.id,
      author: {
        name: planAuthor(comment.authorId, comments.read?.emailByAuthor ?? {}),
        avatarUrl: comments.read?.avatarByAuthor[comment.authorId],
      },
      date: Number.isFinite(at) ? formatTimestamp(at, now, t) : undefined,
      body: comment.body,
      canEdit: canEditPlanComment(comment, viewerId),
    }
  }, [comments.read, now, t, viewerId])

  /**
   * Everything the spec's comment layer runs on, or `null` for "not yet, or nowhere to
   * write".
   *
   * `null` COVERS THREE CASES AND THEY ARE ONE ANSWER: the read has not come back, the read
   * failed, or there is no session. In all three the page has no comments it can trust and
   * no id to write against, so it renders the spec as plain prose — see `SpecBody`.
   */
  const specComments: SpecComments | null = useMemo(() => {
    const sessionId = detail?.session?.id
    const read = comments.read
    if (!sessionId || !read || read.failed) return null

    const byId = new Map<string, PlanCommentThread>(threads.map((thread) => [thread.head.id, thread]))

    /**
     * The thread heads, in the shape the layer speaks — `FileComment`, which is the store's
     * type and the one the four other callers pass.
     *
     * ONLY THE HEADS are anchored. A reply carries no passage of its own: it belongs to the
     * conversation, and the conversation is anchored where its first comment was left. The
     * replies travel to the card through `thread` below.
     */
    const asFileComment = (thread: PlanCommentThread): FileComment => ({
      id: thread.head.id,
      anchor: null,
      quote: thread.head.quote,
      body: thread.head.body,
      createdAt: thread.head.createdAt ? new Date(thread.head.createdAt).getTime() : 0,
    })

    const heads: FileComment[] = threads.map(asFileComment)

    /**
     * The threads with no passage at all, named for the layer — which cannot work it out,
     * since an empty quote means a note on the whole file everywhere else in the app.
     *
     * A head gets here by being a reply whose own head was deleted: `on delete set null`
     * promotes it rather than taking it down with its parent, and a reply carries no quote
     * of its own. Left unsaid, it would be a comment in the database and on no screen —
     * see `isOrphanedPlanCommentThread`. It stays in `heads` above as well, where it is
     * inert: the layer marks only what carries a quote.
     */
    const anchorless: FileComment[] = threads.filter(isOrphanedPlanCommentThread).map(asFileComment)

    const thread = (id: string): CommentThread | undefined => {
      const found = byId.get(id)
      if (!found) return undefined
      const head = turnOf(found.head)
      return {
        author: head.author,
        date: head.date,
        canEdit: head.canEdit,
        replies: found.replies.map(turnOf),
        // A reply carries no quote: its anchor is the head's, and storing a second copy of
        // the passage would give the layer two comments to relocate onto one place.
        onReply: (body) => comments.create({ sessionId, parentId: id, anchor: null, quote: '', body }),
        onSaveReply: (replyId, body) => comments.update(replyId, body),
        onDeleteReply: (replyId) => comments.remove(replyId),
      }
    }

    /**
     * EVERY WRITE'S ANSWER IS HANDED ON, where each of these used to `void` it.
     *
     * The hook has always resolved to whether the row was written — it is the only thing
     * that knows, since the refusals happen in Postgres — and six `void`s threw that away
     * on the way to the card. What the reader saw was the card closing on a comment RLS
     * had refused, or a Delete quietly restoring its comment on the next refetch. The card
     * is what draws the failure; this only has to stop swallowing it.
     */
    const source: CommentSource = {
      comments: heads,
      viewer,
      add: (comment) => comments.create({
        sessionId, anchor: null, quote: comment.quote, body: comment.body,
      }),
      update: (id, body) => comments.update(id, body),
      remove: (id) => comments.remove(id),
      thread,
    }

    /**
     * The threads the layer could not place — AC5.
     *
     * Asked for by the layer, in its own render, with the heads it could not find: only it
     * knows which passages are still in the document, and only this page knows how to draw
     * a comment. The heads come back in the shape they were handed over in, so `byId` is
     * what turns each one back into its conversation.
     *
     * Both kinds arrive here — the quotations the rewritten spec no longer contains, and
     * the `anchorless` ones above, which never had a passage to look for. They are the same
     * thing to a reader, and `OrphanedThread` draws either: `Quote` renders nothing for an
     * empty passage, so a promoted reply comes out as its author, its date and its words.
     */
    const renderOrphans = (lost: readonly FileComment[]): ReactNode => lost.map((head) => {
      const found = byId.get(head.id)
      return found && <OrphanedThread key={head.id} thread={found} turnOf={turnOf} />
    })

    return { source, renderOrphans, anchorless }
  }, [detail?.session?.id, comments, threads, turnOf, viewer])

  useEffect(() => {
    setTicketStates({})
    const keys = detail?.tickets.map((ticket) => ticket.key) ?? []
    if (!repoConfigKey || keys.length === 0) return

    let cancelled = false
    window.electronAPI.tasks.ticketStatuses(repoConfigKey, keys)
      .then((next) => {
        if (!cancelled) setTicketStates(next)
      })
      .catch(() => {
        // Left empty rather than reported: see above.
      })
    return () => { cancelled = true }
  }, [detail, repoConfigKey])

  /**
   * Escape goes back to the LIST, not out of the whole page.
   *
   * PageModal listens for Escape on `window` too and closes the modal, so this has to
   * run first AND stop the other listener — which is what the capture phase plus
   * `stopImmediatePropagation` does. Plain `stopPropagation` would not help: both
   * listeners are on the same target, and only the "immediate" form stops the others
   * there. Mounted with this page, so Escape goes on closing the modal from the list.
   *
   * A COMMENT BUBBLE OWNS ITS OWN ESCAPE, and this has to stand aside for it. Capture on
   * `window` runs before anything the bubble could bind, so without the test below the key
   * that closes a half-written comment would close the plan instead — and take the comment
   * with it. `[data-comment-composer]` is the marker every box in this app that owns its
   * keystrokes carries, and the drawer's own listeners bail on exactly the same selector;
   * see `KEY_OWNING_SURFACES` in `FilePreviewPanel`.
   */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (e.target instanceof Element && e.target.closest('[data-comment-composer]')) return
      e.preventDefault()
      e.stopImmediatePropagation()
      onBack()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onBack])

  /**
   * The status as the ROW says it once the read is in — it may have been changed here, or
   * by somebody else since the list was drawn — and the card's until then.
   */
  const planStatus = toStatus(detail?.session?.status ?? card.status)
  const { tone, labelKey } = STATUS_LOOK[planStatus]
  const statusOptions = useMemo(
    () => PLAN_STATUSES.map((value) => ({ value, label: t(STATUS_LOOK[value].labelKey), tone: STATUS_LOOK[value].tone })),
    [t],
  )
  const [statusError, setStatusError] = useState<'denied' | 'failed' | null>(null)

  /**
   * Set the status by hand. The database holds it against the agent's later uploads and
   * records the change in the history (20260923150000).
   */
  const changeStatus = useCallback(async (value: string) => {
    const id = card.id
    if (!(PLAN_STATUSES as readonly string[]).includes(value) || value === planStatus) return
    const next = value as PlanStatus
    let result: PlanStatusUpdateResult
    try {
      result = await window.electronAPI.plans.updateStatus({ id, status: next })
    } catch {
      result = { status: 'failed' }
    }
    if (cardIdRef.current !== id) return
    if (result.status !== 'saved') {
      setStatusError(result.status)
      return
    }
    setStatusError(null)
    const updatedAt = result.updatedAt
    setDetail((prev) => prev?.session
      ? { ...prev, session: { ...prev.session, status: next, updatedAt } }
      : prev)
    onStatusChange?.(id, next)
  }, [card.id, planStatus, onStatusChange])

  /**
   * The status, drawn ONCE and rendered in two places — the pinned bar while the reader
   * has scrolled past the heading, the heading itself before that. One expression rather
   * than two copies, because the two are the same fact and a pill that changed shape on
   * scroll would read as a second, different status.
   *
   * A picker once the read has a session, since there is no row to write before that — and
   * only for a reader the database lets edit it. Anyone else gets the plain pill: a picker
   * whose every choice comes back refused is an offer the page knows it cannot keep.
   */
  // `xl` beside the heading; `md` in the pinned bar, the height of the buttons it sits with
  // (a `sm` Button, ShareButton's too, is 28px).
  const statusChipAt = (size: 'xl' | 'md') => detail?.session?.viewerCanEdit
    ? (
      <Status
        label={t(labelKey)}
        tone={tone}
        options={statusOptions}
        value={planStatus}
        onSelect={(value) => { void changeStatus(value) }}
        align="right"
        size={size}
      />
    )
    : <Status label={t(labelKey)} tone={tone} size={size} />
  const session = detail?.session

  /**
   * The agent on THIS machine that is writing this plan — the one whose `planId` is this
   * row, set by the desktop from the agent's own spec or picked by hand from its sidebar.
   *
   * The ticket page's banner, for a plan: the fact, the way to go and look, and the way to
   * cut the link. Only local agents, and that is narrower than the ticket's `hasAgent`,
   * which also reads the org roster: a plan link is an agent's metadata, and a teammate's
   * agent has no terminal here to open or to detach anyway.
   *
   * The selector returns a string, so the pty's constant rewrites of `terminals` do not
   * re-render this page — only an agent picking up or dropping the plan does.
   */
  const agentTerminalId = useStore((s) => s.terminals.find((terminal) => terminal.metadata?.planId === card.id)?.id ?? null)
  const agentBannerActions = useMemo(
    () =>
      agentTerminalId
        ? [
            {
              label: t('tasks.viewAgent'),
              icon: BotMessageSquare,
              primary: true,
              // Closing first is what makes the agent appear: this page is a modal over
              // the terminals. The ticket page's `viewAgent`, verbatim.
              onClick: () => {
                const { setActiveTerminal, closeModal } = useStore.getState()
                closeModal()
                setActiveTerminal(agentTerminalId)
              },
            },
            {
              label: t('tasks.detachAgent'),
              icon: Unlink,
              title: t('plans.detachAgentHint'),
              onClick: () => useStore.getState().detachPlanFromAgent(agentTerminalId),
            },
          ]
        : undefined,
    [agentTerminalId, t],
  )

  // Zero for "no such timestamp", the sentinel `planRecency` and `PlanRow` already use
  // for one — an unparseable stamp lands there too, since `NaN > 0` is false.
  const syncedAt = session?.specSyncedAt ? new Date(session.specSyncedAt).getTime() || 0 : 0
  /**
   * The markdown this row actually holds, or `undefined` for "none to render".
   *
   * A whitespace-only spec is no spec: it is what a file created and not yet written to
   * uploads as, and rendering it would draw an empty panel where a sentence belongs. Held
   * here rather than re-tested in each branch below, because the oversize flag and the
   * presence of markdown are read TOGETHER and a second spelling of "has a spec" is how
   * the two fall out of step.
   */
  const spec = session?.spec?.trim() ? session.spec : undefined

  /**
   * Where `/magic:plan-change` could be run on this plan: the spec file on THIS machine and
   * the repository it lives in, or why there is none. `null` while it is being asked.
   *
   * ASKED OF MAIN, BY ID. The row carries a hash of the spec's path and never the path
   * itself (it is org-readable, and a path carries a home directory), so only the side
   * that can hash the files on this disk can answer. Keyed on the session the read came
   * back with, like the comments: no session is no plan to rework.
   */
  const [localSpec, setLocalSpec] = useState<PlanLocalSpec | null>(null)
  const sessionId = session?.id
  useEffect(() => {
    setLocalSpec(null)
    if (!sessionId) return
    let cancelled = false
    window.electronAPI.plans.localSpec(sessionId)
      .then((next) => { if (!cancelled) setLocalSpec(next) })
      .catch(() => { if (!cancelled) setLocalSpec({ ok: false, reason: 'failed' }) })
    return () => { cancelled = true }
  }, [sessionId])
  /** The sentence a disabled button owes the reader, once the answer is in. */
  const changeBlocked = localSpec && !localSpec.ok ? t(CHANGE_BLOCKED_KEY[localSpec.reason]) : undefined
  /**
   * Open a new agent on the spec, the command typed and NOT sent: the change request is
   * the reader's to write, so the draft stops at the path and leaves them the caret. Asked
   * for through `new-terminal`, as every surface does, so the agents page keeps every guard
   * on creating one. It opens in the repository root main resolved, which is what the
   * skill checks the spec against.
   */
  const reworkPlan = () => {
    if (!localSpec?.ok) return
    const detail: NewTerminalDetail = {
      cwd: localSpec.repoPath,
      initialPrompt: planChangePrompt(localSpec.path),
      promptMode: 'draft',
      metadata: { title: planLabel(card) },
    }
    window.dispatchEvent(new CustomEvent<NewTerminalDetail>('new-terminal', { detail }))
  }

  /**
   * Read the plan again QUIETLY — no loading state, and a failed read keeps what is on
   * screen. After a change of who may see the plan, and for the live channel (#306).
   *
   * SERIALIZED: an agent writing a spec uploads it in bursts, so a run of events issues at
   * most two reads, the last one reflecting all of them. See `createLatestWriter`.
   */
  const detailRead = useMemo(() => createLatestWriter<string>(async (id) => {
    const next = await window.electronAPI.plans.detail(id)
    if (cardIdRef.current === id && !next.failed) setDetail(next)
  }), [])
  const refreshDetail = useCallback(() => detailRead(card.id), [card.id, detailRead])

  /**
   * WHO ELSE IS ON THIS PLAN, and the spec and comments as they land (#306).
   *
   * The spec: read the row again, and draw what Claude has just written.
   *
   * The comments: read them again, a deletion included (it arrives on this plan's own
   * channel, see `plan-live.ts`).
   */
  const presentMembers = usePlanLive(detail?.session?.id, {
    onSpecChanged: refreshDetail,
    onCommentsChanged: comments.refresh,
  })

  /**
   * THEIR FACES, from what the page can already reach: the photos of the plan's organization
   * (the same `useMemberAvatars` read the members roster makes), then those of the
   * comments' authors — the only source on a plan of a personal repository, which has no
   * organization. The presence payload carries no photo on purpose (see `PlanPresenceMember`),
   * and anyone found in neither wears their initial.
   *
   * THE READER FIRST, and always: the stack says who is on the plan, and they are. Drawn from
   * `viewer` rather than from presence, which leaves them out (`plan-live.ts` skips its own
   * id), so their face is there from the first frame instead of after a round trip, and it
   * is the photo they set rather than the organization's copy of it.
   */
  const orgAvatars = useMemberAvatars(card.orgId ? [card.orgId] : [])
  const authorAvatars = comments.read?.avatarByAuthor
  /**
   * THE HANDLE ON HOVER, the email only while there is none: an address is the one name a
   * person cannot choose the look of (see `profiles.username`). The colleagues' handles come
   * with their presence; the reader's own is read once, from their own profile.
   */
  const ownUsername = useOwnUsername(viewerId)
  const present: AvatarStackPerson[] = useMemo(
    () => [
      ...(viewerId && viewer
        ? [{ id: viewerId, name: `${ownUsername ?? viewer.name}${t('org.you')}`, src: viewer.avatarUrl ?? null }]
        : []),
      ...presentMembers.map((member) => ({
        id: member.userId,
        name: member.username ?? member.email,
        src: orgAvatars[member.userId] ?? authorAvatars?.[member.userId] ?? null,
      })),
    ],
    [viewerId, viewer, ownUsername, t, presentMembers, orgAvatars, authorAvatars],
  )

  /** The edit policy was changed from `PlanAccess`: drawn at once, before the re-read. */
  const editPolicySaved = useCallback((updatedAt: string, editPolicy: PlanEditPolicy) => {
    setDetail((prev) => prev?.session
      ? { ...prev, session: { ...prev.session, editPolicy, updatedAt } }
      : prev)
  }, [])

  /**
   * The actions on the plan AS A WHOLE, carried by the sticky bar so they stay in reach
   * however far down the spec the reader is: reworking it opens an agent, it edits
   * nothing here. Only once the read has a session, since there is no plan to rework
   * before that. Disabled for a reason the reader cannot see, so the reason is the
   * tooltip, and said again under the heading.
   *
   * Then who may see the plan and set its status: for its author and an org admin (who is never
   * offered `personal`), nothing for anyone else. On a plan of a personal repository, the
   * author invites people from their organizations. `detail` rather than `session` for
   * the invitation list, which only the detail read carries.
   *
   * FIRST, WHO HAS IT OPEN (#306), as faces, the reader's own first: in the bar for the
   * reason the actions are, so it stays in sight however far down the spec the reader is.
   */
  /**
   * The outline's anchors. `specRef` is the document's own box, where its headings are
   * read from; `outlineRootRef` holds every `data-outline` section.
   */
  const outlineRootRef = useRef<HTMLDivElement>(null)
  const specRef = useRef<HTMLDivElement>(null)
  const ticketCount = detail?.tickets.length ?? 0
  const outlineSections = useMemo<PlanOutlineSection[]>(() => [
    { id: 'tickets', label: t('plans.detail.tickets'), icon: Ticket, count: ticketCount || undefined },
    { id: 'links', label: t('plans.links.title'), icon: Link2 },
    { id: 'idea', label: t('plans.detail.idea'), icon: Lightbulb },
    { id: 'spec', label: t('plans.detail.spec'), icon: FileText, holdsSpec: true },
    { id: 'history', label: t('plans.history.title'), icon: History },
  ], [t, ticketCount])
  const outline = usePlanOutline({
    sections: outlineSections,
    rootRef: outlineRootRef,
    specRef,
    paneRef,
    top: TOP_BAR_H,
    ready: !!session,
  })

  /**
   * The history is READ WHEN IT COMES NEAR THE SCREEN, once, and kept: it is a read of its
   * own (every revision, and a diff per row), and the reader who opened the plan to read
   * the spec should not pay for it. The margin starts it a little before it is reached.
   */
  const historyRef = useRef<HTMLElement>(null)
  const [historyShown, setHistoryShown] = useState(false)
  useEffect(() => {
    const el = historyRef.current
    const pane = paneRef.current
    if (historyShown || !el || !pane) return
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setHistoryShown(true) },
      { root: pane, rootMargin: '0px 0px 400px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [historyShown, paneRef, session])

  const planActions = session && (
    <div className="flex shrink-0 items-center gap-2">
      <AvatarStack people={present} max={4} label={t('plans.presence.label')} className="mr-1" />
      <Button
        icon={NotebookPen}
        onClick={reworkPlan}
        disabled={!localSpec?.ok}
        title={changeBlocked ?? t('plans.detail.changeHint')}
      >
        {t('plans.detail.change')}
      </Button>
      {detail && (
        <PlanAccess
          session={session}
          viewerId={viewerId}
          collaborators={detail.collaborators}
          onEditPolicySaved={editPolicySaved}
          onChange={refreshDetail}
        />
      )}
    </div>
  )

  return (
    <div className="flex flex-col">
      {/* The trail out, and the band the page scrolls under. Full-bleed via the negative
          margins so nothing slides past an inset edge, and `bg-bg-secondary` because that
          is PageModal's own panel colour: anything else would read as a floating
          toolbar.

          WHAT IT CARRIES DEPENDS ON `condensed`, the arrangement `Tasks/TaskDetailPage`
          settled on for the same bar: the title and the status STAND IN for the heading
          once it has gone behind the band, and are absent while the heading itself is on
          screen — two copies of a title six pixels apart is not a reminder, it is a
          duplicate. What fills the bar before that is the repository name, in grey: the
          one piece of the header worth keeping at a glance and the only thing here that
          does not repeat something visible. */}
      <StickyBar height={TOP_BAR_H} stuck={condensed} className="-mx-6 px-6">
        {/* `Button tone="ghost"` — no plate at rest, which is what a trail out of a page
            should be: it is not an action the reader came here for. `-ml-2` pulls the
            label's optical left edge back onto the page's own inset, which the button's
            own horizontal padding would otherwise push in by twelve pixels. The ticket
            page's bar is drawn the same way, and they are the same object. */}
        <Button
          tone="ghost"
          icon={ArrowLeft}
          onClick={onBack}
          title={t('plans.detail.back')}
          className="-ml-2"
        >
          {t('plans.detail.back')}
        </Button>
        {condensed ? (
          <>
            {/* THE BADGE COMES WITH THE TITLE, the way a task's key does in its own
                pinned bar: the bar stands in for the heading it replaced, and the heading
                is `#7` and a name. Without it the reader who has scrolled has nothing on
                screen naming which plan this is other than a truncated title.

                The row's own type size, not the heading's: this is the title standing in
                for itself in a 56px band, not a second `h1`. `title` on the element so
                a name the bar has to truncate is still readable on hover. */}
            <PlanIdBadge number={card.number} />
            <Text className="min-w-0 flex-1 truncate" title={planLabel(card)}>
              {planLabel(card)}
            </Text>
            {planActions}
            {/* Pinned to the right edge, where the heading's own pill sits: the bar is
                the heading, so the two must not swap sides as one replaces the other. */}
            {statusChipAt('md')}
          </>
        ) : (
          <Text tone="secondary" className="min-w-0 flex-1 truncate opacity-50">
            {card.repoName ?? t('plans.noRepo')}
          </Text>
        )}
        {!condensed && planActions}
      </StickyBar>

      {/* THE OUTLINE BESIDE THE DOCUMENT: "On this page", pinned under the bar, every
          section and the spec's headings one click away. Drawn once the read is in, since
          it lists what the read brought; left out on a narrow window, where the column it
          would take is the document's. */}
      <div ref={outlineRootRef} className="flex items-start gap-8">
        {session && (
          <PageOutline
            label={t('plans.detail.outline')}
            entries={outline.entries}
            activeId={outline.activeId}
            onSelect={outline.go}
            top={TOP_BAR_H}
            className="hidden lg:flex w-52 flex-shrink-0"
          />
        )}
        <div className="min-w-0 flex-1 max-w-[860px] pt-2 pb-16">

      {/* The heading is the CARD's, drawn before the read comes back and unchanged by it:
          the reader clicked this row and must see its title straight away, not a spinner
          where the name of the thing they opened should be. */}
      <div ref={titleRef} className="flex items-start justify-between gap-4 min-w-0">
        {/* Badge, then name — the row's order, so the list and the page it opens read the
            same way down the left edge. At `md`, the size a ticket's key wears on ITS
            page: this is a heading, and the list's 24px badge beside a `text-xl` title
            read as a caption that had come adrift from it.

            `items-center` centres the two on their HEIGHTS, which is what `TaskDetailPage`
            settled on for the same pair: hung from the first line's cap height the badge
            sits visibly high on the one-line titles that are most of them. */}
        <div className="flex items-center gap-3 min-w-0">
          <PlanIdBadge number={card.number} size="lg" />
          <h1 className="min-w-0 text-xl font-semibold text-ink break-words">{planLabel(card)}</h1>
        </div>
        {/* The status stays with the heading it qualifies. The actions on the plan went
            up into the sticky bar, where they stay within reach however far down the
            spec the reader has scrolled. */}
        <div className="flex shrink-0 items-center gap-3">
          {statusChipAt('xl')}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text-secondary">
        <RepoColorChip colorKey={repoConfigKey} label={card.repoName ?? t('plans.noRepo')} />
        {/* The author as the LIST'S OWN LABEL, not as a phrase. The plans list settled
            on chips — "three chips, not three phrases separated by spaces" — and this
            page was still drawing the same person as loose text beside a bare avatar,
            so the one thing a reader moves between showed up in two shapes.

            `alt=""` because the author is named in the very next breath; an alt
            repeating the adjacent label makes a screen reader say the same person
            twice. `truncate` because an address has no maximum length. */}
        <Label avatar={{ src: card.avatarUrl ?? null, alt: '' }} truncate>
          {card.author}
        </Label>
        {/* Only once the read is in: `specSyncedAt` is on the session, not on the card,
            and it is the one line here that says something about the SPEC rather than
            about the plan. Guarded against a timestamp no Date can parse. */}
        {syncedAt > 0 && (
          <span>{t('plans.detail.syncedAt', {
            when: t('relative.ago', { time: formatTimestamp(syncedAt, now, t) }),
          })}</span>
        )}
      </div>
      {/* Said in place, as the ticket page says a repository with no local folder: the
          tooltip alone is invisible until someone hovers a button that does nothing. */}
      {changeBlocked && (
        <Text tone="secondary" className="mt-2 block opacity-70">{changeBlocked}</Text>
      )}

      {detail === null ? (
        <p className="py-10 text-center text-sm text-text-secondary">{t('common.loading')}</p>
      ) : detail.failed ? (
        /* BEFORE the not-found branch, exactly as on the list: a read that errored has no
           session either, and "this plan is not available" over a dropped connection is a
           claim about the reader's access that nothing here has evidence for. */
        <Notice Icon={CloudOff} title={t('plans.error.title')} body={t('plans.error.body')}>
          <button type="button" onClick={retry} className={`${BTN_PRIMARY} mt-1`}>
            <RotateCcw className="w-3.5 h-3.5" />
            {t('common.retry')}
          </button>
        </Notice>
      ) : !session ? (
        /* RLS answers "no such plan" and "not yours" identically — an empty result — so
           this says exactly that much and no more. Reachable from a list that is a few
           minutes old: the session may have been deleted, or the repository unshared,
           since the row was drawn. */
        <Notice
          Icon={AlertTriangle}
          title={t('plans.detail.notFound')}
          body={t('plans.detail.notFoundHint')}
        />
      ) : (
        <>
          {/* The ticket page's banner, in its green and with its two verbs: the first thing
              under the heading, because it is a fact about the whole plan rather than about
              any one tab of it. */}
          {agentTerminalId && (
            <Banner variant="success" icon={BotMessageSquare} className="mt-6" actions={agentBannerActions}>
              {t('plans.hasAgentHint')}
            </Banner>
          )}

          {/* ONE PAGE, NO TABS: the tickets it filed and the links first (what a reader
              comes back for), then the idea, the spec and the history, each with its `data-outline` anchor for the column
              on the left. A tab hid everything but itself, so the reader of the spec could
              not see the plan had twelve tickets without leaving it. */}
          <section data-outline="tickets">
          <SectionHeading>{t('plans.detail.tickets')}</SectionHeading>
          {detail.tickets.length === 0 ? (
            <p className="py-6 text-center text-sm text-text-secondary bg-surface-subtle rounded-xl">
              {t('plans.detail.noTickets')}
            </p>
          ) : (
            <TicketTree
              groups={groupPlanTickets(detail.tickets)}
              configKey={repoConfigKey}
              states={ticketStates}
            />
          )}
          </section>

          <section data-outline="links">
          {/* The plan's external links (Figma, Notion, a Claude artifact) under its tickets
              and in their shape. Rows of their own, never part of the spec below. */}
          <PlanLinks
            sessionId={session.id}
            ownerId={session.ownerId}
            viewerId={viewerId}
            heading={(title) => <SectionHeading>{title}</SectionHeading>}
            onChange={bumpLinks}
          />
          </section>

          <section data-outline="idea">
            <SectionHeading hint={t('plans.detail.ideaHint')}>{t('plans.detail.idea')}</SectionHeading>
            {session.idea ? (
              <div className="px-4 py-3 rounded-xl bg-surface-subtle">
                <p className="text-sm text-ink/80 whitespace-pre-line">{session.idea}</p>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-text-secondary bg-surface-subtle rounded-xl">
                {t('plans.detail.noIdea')}
              </p>
            )}
          </section>

          <section data-outline="spec">
          <SectionHeading hint={t('plans.detail.specHint')}>{t('plans.detail.spec')}</SectionHeading>
          {statusError && (
            <Banner variant="danger" bordered className="mb-3">
              {t(statusError === 'denied' ? 'plans.detail.statusDenied' : 'plans.detail.statusFailed')}
            </Banner>
          )}
          {/* FOUR STATES, each said out loud, because a blank panel is what this page
              was built to stop being:
                · the markdown, rendered;
                · the markdown AND the oversize flag, which is a spec that synced while
                  it was small enough and has since grown past the ceiling;
                · too large to sync and nothing stored, a finished document on somebody
                  else's disk that will never arrive on its own;
                · not written yet, which is the ordinary first minutes of a session and
                  really will fill in.
              THE FLAG ALONE DOES NOT DECIDE, and that is the whole of this branching.
              `specFields` sends `specOversize: true` and NOTHING ELSE for an oversize
              read, and `CloudStore.planSessionRow` omits rather than nulls, so the last
              good markdown and the `spec_synced_at` beside it both survive in the row. A
              flag-first test would therefore hide a document the page is holding and call
              it "never uploaded", directly under a header still reading "Spec updated
              <date>". So the markdown wins when there is any, and the flag downgrades it
              to a stale copy instead of suppressing it; only a row with no markdown at all
              gets the "never uploaded" wording, which is the one place it is true. */}
          <div ref={specRef} className="px-6 py-5 rounded-xl bg-surface">
            {spec ? (
              <>
                {session.specOversize && (
                  /* ABOVE the markdown, not below it: a caveat placed after a long
                     document is read once the stale content it warns about already has
                     been. */
                  <p className="mb-4 flex items-start gap-2 text-sm text-text-secondary">
                    <FileWarning className="w-4 h-4 shrink-0 mt-0.5 text-yellow" />
                    {t('plans.detail.specOversizeStale')}
                  </p>
                )}
                <SpecBody content={spec} comments={specComments} />
                {/* The comments did not load. Said out loud rather than swallowed: the spec
                    is readable either way, but a page that silently drew no comments over a
                    failed read would be telling the reader their colleagues said nothing. */}
                {comments.read?.failed && (
                  <p className="mt-4 flex items-start gap-2 text-sm text-text-secondary">
                    <CloudOff className="w-4 h-4 shrink-0 mt-0.5" />
                    {t('plans.comments.failed')}
                  </p>
                )}
                {/* The read succeeded and is INCOMPLETE, which is a different sentence and
                    therefore a different line: the comments above are all real, there are
                    simply more of them than the cap brings back. Said for the reason the
                    failure above is said — a reader who has just written a comment on a
                    very long thread would otherwise watch it not appear, and conclude the
                    write was lost rather than that the list is capped. */}
                {comments.read?.truncated && (
                  <p className="mt-4 flex items-start gap-2 text-sm text-text-secondary">
                    <FileWarning className="w-4 h-4 shrink-0 mt-0.5" />
                    {t('plans.comments.truncated')}
                  </p>
                )}
              </>
            ) : session.specOversize ? (
              <p className="flex items-start gap-2 text-sm text-text-secondary">
                <FileWarning className="w-4 h-4 shrink-0 mt-0.5 text-yellow" />
                {t('plans.detail.specOversize')}
              </p>
            ) : (
              <p className="text-sm text-text-secondary">{t('plans.detail.specPending')}</p>
            )}
          </div>
          </section>

          {/* Who changed the spec and the links, and how (by hand or with Claude), with the
              diff of the revision selected. Read once the section first comes near the
              screen, not with the page: most readers never scroll that far. */}
          <section data-outline="history" ref={historyRef}>
            <SectionHeading>{t('plans.history.title')}</SectionHeading>
            {historyShown && (
              <PlanHistory
                sessionId={session.id}
                version={`${session.updatedAt ?? ''}:${linksVersion}`}
                now={now}
              />
            )}
          </section>
        </>
      )}
        </div>
      </div>
    </div>
  )
}

/**
 * The reader's own handle, or null while it is being read, on failure, and when they have
 * none. Asked again only when the account changes.
 */
function useOwnUsername(userId: string | undefined): string | null {
  const [username, setUsername] = useState<string | null>(null)
  useEffect(() => {
    setUsername(null)
    if (!userId) return
    let alive = true
    window.electronAPI.profile
      .getAccountSettings()
      .then((settings) => { if (alive) setUsername(settings.username) })
      .catch(() => { /* the email stands in */ })
    return () => { alive = false }
  }, [userId])
  return username
}
