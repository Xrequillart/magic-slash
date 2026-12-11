import { Card } from './Card'
import { RateLimitBar } from './RateLimitBar'
import { RepairActionControl, type RepairAction } from './RepairList'
import { Status, type StatusTone } from './Status'
import { Text } from './Text'

/**
 * ONE THING THE MACHINE NEEDS, AND HOW IT IS DOING — a name, its state as a pill, a line
 * under it, and the repair at the end when there is one.
 *
 * ── WHY A ROW AND NOT A `RepairList` LINE ─────────────────────────────────────────
 *
 * `RepairList` is a list of FAULTS: every line on it is something wrong, and its red
 * bullet is the count. The status panel lists everything it checked, the fine and the
 * broken, because "jq: OK" is the answer to the question a person opened the panel to ask.
 * So the state needs a word and a colour of its own, which is `Status`, and the line
 * under the name says the version when all is well and the fault when it is not.
 *
 * ── THE REPAIR IS `RepairList`'S ──────────────────────────────────────────────────
 *
 * `action` is a `RepairAction` and `RepairActionControl` draws it: fix, copy or open, at
 * the same rung and in the same tones as on the machine setup card. A row has no business
 * deciding how loud a repair button is.
 *
 * ── ON ITS OWN PLATE ──────────────────────────────────────────────────────────────
 *
 * The panel is a `ControlCenter`, a transparent sheet over a blurred window, and every
 * control on it stands on the shared raised plate. So does this: a `Card` on the raised
 * ground, one per row, so `ControlCenterGroup` can pop them in turn.
 *
 * ── SOME ROWS ARE GAUGES (#381) ──────────────────────────────────────────────────
 *
 * The Claude plan quota is a row like the others, a name and a pill, with its limits
 * under them as `RateLimitBar`s: the sidebar usage card's bars, at the same thresholds,
 * so the two places that show the quota read it the same way. They run the row's full
 * width BELOW the name and the action, not beside them: a gauge squeezed next to a button
 * is a gauge too short to read. Plain data in, the bars drawn here, so the app hands over
 * numbers and words and never a component.
 */

/** One gauge under a row: `RateLimitBar`'s props, without the layout. */
export interface StatusPanelRowLimit {
  /** "Session (5h)". Translated. */
  label: string
  /** 0 to 100. The bar clamps. */
  percent: number
  /** "resets in 2h14", already built and translated. */
  resets?: string
}

export interface StatusPanelRowProps {
  /** What is checked: `jq`, `GitHub`. A name, usually not translated. */
  label: string
  /** The state, as the pill says it. The word is translated, the tone is the reading. */
  status: { label: string; tone: StatusTone }
  /** The line under the name: a version when all is well, the fault when not. Translated. */
  detail?: string
  /** The one thing to do about it. Absent on a row with nothing to fix. */
  action?: RepairAction
  /**
   * Gauges under the line, one `RateLimitBar` each: the plan quota's 5h and 7d. Every
   * word translated, the countdown ("resets in 2h14") built by the app.
   */
  limits?: StatusPanelRowLimit[]
  /** Margins and width. Not the plate or the padding. */
  className?: string
}

export function StatusPanelRow({ label, status, detail, action, limits, className = '' }: StatusPanelRowProps) {
  return (
    <Card ground="raised" padding="compact" className={`flex flex-col gap-3 ${className}`.trim()}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 py-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <Text size="sm" weight="medium" className="truncate">
              {label}
            </Text>
            <Status label={status.label} tone={status.tone} size="2xs" className="shrink-0" />
          </div>
          {detail && (
            <Text size="xs" tone="secondary" className="mt-0.5 block leading-snug opacity-70">
              {detail}
            </Text>
          )}
        </div>
        {action && (
          <div className="shrink-0">
            <RepairActionControl action={action} />
          </div>
        )}
      </div>
      {limits && limits.length > 0 && (
        <div className="flex flex-col gap-3 pb-0.5">
          {limits.map((limit) => (
            <RateLimitBar key={limit.label} {...limit} />
          ))}
        </div>
      )}
    </Card>
  )
}
