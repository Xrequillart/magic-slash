import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ListTodo, RefreshCw, SearchX } from '@ds/desktop/icons'
// The app's own GitHub mark, not a lucide icon: lucide v1 dropped every brand
// glyph, and this one was already drawn here for the tracker badges.
import { Github } from '@ds/desktop/icons'
import type { RepositoryConfig, TaskBoardColumn } from '../../../types'
import { useConfig } from '../../hooks/useConfig'
import { useOrgAgents } from '../../hooks/useOrgAgents'
import { useTasks } from '../../hooks/useTasks'
import { useSprintSearch } from '../../hooks/useSprintSearch'
import { useStore } from '../../store'
import {
  buildTaskRows,
  countOpenIssues,
  countTotalOpen,
  filterTaskRows,
  hasAgentedIssues,
  mergeSearchIssues,
  NO_FILTER,
  sortTaskRows,
  taskFilterEpics,
  taskFilterRepos,
} from '../../utils/taskRows'
import { buildBoard, countBoard } from '../../utils/taskBoard'
import { buildAgentedIssues, normalizeTicketId, taskAgentRefs, terminalAgentSignature } from '../../utils/taskAgents'
import type { TaskSelection } from '../../utils/taskSelection'
import { seedFromTarget, shouldClearSeededQuery } from '../../utils/taskSelection'
import { readsFrom } from '../../../tracker'
import { useT, type MessageKey, type Translate } from '../../i18n'
import { TaskTable, type TaskBoardNotice, type TaskTableTab } from '@ds/desktop'
import { SweepPane } from '../../components/SweepPane'
import { GitHubNotConnected } from './GitHubNotConnected'
import { TaskDetailPage } from './TaskDetailPage'
import { buildTaskColumns, taskFailureNotices } from './boardColumns'
import { openCountLabel, sprintCountLabel } from './parts'
import { buildTaskFilters, type TaskFilterValue } from './TaskFilters'
import { PICK_BAR_H, PickTicketBanner } from './PickTicketBanner'
import { useTaskAgents } from '../../hooks/useTaskAgent'

/**
 * The two views this page swaps between, ranked. `SweepPane` reads the sign of
 * the gap to pick which way the pages travel: opening an issue sweeps in from
 * the right, going back sweeps out to the right.
 */
function pagePosition(pageKey: string): number {
  return pageKey === 'list' ? 0 : 1
}

/**
 * Every switch here is a sub-page being opened or closed, never a move along a
 * rail — so all of them travel sideways. Declared at module scope because
 * `SweepPane` reads it during render and a fresh closure per render would be a
 * new prop identity every time.
 */
function alwaysSideways(): boolean {
  return true
}

/**
 * The Tasks page — ONE repository's work, as a board of four columns.
 *
 * Structurally `pages/Plans/index.tsx`: the same full-screen shell inside a
 * PageModal, whose title and chrome the modal renders. What it draws is the tickets of
 * the repository named in the picker at the top — its open GitHub issues, its Jira
 * sprint, or both when the repository is tracked in both — dealt into Blocked, Backlog,
 * In progress and Done by `buildBoard`.
 *
 * IT USED TO BE A LIST OF EVERY REPOSITORY AT ONCE, one collapsible card each, and the
 * two changes that followed from becoming a board are worth naming because most of the
 * code below is still shaped by the list:
 *
 *  • ONE REPOSITORY AT A TIME. Four columns holding six repositories' tickets are four
 *    columns nobody can read down. The picker is therefore not a filter with an "all"
 *    state but the page's subject, and it is remembered on the ACCOUNT rather than in
 *    page state — see `Config.tasksRepo` and `repoKey` below. The app keeps no config
 *    file, so the cloud is the only place a picked repository survives being killed.
 *
 *  • EVERY TICKET, including the ones a teammate is already on. The list showed a
 *    sprint's In Progress column only where an agent was attached, because its one
 *    affirmative action was "start an agent" and offering to duplicate work in flight
 *    would have been wrong. A board has a column for work in flight, so showing it is
 *    the point; what the card carries instead is the agent marker. The rule that did
 *    the hiding is gone from `buildTaskRows`.
 *
 * ROWS ARE STILL THE INTERMEDIATE FORM, and still one per TRACKER TARGET rather than
 * per repository: a repo the ladder leaves at `ask` has both trackers configured and
 * contributes a row for each, and two services planned in one Jira project share a
 * single row that names both (see `TaskRow.repos`). The board deals every row's tickets
 * into the same four columns, so a repository tracked in both places gets one board with
 * each card carrying its own tracker's mark.
 *
 * The read happens in the main process (`tasks:listOpenIssues`) and arrives over IPC:
 * nothing here touches the network, and neither the GitHub token nor the Atlassian
 * credential ever crosses the bridge.
 */
/** The table's tabs, one per status. */
function TASK_TABS(t: Translate): TaskTableTab[] {
  return [
    // Open is what nobody has picked up yet: the to-do column alone. Blocked and in
    // progress each have their own tab, so they are not counted twice.
    { id: 'open', label: t('tasks.tab.open'), columns: ['backlog'] },
    { id: 'blocked', label: t('tasks.tab.blocked'), columns: ['blocked'] },
    { id: 'progress', label: t('tasks.tab.progress'), columns: ['progress'] },
    { id: 'done', label: t('tasks.tab.done'), columns: ['done'] },
  ]
}

/** The table's header, the same words whether the tickets are in or still loading. */
function taskHeaders(t: Translate) {
  return {
    ticket: t('tasks.column.ticket'),
    title: t('tasks.column.title'),
    epic: t('tasks.column.epic'),
    priority: t('tasks.column.priority'),
    status: t('tasks.column.status'),
  }
}

export function TasksPage() {
  const { config, updateTasksRepo } = useConfig()
  // Mounting this here fires an `org:listAgents` IPC every time the modal opens.
  // Deliberate, and affordable: it is the only way to know a TEAMMATE has an agent
  // on an issue, the roster is small, and the only other consumer (Team →
  // RepoSection) never co-mounts with this page. (The org realtime subscription is
  // opened once at startup and is not this page's to pay for.)
  const { agents } = useOrgAgents()
  // The other half of the same question, and the half that answers it for someone
  // with no organization at all: the agents running on THIS machine right now.
  //
  // Subscribed to a SIGNATURE, not to the array. `terminals` is rewritten on every
  // pty tick — `updateTerminalState`, `updateTerminalMetadata` and
  // `updateTerminalRepositories` all `.map()` it, and the statusLine writes
  // metadata at a high rate — while the two fields this page reads change only when
  // an agent actually picks up or drops a ticket. A string collapses that into an
  // `Object.is` the store can compare, so the index below is rebuilt when the
  // ANSWER changes rather than several times a second.
  const terminalsKey = useStore((s) => terminalAgentSignature(s.terminals))
  /**
   * The ticket this page was opened ON, when it was opened from somewhere else — the
   * ticket id in the right sidebar. Null whenever the modal was opened by hand.
   *
   * Read here and consumed ONCE below, the same one-shot deep link `Config` takes for
   * `settingsInitialTab`: the field is cleared as soon as it has been applied, so ⌘J
   * afterwards gives the plain backlog rather than replaying the last ticket clicked.
   */
  const tasksInitialTarget = useStore((s) => s.tasksInitialTarget)
  const setTasksInitialTarget = useStore((s) => s.setTasksInitialTarget)
  /**
   * Set when the board is open to CHOOSE a ticket for an agent. It changes exactly two
   * things — what a card's click does, and the banner pinned above the filter bar — and
   * it is read from the store rather than seeded into state because it is a mode that
   * lasts as long as the modal. See `tasksPickAgentId`.
   */
  const pickAgentId = useStore((s) => s.tasksPickAgentId)
  const pickAgentName = useStore((s) => {
    const terminal = s.terminals.find((candidate) => candidate.id === s.tasksPickAgentId)
    return terminal ? terminal.metadata?.title || terminal.name : null
  })
  const pickTicketForAgent = useStore((s) => s.pickTicketForAgent)
  const closeModal = useStore((s) => s.closeModal)
  const t = useT()

  /**
   * What the controls at the top are set to. See `TaskFilters`.
   *
   * Page state and not config: a filter is what you are doing right now, not how you
   * like the page — and the modal unmounts this page when it closes, so a board narrowed
   * to one search term never greets you narrowed the next time you open it. The
   * REPOSITORY is the exception and is not held here at all; see `repoKey` below.
   *
   * Seeded from the target's query when the page was opened on a ticket, so a ticket
   * that has no card here — closed, untracked repository, an id typed by hand — lands on
   * a board narrowed to it and an empty state that says so, rather than on a full board
   * the reader has to search by hand for the ticket they just clicked.
   */
  const seed = seedFromTarget(tasksInitialTarget)

  const [filter, setFilter] = useState<TaskFilterValue>({ ...NO_FILTER, query: seed.query })

  /**
   * The repository the reader has picked SINCE THE PAGE OPENED, and null while they
   * have not.
   *
   * Null is not "no repository": it is "this page has not been told, so fall back" —
   * which the main process resolves against the saved choice and then against the first
   * repository on offer. Three states rather than two, and the third is what lets a
   * saved repository that has since been deleted resolve to something without the page
   * having to detect it.
   *
   * Seeded from the deep-link target, so a ticket clicked in the agent sidebar opens on
   * the board of ITS repository whatever the saved one is. Deliberately NOT persisted:
   * following a link is navigation, not a choice about where you usually work, and
   * writing it would quietly move the board every time somebody clicked a ticket.
   */
  const [repoKey, setRepoKey] = useState<string | null>(seed.selection?.configKey ?? null)

  /**
   * The read, of THAT repository and no other. See `useTasks`: the main process reads
   * the picked repository (and whatever shares its tracker target) and only names the
   * rest, so opening the page costs one repository's queries rather than every one's.
   * With nothing picked yet it falls back to the saved choice, then the first.
   */
  const { snapshot, loading, reload } = useTasks(repoKey)

  /**
   * The selected ticket as a (repository, identity) PAIR, not as the ticket object.
   *
   * Issue numbers and Jira keys are both per repository, so the config key is half
   * the identity either way; the other half is what `TaskSelection` is discriminated
   * on. Holding the pair rather than the object also means a reload re-derives what
   * the detail page shows from the fresh snapshot — and a ticket that has left the
   * list in the meantime sends the page back to it instead of leaving a stale copy
   * open.
   *
   * Null is the list; anything else is that ticket's page. One piece of state for
   * both, so the two views cannot both believe they are on screen.
   *
   * Seeded from the target the page was opened with, in the INITIALISER rather than in
   * an effect, and that is the point: `useTasks` returns `snapshot: null, loading:
   * true` on the first render and the page early-returns a loader, so an effect would
   * not have run yet by the time the snapshot lands. Held as the pair it is, the
   * identity simply waits here until `selection` below can resolve it against the
   * rows — which is also what makes an unresolvable ticket fall back to the filter on
   * its own instead of needing to be detected.
   */
  const [selected, setSelected] = useState<TaskSelection | null>(seed.selection)
  // Which statuses the table lists: open (blocked, to do, in progress), or one of them.
  const [tab, setTab] = useState('open')

  /**
   * The target is consumed exactly once, the way `Config` consumes `settingsInitialTab`.
   * Both pieces of state above are already seeded from it, so all that is left is to
   * put the store back — otherwise the next ⌘J would reopen this page on the ticket
   * somebody clicked in the sidebar an hour ago rather than on their backlog.
   */
  useEffect(() => {
    if (tasksInitialTarget) setTasksInitialTarget(null)
  }, [tasksInitialTarget, setTasksInitialTarget])

  /**
   * The query this page put in the box ITSELF, kept so the effect under `selection` —
   * its only other reader — can tell it apart from anything the reader typed. Empty
   * string when the page was not opened on a ticket, or on one with no query.
   *
   * The seeded STRING rather than a "still to be cleared" flag, because the flag could
   * not tell the two apart: a ticket that never resolves to a row leaves it un-flipped
   * indefinitely, and the reader who then clears the box, searches for something else
   * and opens a ticket by hand would have had their own query wiped. Coming back to a
   * list they narrowed themselves is the correct behaviour, and only the query this
   * page wrote for them is that effect's business.
   */
  const seededQuery = useRef(seed.query)

  /**
   * The one scrolling element of the page, and the offset the backlog was left at.
   *
   * The list and the issue are two pages sharing this pane (see `SweepPane`
   * below), so the pane survives the switch and would otherwise hand the issue
   * the offset the list was scrolled to. Opening one therefore scrolls to the
   * top, and coming back restores what `select` saved — the detail used to be a
   * column beside a list that was never unmounted, and keeping the backlog
   * exactly where it was left is the part of that worth carrying over.
   */
  const paneRef = useRef<HTMLDivElement>(null)
  const listOffsetRef = useRef(0)

  /**
   * The repository the board is showing, and whether its read is still on its way.
   *
   * The PICK wins the moment it is made, so the picker moves as soon as it is used
   * rather than when the read lands — provided it names a repository on offer, which
   * is what lets a deep link to a repository since deleted settle on whatever the main
   * process fell back to. Anything else is the snapshot's own answer: the saved choice,
   * then the first repository, resolved on the other side of the bridge.
   *
   * `switching` is the gap between the two: a snapshot of the repository just left,
   * whose tickets must not be drawn under the name of the one just picked.
   */
  const repo = repoKey && snapshot?.repos.some((entry) => entry.configKey === repoKey)
    ? repoKey
    : snapshot?.configKey ?? ''
  const switching = !!snapshot && repo !== snapshot.configKey
  const groups = useMemo(() => (switching ? [] : snapshot?.groups ?? []), [switching, snapshot?.groups])

  /**
   * THE FILTER BAR'S OWN STUCK TEST IS GONE FROM HERE, and so is the board's.
   *
   * Both were a sentinel in state, an `IntersectionObserver` and a `rootMargin` computed
   * from whatever was pinned above — thirty lines saying twice that a band which has moved
   * cannot report where it started. `FilterBar` and `TaskBoard` own that now; this page
   * owes them one number, `top`, which is what is pinned above the WHOLE pane.
   */

  /**
   * Which tickets already have an agent, per repository, built once for the page.
   *
   * A map rather than a predicate called per row: the alternative walks the whole
   * roster again for each of up to fifty tickets per repository.
   *
   * Built from the SNAPSHOT's keys, not from the rows — the inversion this page used
   * to have the other way up. The rows now need this index to build (a Jira sprint's
   * In Progress column is filtered on it), so deriving it from them would be a
   * cycle. The snapshot's group keys are the same set either way: `buildTaskRows`
   * reorders groups and drops issues, never groups.
   */
  const agentedIssues = useMemo(
    () => buildAgentedIssues(
      // DEDUPLICATED, because an undecided repository contributes two groups and this
      // index is keyed by repository, not by card: the two share one answer to "which
      // of this repo's tickets has an agent", and asking twice would walk the whole
      // roster a second time for a `Set` that must come out identical.
      [...new Set(groups.map((group) => group.configKey))],
      config?.repositories ?? {},
      // Read non-reactively: `terminalsKey` above is this page's subscription to
      // the terminals, and it is in the dependency list in this read's stead.
      taskAgentRefs(agents, useStore.getState().terminals),
    ),
    [groups, config?.repositories, agents, terminalsKey],
  )

  /**
   * Every row the read produced, before either control has had a say.
   *
   * Kept apart from `rows` below because two things need the UNFILTERED set: the
   * "nothing matched" state (which has to know there WAS something to match), and the
   * counter's "of N" form.
   */
  const allRows = useMemo(
    () => buildTaskRows(groups, config?.repositories ?? {}, agentedIssues),
    [groups, config?.repositories, agentedIssues],
  )

  /** Every repository the picker offers — named by the read, not read. */
  const filterRepos = useMemo(
    () => taskFilterRepos(snapshot?.repos ?? [], config?.repositories ?? {}),
    [snapshot?.repos, config?.repositories],
  )

  /**
   * What the controls are set to, with the resolved repository in it.
   *
   * Assembled here rather than held in `filter`, because the repository is the one
   * control whose value the page can work out for itself — and a `useState` seeded from
   * a config that arrives asynchronously would have to be corrected by an effect, which
   * is a render with the wrong board on screen.
   */
  const filterValue: TaskFilterValue = useMemo(() => ({ ...filter, configKey: repo }), [filter, repo])

  /** The rows of the picked repository, before the search and the epic have had a say. */
  const repoRows = useMemo(
    () => (repo ? filterTaskRows(allRows, { ...NO_FILTER, configKey: repo }) : []),
    [allRows, repo],
  )

  /**
   * The epics the picker can offer, off THIS REPOSITORY's rows before the search
   * narrows them — an option list that shrinks as you use it takes away the entry you
   * meant to switch to, and one drawn from every repository would offer epics the board
   * cannot show. An empty array hides the control entirely; see `TaskFilters`.
   */
  const filterEpics = useMemo(() => taskFilterEpics(repoRows), [repoRows])

  /**
   * Whether anybody is on a ticket of THIS repository — what decides whether the agent
   * picker is offered at all. See `hasAgentedIssues`.
   *
   * Off `repoRows` for `filterEpics`' reason: an option list drawn from the narrowed rows
   * would take itself away the moment it was used — picking "with an agent" leaves a
   * board whose every ticket has one, and picking "without" leaves a board with none at
   * all, which would withdraw the very control that has to clear the filter.
   */
  const hasAgents = useMemo(() => hasAgentedIssues(repoRows), [repoRows])

  /**
   * The name of the sprint the board is showing, for the chip beside the repository
   * picker. `undefined` for a GitHub-only repository, and for a Jira one whose read
   * could not name its sprint — `TaskFilters` then draws no chip at all.
   *
   * Off `repoRows` and NOT off `rows`, which is the whole point of taking it here: the
   * sprint is a property of the repository, not of what survived the search, and read
   * from the narrowed rows it would blink out the moment a query matched no Jira ticket
   * — leaving the reader to conclude the sprint had ended.
   *
   * The first Jira row that has one. A repository tracked in both places contributes a
   * GitHub row as well, and two services planned in one Jira project share a single row
   * (see `TaskRow.repos`), so there is at most one sprint here to name.
   */
  const sprintName = useMemo(() => {
    for (const row of repoRows) {
      if (row.tracker === 'jira' && row.sprintName) return row.sprintName
    }
    return undefined
  }, [repoRows])

  /**
   * The columns Jira had to cut short on this repository, as a set the board can ask.
   *
   * Off `repoRows` for `sprintName`'s reason: a column is short or it is not, and that
   * is a fact about the read rather than about what survived the search. Taken from the
   * narrowed rows it would clear itself the moment a query matched nothing, which is
   * precisely the moment the reader most needs to know the board is incomplete.
   *
   * A repository tracked in both places contributes only its Jira row here. The GitHub
   * half caps too, but its own admission is a NUMBER — "50 of 214", off `totalCount` —
   * and it is reported in the page header where it always was. Marking its columns with
   * a `+` as well would say the same thing twice in two different shapes.
   */
  const truncatedColumns = useMemo(() => {
    const columns = new Set<TaskBoardColumn>()
    for (const row of repoRows) {
      if (row.tracker !== 'jira') continue
      for (const column of row.truncatedColumns ?? []) columns.add(column)
    }
    return columns
  }, [repoRows])

  /**
   * The sprint search, and the one condition under which it runs at all.
   *
   * A board with every column whole holds every ticket its sprint has, so the in-memory
   * filter over it is already exact and a round trip on a keystroke would buy nothing.
   * On a board that is short it is the opposite: the filter is searching a fraction of
   * the sprint and saying nothing about it. `enabled` is that distinction, and it is why
   * the overwhelming majority of boards never make this call.
   */
  const sprintSearch = useSprintSearch({
    configKey: repo,
    query: filter.query,
    enabled: truncatedColumns.size > 0,
  })

  /**
   * Every row, with anything the search reached folded into the one it belongs to.
   *
   * Substituted for `allRows` from here down rather than merged later, so the search's
   * findings go through the very same narrowing, sorting and dealing as the rows that
   * arrived with the board. A ticket fetched by the search is then a ticket like any
   * other — it lands in a column by its status, it carries an agent marker if somebody
   * is on it, and it counts.
   */
  const searchedRows = useMemo(
    () => mergeSearchIssues(allRows, repo, sprintSearch.issues),
    [allRows, repo, sprintSearch.issues],
  )

  const { rows, total, totalOpen, truncatedSprint } = useMemo(() => {
    // Sorted AFTER filtering, which is both the cheaper order and the only correct
    // one for the counts below: they are taken off what is on screen, and a sort that
    // ran first would reorder rows the filter is about to drop.
    const shown = sortTaskRows(filterTaskRows(searchedRows, filterValue), filterValue.sort)
    const count = countOpenIssues(shown)
    return {
      rows: shown,
      total: count,
      // `countTotalOpen` reports what the REPOSITORY holds — the number behind "showing
      // 50 of 214" — and that sentence is false the moment a search is on: the 214 is
      // the whole backlog, not the part that matched. Passing the shown count instead is
      // what makes `openCountLabel` drop the second number rather than print a ratio
      // nobody asked about. The repository picker alone keeps it, since a repository's
      // own total is still its own total.
      totalOpen: filterValue.query.trim() ? count : countTotalOpen(shown),
      // Whether ANY column of a sprint was cut short by its budget. A different
      // admission from GitHub's: `/rest/api/3/search/jql` is paginated by cursor and
      // returns no total, so there is no second number to print — only "showing the
      // first N". Which columns is said on the columns themselves; this is the
      // page-level form, and it is what stops the header printing a total that is really
      // a cap.
      truncatedSprint: shown.some((row) => row.tracker === 'jira' && (row.truncatedColumns?.length ?? 0) > 0),
    }
  }, [searchedRows, filterValue])

  /** The rows on screen, dealt into the four columns. See `buildBoard`. */
  const board = useMemo(() => buildBoard(rows), [rows])

  /**
   * The configuration of every repository behind the rows, by key — what a card needs
   * to know whether an agent can be opened in it.
   *
   * Built once for the board rather than read per card: `useConfig` subscribes to the
   * whole config, and a subscription per card would re-render every card on the board
   * whenever any setting anywhere changed.
   */
  const repoConfigs = useMemo(() => {
    const configs: Record<string, RepositoryConfig | undefined> = {}
    for (const row of rows) {
      for (const entry of row.repos) configs[entry.configKey] = config?.repositories?.[entry.configKey]
    }
    return configs
  }, [rows, config?.repositories])

  /**
   * Pick a repository, and remember it.
   *
   * Written to the cloud and not awaited: the board switches on the local state the
   * moment this is called, and the write is what makes the choice survive the app being
   * killed. A failed write therefore costs the reader nothing today and the saved
   * repository tomorrow, which is why it is swallowed rather than surfaced — there is no
   * action to offer for it.
   */
  const pickRepo = useCallback((next: string) => {
    setRepoKey(next)
    void updateTasksRepo(next).catch(() => {})
  }, [updateTasksRepo])

  /** Everything the bar changes EXCEPT the repository, which has somewhere else to go. */
  const changeFilter = useCallback((next: TaskFilterValue) => {
    const { configKey, ...rest } = next
    setFilter((prev) => ({ ...prev, ...rest }))
    if (configKey && configKey !== repo) pickRepo(configKey)
  }, [repo, pickRepo])


  /**
   * The selected issue AND the repository row it belongs to, derived from the
   * rows and never stored: see `selected`. Null the moment either half stops
   * existing — a repository dropped from the config, or an issue closed since
   * the last read — which is what takes the detail page down instead of leaving
   * a stale copy of it open.
   */
  const selection = useMemo(() => {
    if (!selected) return null
    // The TRACKER is half the lookup, not just half the guard below. An undecided
    // repository has a GitHub card and a Jira card under one config key, and a find
    // on the key alone returns whichever the sort put first — so opening a Jira
    // ticket on such a repo would land on the GitHub row and bounce straight back to
    // the list.
    const row = rows.find(
      (candidate) => candidate.configKey === selected.configKey && candidate.tracker === selected.tracker,
    )
    if (!row) return null

    if (selected.tracker === 'jira') {
      // The tracker has to match as well as the key: a repository switched from Jira
      // to GitHub under a held selection is exactly the case that must send the page
      // back to the list rather than read a Jira key off a GitHub row.
      if (row.tracker !== 'jira') return null
      // WORTH KNOWING: this memo drops to null the moment the ticket leaves the rows —
      // a Reload after the ticket left the sprint takes an open panel back to the board.
      // Being finished no longer does it, since the Done column is read too.
      const issue = row.issues.find((candidate) => candidate.key === selected.key)
      // `id` in the form `buildAgentedIssues` keyed the index by, so the page can look
      // an agent up without knowing the folding rule: Jira is case-insensitive about
      // keys, and an agent whose ticket was typed `per-1234` is on `PER-1234`. It is
      // also what the sweep's page key is built from, which is opaque either way.
      return issue ? { tracker: 'jira' as const, row, issue, id: normalizeTicketId(issue.key) } : null
    }

    if (row.tracker !== 'github') return null
    const issue = row.issues.find((candidate) => candidate.number === selected.number)
    return issue ? { tracker: 'github' as const, row, issue, id: String(issue.number) } : null
  }, [selected, rows])

  /**
   * The query the page was SEEDED with has done its job once the ticket is actually
   * open, so it goes.
   *
   * Without this, `back()` would land on a backlog narrowed to the single ticket that
   * was just being read — a query the reader never typed and would have to find the
   * box to clear.
   *
   * The rule itself is `shouldClearSeededQuery`, pure and tested there: the box has to
   * still hold the seeded string character for character, so a reader who cleared it
   * and searched for something else of their own keeps their query — whether they did
   * that before opening a ticket or after this page's own query failed to resolve to a
   * row. The ref is emptied only when the query actually goes, which is what keeps the
   * unresolved case working: until a ticket resolves, the seeded query IS the fallback
   * and has to stay.
   *
   * Watching the query as well as the selection cannot loop. Clearing re-runs this
   * effect, but the ref is empty by then and the rule answers no on the second pass.
   */
  useEffect(() => {
    if (!shouldClearSeededQuery(seededQuery.current, filter.query, !!selection)) return
    seededQuery.current = ''
    setFilter((prev) => ({ ...prev, query: '' }))
  }, [selection, filter.query])

  /**
   * Which of the two views is on screen. A change is what plays the sweep.
   *
   * The TRACKER is part of it, structurally rather than incidentally. A GitHub key
   * (`github:api#234`) and a Jira one (`jira:api#PROJ-234`) cannot collide today,
   * because a Jira key always carries a letter prefix and a hyphen — but that is a
   * fact about Jira's key format, and the page would be relying on it to tell two
   * different tickets apart. Naming the tracker means it does not have to.
   */
  const pageKey = selection ? `${selection.tracker}:${selection.row.configKey}#${selection.id}` : 'list'

  useEffect(() => {
    paneRef.current?.scrollTo({ top: pageKey === 'list' ? listOffsetRef.current : 0 })
  }, [pageKey])

  /**
   * Whether any configured repository resolves to each tracker AT ALL.
   *
   * Read from the config rather than from the groups, because it is the one thing
   * the groups cannot say: the main process drops a GitHub-tracked repository whose
   * issues address does not parse into an owner and a repo, and a Jira-tracked one
   * with no project key, so "no groups" covers two different situations per source —
   * nothing is tracked there, or something is and none of it has usable coordinates.
   * Telling a person the first when the second is true sends them to change a setting
   * that is already right.
   *
   * Both flags, because they now decide different things: the GitHub one whether the
   * "not connected" panel is even relevant (a user with no GitHub repository must
   * never see it), and the pair of them which of the four empty states applies.
   */
  const { hasGitHubRepos, hasJiraRepos } = useMemo(() => {
    const configured = Object.values(config?.repositories ?? {})
    // `readsFrom`, the same predicate the main process filters on, so these flags
    // and the groups that arrive cannot disagree. An undecided repository counts on
    // BOTH sides — it really does have both — which is what puts a logged-out `gh`
    // behind the one-line notice rather than the full-page wall for someone whose
    // Jira sprint is on screen and perfectly readable.
    return {
      hasGitHubRepos: configured.some((entry) => readsFrom(entry, 'github')),
      hasJiraRepos: configured.some((entry) => readsFrom(entry, 'jira')),
    }
  }, [config?.repositories])

  // Stable because it is handed to every memoised card on the board.
  // ONE entry point for both trackers, which is what keeps the preserved scroll
  // free: the offset is saved here, so a Jira row gets it by going through the same
  // door a GitHub row does.
  const select = useCallback((next: TaskSelection) => {
    // PICKING MODE SHORT-CIRCUITS THE PAGE. The reader came here to answer one
    // question, and opening the ticket they just answered it with would put a page in
    // front of them to dismiss. The id is written in the form the board prints —
    // `PER-1234`, `#234` — which is also the form `/magic:start` writes and the one
    // `normalizeTicketId` folds for every lookup, so a ticket attached by hand and one
    // attached by the skill are the same ticket.
    if (pickAgentId) {
      pickTicketForAgent(pickAgentId, next.tracker === 'jira' ? next.key : `#${next.number}`)
      return
    }
    // Read here rather than in the effect above: by the time that runs, the pane
    // has already been scrolled to the top of the ticket.
    listOffsetRef.current = paneRef.current?.scrollTop ?? 0
    setSelected(next)
  }, [pickAgentId, pickTicketForAgent])

  const back = useCallback(() => setSelected(null), [])

  /**
   * The board's launcher, one hook over every card on it.
   *
   * Here rather than in `boardColumns.ts` because that file holds no components any more
   * and nothing to hang a hook on — and here rather than per card because a card is data
   * now. `useTaskAgents` keeps which launches failed as a set of card ids; the ticket page
   * next door uses the single-subject twin. See `useTaskAgent`.
   */
  const { startFailed, startAgent } = useTaskAgents()

  // The first read: the page's heading, its tabs and the table's header over lines that
  // pulse, in the place the loaded page will take. Nothing to filter yet, so no bar.
  if (loading && !snapshot) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-6 pb-6 pt-6">
          <TaskTable
            heading={{
              icon: ListTodo,
              title: t('tasks.section'),
              actions: [{ id: 'reload', label: t('tasks.reload'), icon: RefreshCw, busy: true, onClick: reload }],
            }}
            columns={[]}
            tabs={TASK_TABS(t)}
            tab={tab}
            onTab={setTab}
            tabsLabel={t('tasks.tab.label')}
            headers={taskHeaders(t)}
            emptyTab={t('tasks.board.empty')}
            loading
          />
        </div>
      </div>
    )
  }

  // `gh` missing or logged out: a state, not an empty backlog. Saying "no issues"
  // here would send someone hunting for issues that were never read.
  //
  // TWO conditions now guard it, and both are the fix for the same bug. The panel
  // takes the WHOLE page, so it may only render when there is nothing else to show:
  // a user with no GitHub repository at all is not missing anything (they were shown
  // this wall in place of their Jira sprint until this change), and one who has both
  // gets the compact notice above the list instead.
  //
  // Named once and tested twice, because the wall and the one-line notice below are
  // the same news: only "is there anything else on this page" separates them, so only
  // that is asked twice.
  const githubMissing = !!snapshot && !snapshot.connected.github && hasGitHubRepos

  if (githubMissing && !hasJiraRepos) {
    return (
      <div className="h-full flex flex-col">
        <GitHubNotConnected onRetry={reload} busy={loading} />
      </div>
    )
  }

  /**
   * Why the page is empty, and where the setting that fixes it lives.
   *
   * Four states rather than the two this had, because a tracker was added and every
   * combination of the two flags is a genuinely different sentence: nobody tracks
   * anything anywhere; GitHub repositories with no parseable issues address; Jira
   * repositories with no project key; or both at once, where naming only one of the
   * two fixes would send half the reader's repositories to the wrong settings field.
   */
  const emptyState: { title: MessageKey; hint: MessageKey } =
    hasGitHubRepos && hasJiraRepos ? { title: 'tasks.noCoordinates', hint: 'tasks.noCoordinatesHint' }
      : hasGitHubRepos ? { title: 'tasks.noAddress', hint: 'tasks.noAddressHint' }
        : hasJiraRepos ? { title: 'tasks.jira.noProject', hint: 'tasks.jira.noProjectHint' }
          : { title: 'tasks.noRepos', hint: 'tasks.noReposHint' }

  /**
   * Is the emptiness below a NARROWING of something, rather than a board that was never
   * read at all? It gates both the control bar and the search's own empty state, and it
   * is what keeps the latter apart from the four configuration hints.
   *
   * The query half is not redundant with the rows half. This page can be opened on a
   * ticket that has no card here — a closed one, or one in a repository nobody tracks —
   * and then there is a query over an EMPTY board: on the rows alone the page would hide
   * the bar holding an invisible query, and blame the configuration for a ticket the
   * reader had just clicked.
   */
  const narrowable = filterRepos.length > 0 || !!filter.query.trim()

  /**
   * Whether the SEARCH is what emptied the board, as opposed to the repository simply
   * having nothing in it.
   *
   * `countBoard` and not `rows.length`: a repository whose read failed contributes a row
   * with no tickets in it, and on the row count alone a failed read would be reported as
   * "nothing matched your search" — with the failure's own explanation rendered directly
   * underneath it.
   */
  const noMatch = !switching && narrowable && countBoard(board) === 0 && rows.every((row) => !row.error)

  /**
   * THE BANDS BETWEEN THE CONTROLS AND THE COLUMNS, in the order they are read: what is
   * missing from the page as a whole, then what each unreadable repository has to say.
   *
   * The GitHub one used to sit ABOVE the filter bar and now sits under it with the rest,
   * which is where a fact about the CONTENTS belongs: the heading names the section and
   * the bar narrows it, and both are true whatever the read did. Past the early return
   * above, `githubMissing` implies `hasJiraRepos` — the GitHub half is unreadable and the
   * Jira half is not, so the page keeps rendering and says what is missing in one line
   * rather than covering the sprint with the full panel. `info` rather than `warning`: the
   * sprint below is perfectly readable, and nothing here is broken.
   */
  const notices: TaskBoardNotice[] = [
    ...(githubMissing
      ? [{
        id: 'github',
        variant: 'info' as const,
        icon: Github,
        children: t('tasks.github.title'),
        hint: t('tasks.github.partialFix'),
      }]
      : []),
    ...taskFailureNotices(rows, t),
  ]

  /**
   * The sentence that stands in for the columns, when there are none to draw.
   *
   * TWO STATES AND NOT ONE, in the order of how much they blame. The search matching
   * nothing is a DIFFERENT state from the four configuration hints, and the distinction
   * matters: those send the reader to a settings field, and doing that because they
   * mistyped a ticket id would be the page blaming its configuration for their search. The
   * MARK is what keeps them apart — they read almost identically in words, and only one of
   * them is the reader's own doing.
   *
   * A board with rows and nothing in them is NEITHER: four empty columns rather than a
   * message, because that IS the state of its board.
   */
  const emptyBoard = switching
    // The picked repository's read is still out. Said in the columns' place, under a
    // picker that already names it, rather than by taking the whole page down to the
    // opening loader and the picker with it.
    ? { busy: true, children: t('tasks.loading') }
    : noMatch
      ? {
        icon: SearchX,
        children: t('tasks.filter.noMatch'),
        actions: [{
          id: 'clear',
          // The repository is NOT cleared — it has no cleared state, and this button is
          // about undoing a search rather than leaving the board.
          label: t('tasks.filter.clearAll'),
          onClick: () => setFilter(NO_FILTER),
        }],
      }
      : rows.length === 0
        // Not "no tickets": nobody asked the question, or the ones who did have no readable
        // coordinates. Every fix is a per-repository setting on another page, which is
        // exactly the case `EmptyState.hint` exists for: there is no button to press, so the
        // instruction has nowhere else to go.
        ? { icon: ListTodo, children: t(emptyState.title), hint: t(emptyState.hint) }
        : undefined

  const columns = buildTaskColumns({
    board,
    repoConfigs,
    truncatedColumns,
    picking: pickAgentId !== null,
    startFailed,
    onStart: startAgent,
    onSelect: select,
    t,
  })

  return (
    // One scrolling pane holding two pages: the backlog, and the issue that
    // replaces it. The detail was a 500px column beside this list until the
    // width itself became the problem — an issue body is prose with headings,
    // code and tables in it, and none of those survive being folded into a
    // column two words wide.
    //
    // A SIZE CONTAINER while a ticket is open: `RailPage` reads this pane's height.
    <div ref={paneRef} className={`h-full overflow-y-auto ${selection ? '[container-type:size]' : ''}`}>
      {/* ABOVE the sweep layers and outside their padding, because it is not part of
          either page: it describes what the whole modal is currently for. It is still
          inside the scrolling pane — the pane IS the page here, there is no fixed shell
          to hang it from — so it is sticky rather than static. */}
      {pickAgentId && (
        <PickTicketBanner
          // The agent may be gone by now — closed from the rail while this was open.
          // The mode is still valid (the attachment simply lands on nothing), so the
          // banner degrades to the generic name rather than taking itself down.
          agentName={pickAgentName || t('tasks.pick.fallbackAgent')}
          onCancel={closeModal}
        />
      )}
      {/* The title and its chrome are rendered by the hosting modal.

          The page's padding is on the SWEEP LAYERS, not on the pane: a `sticky`
          child measures its offset from the scrolling element's padding box, so
          padding here would make the issue page's sticky column pin a full 24px
          higher than it looks like it should. Both layers carry it, so the page
          on its way out keeps the same inset as the one arriving.

          The TOP inset is left to each page instead. The issue page's pinned bar
          has to cover it — an opaque band stopping 24px short of the pane's edge
          would leave a strip of issue body sliding past above it — and it can only
          own that space by being the thing that provides it. */}
      <SweepPane
        pageKey={pageKey}
        order={pagePosition}
        horizontal={alwaysSideways}
        scrollRef={paneRef}
        className="px-6 pb-6"
      >
        {selection ? (
          <TaskDetailPage
            // Spread so the (tracker, issue) pair stays correlated: the page's props
            // are a discriminated union, and passing the two separately would let a
            // Jira ticket be handed to the GitHub branch.
            {...(selection.tracker === 'jira'
              ? { tracker: 'jira' as const, issue: selection.issue }
              : { tracker: 'github' as const, issue: selection.issue })}
            // EVERY repository the card stands for, paired with its configuration —
            // usually one, and two when a tracker target is shared (see `TaskRow.repos`).
            // The page needs the whole list rather than the first: it is what the trail
            // names, and what decides whether a repository can be picked for the agent
            // at all or the choice has to be left to `/magic:start`.
            repos={selection.row.repos.map((entry) => ({
              ...entry,
              config: config?.repositories?.[entry.configKey],
            }))}
            // Read out of the same set the list's dot reads, so the page and the
            // row it was opened from can never disagree about this ticket. `id` is
            // already in the index's own form (see the memo), so there is no second
            // place here that has to know the folding rule.
            hasAgent={selection.row.agentedIssues.has(selection.id)}
            paneRef={paneRef}
            onBack={back}
          />
        ) : (
          // THE WHOLE PAGE IS ONE COMPONENT: `TaskBoard` in `@ds/desktop` draws the
          // heading, the pinned bar, the bands and the columns, and the public site draws
          // the very same file. What is left here is data — see `boardColumns.ts` for the
          // vocabulary and `TaskFilters.ts` for which controls the bar carries.
          //
          // The TOP inset is the page's own: `SweepPane` carries the sides, and the layer
          // on its way out keeps the same one as the layer arriving.
          <div className="pt-6">
            <TaskTable
              heading={{
                icon: ListTodo,
                title: t('tasks.section'),
                // A STRING rather than a number because only this page knows whether its
                // own figure is a total or a cap — see `SectionHeader.count`. "showing 50
                // of 214" wins when there IS a second number: it is strictly more than
                // "showing the first 50", and only the GitHub half can ever supply it. The
                // sprint form is the fallback for a board whose Jira half was cut short.
                ...(rows.length > 0
                  ? {
                    count: totalOpen > total
                      ? openCountLabel(total, t, totalOpen)
                      : sprintCountLabel(total, t, truncatedSprint),
                  }
                  : {}),
                // `busy` rather than `disabled` plus a hand-spun glyph: it spins the mark,
                // blocks the second press and keeps the button at full strength — a dimmed
                // spinner says "unavailable" about a control that is in fact working.
                actions: [{
                  id: 'reload',
                  label: t('tasks.reload'),
                  icon: RefreshCw,
                  busy: loading,
                  onClick: reload,
                }],
              }}
              // Only once there is something to work with. Four controls over a page that
              // read nothing are four things to read before finding out there is nothing
              // there — and the repository picker would have nothing to offer. See
              // `narrowable` for why an empty board can still qualify.
              {...(narrowable
                ? {
                  filters: buildTaskFilters({
                    value: filterValue,
                    repos: filterRepos,
                    epics: filterEpics,
                    hasAgents,
                    ...(sprintName ? { sprintName } : {}),
                    // What the box is doing beyond narrowing what is on screen. Only ever
                    // true on a board that reported itself short — see `useSprintSearch` —
                    // so an ordinary board's box looks exactly as it always has.
                    searching: sprintSearch.loading,
                    searchFailed: sprintSearch.failed,
                    searchesSprint: truncatedColumns.size > 0,
                    // The page's own 24px inset, spelled as a full bleed: an opaque band
                    // inset by it would let the cards slide past either side of it.
                    bleed: '-mx-6 px-6',
                    t,
                    onChange: changeFilter,
                  }),
                }
                : {})}
              notices={notices}
              {...(emptyBoard ? { empty: emptyBoard } : {})}
              columns={columns}
              tabs={TASK_TABS(t)}
              tab={tab}
              onTab={setTab}
              tabsLabel={t('tasks.tab.label')}
              headers={taskHeaders(t)}
              emptyTab={t('tasks.board.empty')}
              // Another repository picked and its read still out: placeholder lines under the
              // picker that already names it.
              loading={switching}
              // What is pinned above the whole pane. The board works the rest out: the bar
              // pins here, the column headings at this plus the bar's own height.
              top={pickAgentId ? PICK_BAR_H : 0}
              paneRef={paneRef}
            />
          </div>
        )}
      </SweepPane>
    </div>
  )
}
