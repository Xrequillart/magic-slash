import { Button } from './Button'
import { ControlCenter, ControlCenterGroup } from './ControlCenter'
import { HealthCard, type HealthState } from './HealthCard'
import { RefreshCw } from './icons'
import { StatusPanelRow, type StatusPanelRowProps } from './StatusPanelRow'

/**
 * IS THIS MACHINE READY FOR THE SKILLS? — the sheet the title bar's status button pulls
 * down: a verdict at the top, a way to ask again beside it, and under them everything that
 * was checked, grouped, each with its repair.
 *
 * ── MADE OF WHAT IS ALREADY HERE ──────────────────────────────────────────────────
 *
 * The sheet is `ControlCenter`, the menu that comes down from the bar, so it blurs the
 * window, closes on Escape and on a click off its controls, and pops its rows in turn. The
 * verdict is `HealthCard`, the same mark, tone and spinner the machine setup card wears,
 * with the installer's log in it while one runs. The groups are `ControlCenterGroup` on the
 * `cards` track, and every row is a `StatusPanelRow`, whose repair is `RepairList`'s
 * control. Nothing on this sheet is drawn for it alone.
 *
 * ── DATA IN, NOTHING ELSE ─────────────────────────────────────────────────────────
 *
 * Every word arrives translated and every row arrives as data: which tools, which servers,
 * what state, what repair. What to check, and what each repair does, is the app's (the
 * desktop reads it in a pure module and runs the IPC); this decides the arrangement, so
 * the showcase can draw the same sheet from a fixture.
 *
 * ── CHECKING IS A STATE OF THE VERDICT, NOT OF THE SHEET ──────────────────────────
 *
 * `state: 'checking'` turns the verdict's mark into the spinner and the button busy, and
 * leaves the rows where they are: the last answer stays readable while the next one is
 * on its way, and the caller disables the repairs that would race it.
 */

/** One row: `StatusPanelRow`'s props, with a key. */
export interface StatusPanelItem extends Omit<StatusPanelRowProps, 'className'> {
  /** Stable across renders: the tool's or the server's own id. */
  id: string
}

export interface StatusPanelGroup {
  /** Stable across renders. */
  id: string
  /** The heading over the group: "Prerequisites", "MCP servers". Translated. */
  label: string
  rows: StatusPanelItem[]
}

export interface StatusPanelProps {
  /** Down or up. See `ControlCenter`. */
  open: boolean
  /** Escape, a click off the controls, or the button that opened it pressed again. */
  onClose: () => void
  /** Where the sheet begins: the app passes `TITLE_BAR_HEIGHT`. */
  top?: number
  /** What the sheet is, as the verdict's title and the sheet's accessible name. Translated. */
  title: string
  /** The verdict. `off` has no meaning here and is not offered. */
  state: Exclude<HealthState, 'off'>
  /** The verdict in one sentence. Translated. */
  message: string
  /** The quiet last line of the verdict: when the servers were last checked. Translated. */
  note?: string
  /** The running output of an install, while one runs. Absent while idle. */
  log?: string
  /** The button that runs the check again. Busy while `state` is `checking`. */
  check: { label: string; onClick: () => void }
  /** What was checked, grouped. An empty group is not drawn. */
  groups: StatusPanelGroup[]
  /** Where to portal: see `ControlCenter`. The showcase points it at its themed stage. */
  portalTo?: HTMLElement | null
}

/**
 * The sheet's width, and its height: TWO columns of the 440px a row needs for a name, a
 * pill and a button, side by side, so the whole check reads without scrolling; never
 * taller than the window under the bar, where it scrolls rather than running off the
 * bottom. Under 1024px there is no room for two, and the columns stack back into one.
 */
const SHEET_WIDTH = 900
const COLUMN = 'w-[440px] lg:w-[900px] max-w-full max-h-[calc(100vh-4rem)] overflow-y-auto'

/**
 * WHICH GROUP GOES IN WHICH COLUMN. In order, the first column takes groups until it
 * holds half the rows, and the second the rest: the prerequisites, the longest list, on
 * the left, the servers, the skills and the rest on the right. Counted in rows because a
 * row is the unit of height here; a gauge row counts double, it is about twice as tall.
 */
function splitColumns(groups: StatusPanelGroup[]): [StatusPanelGroup[], StatusPanelGroup[]] {
  const weight = (group: StatusPanelGroup) =>
    group.rows.reduce((n, row) => n + (row.limits && row.limits.length > 0 ? 2 : 1), 0) + 0.5
  const total = groups.reduce((n, group) => n + weight(group), 0)
  const left: StatusPanelGroup[] = []
  let filled = 0
  for (const group of groups) {
    if (left.length > 0 && filled + weight(group) / 2 > total / 2) break
    left.push(group)
    filled += weight(group)
  }
  return [left, groups.slice(left.length)]
}

export function StatusPanel({
  open,
  onClose,
  top = 0,
  title,
  state,
  message,
  note,
  log,
  check,
  groups,
  portalTo,
}: StatusPanelProps) {
  const checking = state === 'checking'
  const shown = groups.filter((group) => group.rows.length > 0)
  const columns = splitColumns(shown)

  return (
    <ControlCenter open={open} onClose={onClose} top={top} width={SHEET_WIDTH} label={title} portalTo={portalTo} className={COLUMN}>
      {/* THE VERDICT AND THE WAY TO ASK AGAIN, side by side: the button belongs to the
          sentence it refreshes, the way `SectionHeader` keeps its actions beside its
          title. `solid`, on the raised plate, because on this sheet every control stands
          on one. */}
      <div className="flex items-start gap-2">
        <HealthCard state={state} title={title} message={message} note={note} log={log} className="min-w-0 flex-1" />
        <Button size="sm" tone="solid" icon={RefreshCw} busy={checking} disabled={checking} onClick={check.onClick} className="shrink-0">
          {check.label}
        </Button>
      </div>

      {/* TWO COLUMNS, each its own stack: a short row on the left never stretches to
          match a tall one on the right, which a grid of rows would do. */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {columns.map((column, index) => (
          <div key={index} className="flex min-w-0 flex-col gap-5">
            {column.map((group) => (
              <ControlCenterGroup key={group.id} label={group.label} layout="cards">
                {group.rows.map(({ id, ...row }) => (
                  <StatusPanelRow key={id} {...row} />
                ))}
              </ControlCenterGroup>
            ))}
          </div>
        ))}
      </div>
    </ControlCenter>
  )
}
