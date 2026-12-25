import { Fragment, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, DragEvent, MouseEvent, ReactNode, Ref } from 'react'
import { Agent, type AgentProps } from './Agent'
import { TITLE_BAR_HEIGHT } from './AppTitleBar'
import { Avatar } from './Avatar'
import { ButtonIcon } from './ButtonIcon'
import { Icon } from './Icon'
import { AlertTriangle, Check, CircleUserRound, Cog, FolderGit2, Plus, RefreshCw } from './icons'
import { Label } from './Label'
import { MenuSidebar, type MenuSidebarEntry } from './MenuSidebar'
import { UsageClaudeCodeCard, type UsageClaudeCodeCardProps } from './UsageClaudeCodeCard'
import { SelectIcon, type SelectIconProps } from './SelectIcon'
import type { IconComponent } from './types'

/**
 * THE LEFT COLUMN, WHOLE — and it knows nothing.
 *
 * Every other component in this folder is a piece of the sidebar; this is the sidebar.
 * It draws the menu, the agent list with its header and its groups, the usage card and
 * the build number, in that order, on the app's own ground at the app's own width. What
 * it does NOT have is a single fact of its own: no store, no
 * translator, no clock, no idea what an agent IS beyond a name and a state. Hand it
 * arrays and it draws them; hand it nothing and it draws an empty column.
 *
 * THAT IS THE WHOLE POINT, and the showcase site is why. `AgentsSidebarMockup` on the
 * public site was a 394-line REDRAWING of this column — band for band, every padding
 * copied out of `Sidebar.tsx` with a comment saying so — and it had already fallen
 * behind: it still shows a `Team` row with ⌘T, a page the app replaced with `Plans`.
 * A drawing that IS the component cannot fall behind it. `AppGround` on the site
 * paints the desktop theme's variables under it, so `bg-surface-sunken` here resolves
 * to the same colour it does in Electron.
 *
 * SO EVERY STRING ARRIVES TRANSLATED and every number arrives computed. "AGENTS", the
 * attention count, the pane chip, the empty line: all of them are the
 * caller's. The one rule this component keeps for itself is the one that is about
 * DRAWING rather than about meaning — the attention banner hides itself at zero, so a
 * calm list stays calm.
 *
 * LISTS, PLURAL, and that is the split. One list normally; two when the window is
 * split, each with its own header, its own drop target and its own agents, a divider
 * between them. The component does not know which pane is focused or what a drop
 * means — it takes a list per pane and calls back.
 *
 * THE USAGE CARD IS DRAWN HERE. `UsageClaudeCodeCard` is imported and rendered by this
 * column; what arrives is its data. It used to come through the foot slot with everything
 * else, and that was the mistake this folder keeps making: which component hangs under the
 * list is a style decision, and a slot posts it out to the call site where no drawing of
 * this column can reach it.
 *
 * AND THERE IS NO SLOT LEFT. The foot used to be a `ReactNode` for the update flow, on the
 * grounds that a folder which cannot import the app cannot own something that talks to
 * Electron. Half of that was true and the half that mattered was not: the DRAWING was
 * never the IPC's. The update is a splash now — `UpdateSplash`, in this folder, over the
 * whole window rather than under this column — and nothing hangs beneath the usage card,
 * so every prop this component takes is data.
 */

/** The app's own width, and deliberately not resizable: see the note in the desktop's
 *  `Sidebar.tsx`. A number and not a class, because the collapse is the negative of it. */
export const SIDEBAR_WIDTH = 260

/** The compact column: 40px squares, centred, in the width the macOS window buttons take
 *  with their margins (16px, 54px of buttons, and about as much after them). */
export const SIDEBAR_COMPACT_WIDTH = 80

/** One mark in a list's header that ACTS when pressed — the control that adds to the
 *  list. The shape `ButtonIcon` needs, and nothing more; a control that opens a menu
 *  instead is a `SidebarSelectAction`. */
export interface SidebarAction {
  id: string
  icon: IconComponent
  /** The tooltip and the accessible name. Translated. An icon-only control with no
   *  name is a control only its author can use, and `ButtonIcon` will not let you
   *  skip it. */
  title: string
  /**
   * REQUIRED, the way `MenuSidebarItem`'s is, and for the same reason: a control that
   * can be drawn with nothing behind it is a control that will one day ship with
   * nothing behind it. An illustration passes a handler that does nothing — one token,
   * and it says on the page that the button is a drawing.
   */
  onClick: () => void
  /** Tinted, and `aria-pressed`: the list is not in the order it was learned in. */
  active?: boolean
}

/**
 * A header control that opens a MENU rather than doing something — the sort order.
 *
 * `SelectIcon`'s own props, passed straight through, the way the menu entries are
 * `MenuSidebar`'s: the chevron, the panel, the portal and the flip are already a
 * component, and a column that respelled any of them would be a second menu language
 * living in a header.
 *
 * IT REPLACED A BUTTON AND A REF. The sort control used to be a plain `SidebarAction`
 * whose panel the app drew itself, anchored to a `ref` this interface handed back —
 * the one ref that ever travelled in a data object here. A chevron says the control
 * opens a list before it is pressed, which is what the bare mark never did, and the
 * panel comes with it.
 */
export interface SidebarSelectAction extends Omit<SelectIconProps, 'size' | 'className'> {
  id: string
}

/** One row of a list: an agent, plus the repository heading it may open. */
export interface SidebarAgentRow
  extends Pick<AgentProps, 'name' | 'state' | 'step' | 'ticketId' | 'active' | 'title' | 'asleep' | 'kind' | 'color'> {
  /** Stable across renders — the agent's id, not an index. */
  id: string
  /**
   * A repository heading drawn ABOVE this row.
   *
   * ON THE ROW THAT OPENS THE GROUP rather than as a list of groups holding rows, and
   * the flat array is the reason: the app walks this same order with ⌘↑/⌘↓, and a
   * nested shape would have to be flattened back out to do it. Where a group starts is
   * the caller's question anyway — in a split each pane is filtered separately, so one
   * global pass would leave the second pane opening mid-group with no heading at all.
   */
  heading?: { label: string; color?: string }
}

export interface SidebarList {
  /** Stable across renders — 'agents', 'left', 'right'. */
  id: string
  /** The word over the list. "AGENTS". Translated; drawn upper-case. */
  label: string
  /**
   * The pane this list fills, as a chip: "Left", "Right".
   *
   * `visible` rather than simply omitting it, because the chip RESERVES ITS WIDTH when
   * it has nothing to say. The controls after it sit flush against the right edge, and
   * a chip that appeared and disappeared would shunt them sideways every time the
   * window was split.
   */
  pane?: { label: string; visible?: boolean }
  /** The controls on this list's header, in reading order. The one that CHANGES the
   *  list belongs before the one that ADDS to it. Either kind: a mark that acts, or a
   *  mark with a chevron that opens a menu. */
  actions?: (SidebarAction | SidebarSelectAction)[]
  /**
   * How many agents on this list are stuck on the person — waiting on an answer, or
   * dead on an error.
   *
   * A COUNT AND NOT A GROUP: the agents it counts stay exactly where they are in the
   * list below. At zero it draws nothing, which is the one judgement this component
   * makes on its own — a banner reading 0 is a calm list being shouted at.
   */
  attention?: { label: string; count: number }
  agents: SidebarAgentRow[]
  /** This list is empty while another is not — "drop agents here". The quiet hint
   *  inside a drop target, not the whole column's empty state. */
  emptyHint?: string
  onSelectAgent?: (id: string, event: MouseEvent<HTMLButtonElement>) => void
  draggable?: boolean
  onAgentDragStart?: (id: string, event: DragEvent<HTMLButtonElement>) => void
  /** Makes the list a drop target. `over` is the caller's — it knows which zone the
   *  pointer is in; this only paints it. */
  drop?: {
    over?: boolean
    onDragOver?: (event: DragEvent<HTMLDivElement>) => void
    onDragLeave?: (event: DragEvent<HTMLDivElement>) => void
    onDrop?: (event: DragEvent<HTMLDivElement>) => void
  }
}

/** Who is signed in: a round button at the foot of the column, its right side, their face and no name. */
export interface SidebarAccountButton {
  /** The tooltip and the accessible name: the face says nothing to a screen reader. */
  title: string
  onClick: () => void
  /** `{ src: null }` is a person with no photo. ABSENT: nobody is signed in, a glyph. */
  avatar?: { src: string | null }
  /** Its menu is down. */
  open?: boolean
  /** Filled with the button, for a `Menu` to hang from. */
  anchorRef?: Ref<HTMLButtonElement>
}

/** The build this is, and the check for a newer one: a card the height of the foot's round buttons. */
export interface SidebarVersion {
  /** What the card says: the version, or for a moment that it is up to date. */
  label: string
  /** The tooltip: the app's name with its version. */
  title: string
  check: {
    /** The button's tooltip and accessible name. */
    title: string
    /** `checking` spins and cannot be pressed, `done` is a tick in green. */
    state: 'idle' | 'checking' | 'done'
    onClick: () => void
  }
}

export interface SidebarProps {
  /** The account, at the right of the column's foot. */
  account?: SidebarAccountButton
  /** The settings, at the left of the column's foot: a round button with a cog. `open` while their window is up. */
  settings?: { title: string; onClick: () => void; open?: boolean }
  /** The version, right before the account. Compact, only its check is left. */
  version?: SidebarVersion
  /** The rows that take you somewhere, the account among them. `MenuSidebar`'s own
   *  shape, passed straight through: the menu is already a component. */
  menu: MenuSidebarEntry[]
  /** What that menu IS, translated — "Pages", "Main". */
  menuAriaLabel?: string
  /**
   * What this column's second landmark IS, translated — "Agents".
   *
   * The app had two `<nav>`s here and named neither, which is worse for a reader
   * moving by landmark than having one: two places both called "navigation".
   */
  listsAriaLabel?: string
  /** One list, or one per pane when the window is split. */
  lists: SidebarList[]
  /** There is no agent at all, anywhere — centred in the space the lists would fill.
   *  Distinct from a list's `emptyHint`, which is one empty zone beside a full one. */
  emptyLabel?: string
  /**
   * The account's rate limits, under the scroll. The app shows them in the account's `Menu`
   * and passes nothing here; the site's and the film's mock-ups still do.
   */
  usage?: UsageClaudeCodeCardProps
  /** Folded away: it slides out by its own width rather than unmounting, so the
   *  agents are where they were when it comes back. */
  collapsed?: boolean
  /**
   * ICONS ONLY: the menu as its marks, each agent as its own,
   * a rule in place of the list header and its controls, and no usage card or build number, which have no mark to
   * shrink to. Every name moves to a tooltip. The reader's choice, on the Application page.
   */
  compact?: boolean
  /**
   * Keeps the column's first 40px free for the macOS window buttons, and makes them the place
   * the window is dragged by. Off in a drawing with no window, and in native fullscreen.
   */
  trafficLights?: boolean
  /** Margins. Not the width, the ground, or the order of the regions. */
  className?: string
}

/** A round control of the column's foot, 32px. */
const FOOT_BUTTON = 'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full transition-colors hover:bg-surface-strong'

export function Sidebar({
  account,
  settings,
  version,
  menu,
  menuAriaLabel,
  listsAriaLabel,
  lists,
  emptyLabel,
  usage,
  collapsed = false,
  compact = false,
  trafficLights = false,
  className = '',
}: SidebarProps) {
  const empty = lists.every((list) => list.agents.length === 0)
  const width = compact ? SIDEBAR_COMPACT_WIDTH : SIDEBAR_WIDTH

  return (
    /* THE THEME'S OWN FLOOR, `bg`: one step up from the chat (`surface-sunken`) and one
       below the info column (`COLUMN_GROUND`), so the window reads chat, this, then the
       column, the conversation staying the darkest and quietest thing on screen. */
    <div
      className={`bg-bg flex flex-col h-full relative z-10
        transition-all duration-300 ease-in-out ${className}`}
      style={{ width, marginLeft: collapsed ? -width : 0 }}
    >
      {/* THE INNER EDGE, as a 1px line laid OVER the column rather than a border on it: a
          border would take its pixel out of the width. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 w-px bg-line-subtle" />
      {trafficLights && (
        <div aria-hidden="true" className="flex-shrink-0" style={{ height: TITLE_BAR_HEIGHT, WebkitAppRegion: 'drag' } as CSSProperties} />
      )}
      {/* THE MENU IS FIRST and the order inside it is the caller's: in the app it is
          the order the work happens in — you plan something, then you pick it up, and
          the reference material is for doing so. This column would have no way to know
          that, so it does not try. */}
      <div className={`flex-shrink-0 border-b border-line-subtle px-2 pb-3 ${trafficLights ? '' : 'pt-3'}`}>
        <MenuSidebar ariaLabel={menuAriaLabel} items={menu} compact={compact} size="lg" />
      </div>

      <nav
        aria-label={listsAriaLabel}
        className="flex-1 overflow-y-auto px-2 pb-4 flex flex-col"
      >
        {lists.map((list, index) => (
          <div key={list.id} className="flex flex-col">
            {/* The divider between panes, drawn by the second list rather than
                between the two: a separator is a fact about what follows it, and a
                sibling in the loop would need a key of its own to say nothing. */}
            {/* Not in compact: there every list header is already a rule, and a second
                one here would draw the split as two lines. */}
            {index > 0 && !compact && <div className="border-t border-line-subtle -mx-2 mt-4" />}
            <ListHeader list={list} compact={compact} />
            <DropZone drop={list.drop}>
              <Attention attention={list.attention} compact={compact} />
              <AgentRows list={list} compact={compact} />
              {list.agents.length === 0 && list.emptyHint && (compact ? (
                // Compact: the hint as a dashed square, the size of an agent it is waiting
                // for. NOT nothing: an empty list has no rows, so without it the drop zone
                // is zero pixels tall and an agent dragged onto the right pane has nowhere
                // to land. The sentence moves to the tooltip.
                <div
                  title={list.emptyHint}
                  className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-line text-text-secondary/40"
                >
                  <Plus className="h-4 w-4" />
                </div>
              ) : (
                <div className="text-text-secondary/30 text-xs text-center py-3">
                  {list.emptyHint}
                </div>
              ))}
            </DropZone>
          </div>
        ))}

        {empty && emptyLabel && !compact && (
          <div className="flex-1 flex items-center justify-center text-text-secondary text-xs p-4 text-center">
            {emptyLabel}
          </div>
        )}
      </nav>

      {usage && !compact && <UsageClaudeCodeCard {...usage} />}

      {(settings || version || account) && (
        // Last in the column: the settings at its left, the version and the person at its right.
        // Compact, they stack. The first of the two at the right is pushed there by `ml-auto`.
        <div className={`flex flex-shrink-0 items-center gap-2 border-t border-line-subtle px-2 ${compact ? 'flex-col py-3' : 'h-[53px]'}`}>
          {settings && (
            <button
              type="button"
              title={settings.title}
              aria-label={settings.title}
              onClick={settings.onClick}
              className={`${FOOT_BUTTON} text-icon hover:text-ink ${settings.open ? 'bg-surface-strong' : 'bg-surface'}`}
            >
              <Icon glyph={Cog} size="lg" tone="inherit" />
            </button>
          )}
          {version && (
            <div
              title={version.title}
              className={compact ? '' : 'ml-auto flex h-8 min-w-0 items-center gap-1 rounded-full bg-surface pl-3 pr-1'}
            >
              {!compact && <span aria-live="polite" className="truncate text-xs tabular-nums text-text-secondary">{version.label}</span>}
              <button
                type="button"
                title={compact ? `${version.title}, ${version.check.title}` : version.check.title}
                aria-label={version.check.title}
                disabled={version.check.state === 'checking'}
                onClick={version.check.onClick}
                className={compact
                  ? `${FOOT_BUTTON} bg-surface text-icon hover:text-ink`
                  : 'flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-icon transition-colors hover:bg-surface-strong hover:text-ink'}
              >
                <Icon
                  glyph={version.check.state === 'done' ? Check : RefreshCw}
                  size={compact ? 'md' : 'sm'}
                  tone="inherit"
                  className={version.check.state === 'checking' ? 'animate-spin' : version.check.state === 'done' ? 'text-green' : ''}
                />
              </button>
            </div>
          )}
          {account && (
            <button
              ref={account.anchorRef}
              type="button"
              title={account.title}
              aria-label={account.title}
              aria-haspopup={account.avatar ? 'menu' : undefined}
              aria-expanded={account.avatar ? account.open ?? false : undefined}
              onClick={account.onClick}
              className={`${FOOT_BUTTON} ${compact || version ? '' : 'ml-auto'} ${account.open ? 'bg-surface-strong' : 'bg-surface'}`}
            >
              {account.avatar
                ? <Avatar src={account.avatar.src} alt="" size="md" fallback="portrait" />
                : <Icon glyph={CircleUserRound} size="md" tone="muted" />}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The word over a list, and the controls that act on it.
 *
 * PLATE ON PLATE, TEXT ON TEXT: the label starts where the agents' names do (`pl-2` inside the
 * column's `px-2`), and with no `pr` the last control ends where their plates do. The chip comes BEFORE the controls for the same reason — it holds its width
 * even when empty, so a control ordered before it would leave a permanent invisible
 * gutter to its right.
 *
 * ONE GEOMETRY FOR EVERY LIST. The app spelled this row twice — once for the column
 * and once for the second pane, at `px-2 pt-2 pb-1 justify-between` instead of `pl-2
 * pt-3 pb-2` with an `mr-auto` — so the two headers of one sidebar sat on different
 * lines. They are the same row now.
 */
function ListHeader({ list, compact }: { list: SidebarList; compact: boolean }) {
  // Compact: no word, no chip and no controls, only the space under the menu's rule. Sorting
  // stays one wide column away; a stack of controls here read as more agents. The label is the group's accessible name.
  if (compact) {
    return (
      <div role="group" aria-label={list.label} className="h-3 flex-shrink-0" />
    )
  }

  return (
    <div className="flex items-center gap-2 pb-2 pl-2 pt-4">
      <div className="mr-auto min-w-0 truncate text-base font-bold text-ink">
        {list.label}
      </div>

      {/* THE PANE CHIP IS A `Label` — the folder's one badge, at its smallest rung,
          because "Left" and "Right" NAME the pane the list fills and that is what a
          label is for. It was a hand-drawn `text-[10px] bg-surface px-1.5 py-0.5`
          span, which is the ninth respelling of the chip this component exists to
          stop — and `2xs` is the same 10px word on the shared plate.

          `aria-hidden` on a wrapper and not on the label: the chip holds its width
          while the window is whole (see `SidebarList.pane`), and a pane name read
          aloud that the eye never sees is noise. The opacity lives out here too —
          the label owns its ground, the header owns whether it is there. */}
      {list.pane && (
        <span
          className={`inline-flex transition-opacity duration-150 ${
            list.pane.visible === false ? 'opacity-0' : 'opacity-100'
          }`}
          aria-hidden={list.pane.visible === false}
        >
          <Label size="2xs">{list.pane.label}</Label>
        </span>
      )}

      {/* WHICH KIND IS READ OFF `groups`, not off a `kind` field: a control that opens
          a menu is exactly a control that was given one, and a discriminant beside it
          would be a second place to say the same thing — and one day the wrong one. */}
      {list.actions?.map((action) =>
        'groups' in action ? (
          <SelectIcon key={action.id} {...action} size="lg" panelSize="sm" />
        ) : (
          <ButtonIcon
            key={action.id}
            size="lg"
            icon={action.icon}
            title={action.title}
            onClick={action.onClick}
            active={action.active}
          />
        ),
      )}
    </div>
  )
}

/** The count of agents stuck on the person. Nothing at zero — see `SidebarList`. */
function Attention({ attention, compact }: { attention?: SidebarList['attention']; compact: boolean }) {
  if (!attention || attention.count === 0) return null

  if (compact) {
    return (
      <div
        title={`${attention.label}: ${attention.count}`}
        className="flex items-center justify-center gap-1 py-1 text-xs font-medium text-orange"
      >
        <AlertTriangle className="w-3 h-3 flex-shrink-0" />
        <span>{attention.count}</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2 px-2 pb-1 text-xs font-medium text-orange">
      <AlertTriangle className="w-3 h-3 flex-shrink-0" />
      <span className="truncate">{attention.label}</span>
      <span className="ml-auto">{attention.count}</span>
    </div>
  )
}

/**
 * A list's rows, and the headings some of them open.
 *
 * `<Fragment>` and not a wrapper per row: a heading and the row under it are two
 * siblings in one column, and a box around the pair would give the group a ground the
 * design never asked for.
 */
function AgentRows({ list, compact }: { list: SidebarList; compact: boolean }) {
  const activeId = list.agents.find((agent) => agent.active)?.id
  const { rowsRef, plateRef } = useSlidingPlate(activeId)
  if (list.agents.length === 0) return null

  return (
    <div ref={rowsRef} className="relative isolate flex flex-col gap-1">
      <div
        ref={plateRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 -z-10 rounded-xl bg-ink/10 opacity-0 motion-reduce:!transition-none"
      />
      {list.agents.map((agent) => (
        <Fragment key={agent.id}>
          {agent.heading && <GroupHeading heading={agent.heading} compact={compact} />}
          <Agent
            compact={compact}
            name={agent.name}
            state={agent.state}
            step={agent.step}
            ticketId={agent.ticketId}
            active={agent.active}
            sharedPlate
            agentId={agent.id}
            title={agent.title}
            asleep={agent.asleep}
            kind={agent.kind}
            color={agent.color}
            draggable={list.draggable}
            onClick={(event) => list.onSelectAgent?.(agent.id, event)}
            onDragStart={(event) => list.onAgentDragStart?.(agent.id, event)}
          />
        </Fragment>
      ))}
    </div>
  )
}

/**
 * ONE PLATE FOR THE LIST, sliding to the row that becomes active, so the eye follows the
 * selection from one session to the next instead of seeing one plate vanish and another
 * appear.
 *
 * ONLY A CHANGE OF SELECTION SLIDES. A list that reorders, grows a row or is resized moves
 * the plate under the same row without a glide, and a plate that appears (the first
 * selection, or one coming from the other pane's list) appears in place: a glide from
 * nowhere would draw a path the selection never took.
 *
 * `transform` only, which the compositor animates on its own: no React render during the
 * glide, and the window is at rest once it lands. Under reduced motion it jumps.
 */
const PLATE_GLIDE = 'transform 220ms cubic-bezier(0.2, 0.7, 0.2, 1)'

function useSlidingPlate(activeId: string | undefined) {
  const rowsRef = useRef<HTMLDivElement>(null)
  const plateRef = useRef<HTMLDivElement>(null)
  const shownId = useRef<string | undefined>(undefined)
  const activeRef = useRef(activeId)
  activeRef.current = activeId

  /** Puts the plate under the active row, or hides it; `glide` animates the move. */
  const place = (glide: boolean) => {
    const rows = rowsRef.current
    const plate = plateRef.current
    if (!rows || !plate) return
    const id = activeRef.current
    const row = id ? rows.querySelector<HTMLElement>(`[data-agent-id="${CSS.escape(id)}"]`) : null
    if (!row) {
      plate.style.transition = 'none'
      plate.style.opacity = '0'
      shownId.current = undefined
      return
    }
    const transform = `translate(${row.offsetLeft}px, ${row.offsetTop}px)`
    // Nothing moved: leave a glide in flight alone rather than cut it short.
    if (!glide && shownId.current === id && plate.style.transform === transform
      && plate.style.width === `${row.offsetWidth}px`) return
    plate.style.transition = glide ? PLATE_GLIDE : 'none'
    plate.style.width = `${row.offsetWidth}px`
    plate.style.height = `${row.offsetHeight}px`
    plate.style.transform = transform
    plate.style.opacity = '1'
    shownId.current = id
  }

  // Every render: the selection may have changed, or the rows moved under it. A glide
  // needs a plate already showing, under another row.
  useLayoutEffect(() => {
    place(shownId.current !== undefined && shownId.current !== activeId)
  })

  // A resize (the column dragged wider, compact mode) re-places it without a glide.
  useLayoutEffect(() => {
    const rows = rowsRef.current
    if (!rows) return
    const observer = new ResizeObserver(() => place(false))
    observer.observe(rows)
    return () => observer.disconnect()
  }, [])

  return { rowsRef, plateRef }
}

/**
 * The repository a run of rows belongs to.
 *
 * THE ICON IS BARE AND TINTED rather than sitting in its own plate: a filled tile
 * would outweigh both the rows under it and the header above. The colour still comes across — it is the same hue the
 * repository wears everywhere else in the app.
 *
 * A `<div>`, NEVER A BUTTON, and with no `tabIndex`: these are decoration. They stay
 * out of the keyboard order, so ⌘↑/⌘↓ visit exactly the agents they visited before.
 *
 * NO COLOUR IS A COLOUR. The group holding the agents attached to no repository has
 * none to be tinted with, so the glyph inherits the heading's muted ink. That is the
 * intent rather than an oversight.
 */
function GroupHeading({ heading, compact }: { heading: NonNullable<SidebarAgentRow['heading']>; compact: boolean }) {
  // Compact: the tinted glyph alone, the repository's name on hover.
  if (compact) {
    return (
      <div title={heading.label} className="flex items-center justify-center pt-1 text-text-secondary">
        <FolderGit2 className="w-4 h-4 flex-shrink-0" style={{ color: heading.color }} />
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 px-2 pb-1 pt-3 text-xs text-text-secondary first:pt-1">
      <FolderGit2 className="w-4 h-4 flex-shrink-0" style={{ color: heading.color }} />
      <span className="truncate">{heading.label}</span>
    </div>
  )
}

/**
 * A list as somewhere to drop an agent.
 *
 * TRANSPARENT UNTIL SOMETHING IS OVER IT, and it is always the same box — a zone that
 * only existed while dragging would be a target that appears under the pointer after
 * the pointer has already chosen where to go.
 *
 * Without `drop` it renders the plain column and no handlers: one list has nowhere to
 * move an agent TO, so it is not a target.
 */
function DropZone({ drop, children }: { drop?: SidebarList['drop']; children: ReactNode }) {
  if (!drop) return <div className="flex flex-col gap-1">{children}</div>

  return (
    <div
      className={`flex flex-col gap-1 rounded-xl transition-colors ${
        drop.over ? 'bg-accent/10' : ''
      }`}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
    >
      {children}
    </div>
  )
}
