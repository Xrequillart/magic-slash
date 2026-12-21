import { useInsertionEffect, type CSSProperties } from 'react'
import { Button } from './Button'
import { Icon } from './Icon'
import { Check, MessageCircleQuestionMark } from './icons'
import { ProgressBar, type ProgressTone } from './ProgressBar'
import { STAGE_TOTAL, type StageTone } from './stage'
import type { IconComponent } from './types'

/**
 * The step a session is on, FUSED with what to do about it, as a vertical rail (board S1).
 *
 * ONE BLOCK, NOT TWO. The steps behind fold into one green line; the current step opens with
 * its number, its name, the sentence to read (what the agent is doing, or what the reader
 * should do), an optional progress bar and the buttons; the next step follows, greyed. The
 * step and its action used to be a stepper above a tinted panel, and a reader had to connect
 * them: now they are the same block, on the same rail.
 *
 * IT MOVES WHEN THE STEP DOES: the block rises in, the green tick pops as a step joins those
 * behind, and the badge breathes while the agent is the one working. All of it is off under
 * the system's reduced motion.
 *
 * THE PRIMARY BUTTON RUNS A SKILL IN THE AGENT. It prints the skill beside its label in the
 * mono face (`Commit  /magic:commit`) so the reader sees exactly what will be typed.
 *
 * ONE PRIMARY AT MOST, in the step's tone. Everything else is a secondary, the same button on
 * the neutral plate. TWO BUTTONS STAND SIDE BY SIDE, always: two answers to one question
 * ("Approve the plan / Edit"). Three or more stack.
 *
 * A `<section>` NAMED BY `label` ("Current step"), so a screen reader can jump to it.
 */

/** One button of the panel. */
/** Where the step stands in the bar: its number, its name, the next one, or Done. */
export interface CurrentStepStepper {
  /** The current step, 1-based. Absent (or with `doneTitle`) the card draws its Done form. */
  index?: number
  /** How many steps the bar has. Eight, in this app. */
  total?: number
  /** The current step's name: "Code", "Review". Unused in the Done form. */
  name?: string
  /** The line under the name: "Step 3 of 8 · for 42 min". */
  subline?: string
  /** The word before the next step's chip: "Next". */
  nextLabel?: string
  /** The NEXT step's name. */
  nextName?: string
  /** The Done form's one line: "All steps are done". */
  doneTitle?: string
}

export interface StageAction {
  label: string
  /** The skill it runs, printed in mono after the label: `/magic:pr`. */
  skill?: string
  icon?: IconComponent
  onClick: () => void
  disabled?: boolean
  busy?: boolean
  /** The tooltip, for a disabled button whose reason is not on its face. */
  title?: string
  /**
   * `primary` only: a line under the button, for a lock the reader has to act on ("Claude
   * asked you a question"). The tooltip alone is not seen until the button is hovered.
   */
  note?: string
}

export interface CurrentStepCardProps {
  /** The section's accessible name: "Current step". */
  label: string
  /** The top half. Its `tone` is set from this card's own, so the two cannot disagree. */
  stepper: CurrentStepStepper
  /** The step's colour: the badge, the current segment and the whole panel. */
  tone: StageTone
  /** Kept for callers; the rail draws no tile. */
  icon?: IconComponent
  /** The small uppercase line above the title: "Right now", "Next action", "Done". */
  eyebrow: string
  /** The sentence to read. A heading. */
  title: string
  /** One line of context under it. */
  body?: string
  /** A progress bar under the text, 0 to 1 — the plan's steps while the agent codes. */
  progress?: number
  /** The one affirmative action, full width in the step's tone. */
  primary?: StageAction
  /** The other actions, quieter, under it. */
  secondary?: StageAction[]
  /** The steps behind, already joined: "Prep, Plan". Absent on the first step. */
  doneSteps?: string
  /** After the next step, how many more, already worded: "then 4 more". */
  moreLabel?: string
  className?: string
}


/**
 * The primary button's plate. `accent` is `Button`'s own tone; the others are `fill` with the
 * tone's colour as a variable. Green and yellow are light enough that white text does not
 * read on them, so their word takes the ground's colour — the boards' dark text.
 */
const PRIMARY: Record<StageTone, { color?: string; ink?: string }> = {
  accent: {},
  success: { color: 'rgb(var(--c-green))', ink: 'rgb(var(--c-bg))' },
  danger: { color: 'rgb(var(--c-red))' },
  warning: { color: 'rgb(var(--c-yellow))', ink: 'rgb(var(--c-bg))' },
  review: { color: 'rgb(var(--c-orange))' },
  merged: { color: 'rgb(var(--c-purple))' },
}

/** The progress bar's fill. `ProgressBar` knows four tones; the others read as the accent. */
const PROGRESS: Record<StageTone, ProgressTone> = {
  accent: 'accent',
  success: 'success',
  danger: 'danger',
  warning: 'warning',
  review: 'warning',
  merged: 'accent',
}

function PrimaryButton({ action, tone }: { action: StageAction; tone: StageTone }) {
  const common = {
    size: 'lg' as const,
    icon: action.icon,
    detail: action.skill,
    onClick: action.onClick,
    disabled: action.disabled,
    busy: action.busy,
    title: action.title,
    className: 'w-full',
    pill: true,
    still: true,
    children: action.label,
  }
  const plate = PRIMARY[tone]
  return plate.color ? (
    <Button {...common} tone="fill" color={plate.color} ink={plate.ink} />
  ) : (
    <Button {...common} tone="accent" />
  )
}

/**
 * A secondary: THE PRIMARY'S OWN BUTTON (size, pill, its skill on the right), on the neutral
 * plate instead of the step's tone. Two buttons of one shape read as two answers to the same
 * question; the colour alone says which one the step expects.
 */
function SecondaryButton({ action }: { action: StageAction }) {
  return (
    <Button
      size="lg"
      tone="neutral"
      pill
      still
      icon={action.icon}
      detail={action.skill}
      onClick={action.onClick}
      disabled={action.disabled}
      busy={action.busy}
      title={action.title}
      className="w-full"
    >
      {action.label}
    </Button>
  )
}

const STYLE_ID = 'ds-current-step-styles'

/**
 * The card's three movements, put in the document once (`ToVerifyCard`'s arrangement). The
 * step's block rises into place when the step changes (it is keyed on the step, so React
 * mounts a new one), the green tick of the steps behind pops as one more joins them, and
 * the badge breathes while the agent is the one working.
 */
const STEP_CSS = `
@keyframes ds-csc-in {
  from { opacity: 0; transform: translateY(10px) }
  to { opacity: 1; transform: none }
}
@keyframes ds-csc-pop {
  0% { transform: scale(.6) }
  55% { transform: scale(1.18) }
  100% { transform: none }
}
@keyframes ds-csc-pulse {
  0% { box-shadow: 0 0 0 0 var(--csc-glow) }
  70% { box-shadow: 0 0 0 8px transparent }
  100% { box-shadow: 0 0 0 0 transparent }
}
.ds-csc-in { animation: ds-csc-in .48s cubic-bezier(.2, .8, .2, 1) both }
.ds-csc-pop { animation: ds-csc-pop .42s cubic-bezier(.3, 0, .2, 1) both }
.ds-csc-pulse { animation: ds-csc-pulse 1.8s ease-out infinite }
@media (prefers-reduced-motion: reduce) {
  .ds-csc-in, .ds-csc-pop, .ds-csc-pulse { animation: none !important }
}
`

function useStepStyles() {
  useInsertionEffect(() => {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = STEP_CSS
    document.head.appendChild(style)
  }, [])
}

/** The tone's solid fill, its ink and its glow, for the badge and the rail under it. */
const TONE: Record<StageTone, { badge: string; text: string; rail: string; glow: string }> = {
  accent: { badge: 'bg-accent', text: 'text-accent', rail: 'from-accent', glow: 'rgb(var(--c-accent) / .35)' },
  success: { badge: 'bg-green', text: 'text-green', rail: 'from-green', glow: 'rgb(var(--c-green) / .35)' },
  danger: { badge: 'bg-red', text: 'text-red', rail: 'from-red', glow: 'rgb(var(--c-red) / .35)' },
  warning: { badge: 'bg-yellow', text: 'text-yellow', rail: 'from-yellow', glow: 'rgb(var(--c-yellow) / .35)' },
  review: { badge: 'bg-orange', text: 'text-orange', rail: 'from-orange', glow: 'rgb(var(--c-orange) / .35)' },
  merged: { badge: 'bg-purple', text: 'text-purple', rail: 'from-purple', glow: 'rgb(var(--c-purple) / .35)' },
}

/** The 18px green disc with its tick: a step behind. */
function DoneDot({ animate = false }: { animate?: boolean }) {
  return (
    <span className={`w-[18px] h-[18px] rounded-full bg-green flex items-center justify-center text-on-brand ${animate ? 'ds-csc-pop' : ''}`}>
      <Icon glyph={Check} size="xs" tone="inherit" />
    </span>
  )
}

/**
 * THE RAIL (board S1). A vertical timeline, top to bottom: the steps behind folded into one
 * green line, the current step open (its number, its name, what is happening or what to do,
 * the progress and the buttons), then the next step greyed with how many follow it. The step
 * and its action are one block: no second panel.
 */
export function CurrentStepCard({
  label,
  stepper,
  tone,
  eyebrow,
  title,
  body,
  progress,
  primary,
  secondary = [],
  doneSteps,
  moreLabel,
  className = '',
}: CurrentStepCardProps) {
  useStepStyles()
  const colors = TONE[tone]
  const { index, total = STAGE_TOTAL, name, subline, nextLabel, nextName, doneTitle } = stepper
  const finished = doneTitle !== undefined || index === undefined
  const next = !finished && index < total ? index + 1 : undefined
  // The agent is the one at work: nothing to press, the badge breathes.
  const working = !finished && !primary && secondary.length === 0
  // Keyed on the step AND its sentence: a new step, or a new moment inside one ("Commit in
  // progress"), mounts a new block and plays its entrance.
  const stepKey = `${index ?? 'done'}:${title}`

  const actions: { action: StageAction; primary: boolean }[] = [
    ...(primary ? [{ action: primary, primary: true }] : []),
    ...secondary.map((action) => ({ action, primary: false })),
  ]
  const button = ({ action, primary: main }: (typeof actions)[number]) =>
    main ? <PrimaryButton key={action.label} action={action} tone={tone} /> : <SecondaryButton key={action.label} action={action} />
  const buttons = actions.length > 0 && (
    <div className="flex flex-col gap-2">
      <div className={actions.length === 2 ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-2'}>{actions.map(button)}</div>
      {primary?.note && (
        <p role="status" className="flex items-center justify-center gap-1.5 text-[13px] leading-snug text-text-secondary">
          <Icon glyph={MessageCircleQuestionMark} size="sm" tone="inherit" className="flex-shrink-0 text-yellow" />
          <span className="min-w-0">{primary.note}</span>
        </p>
      )}
    </div>
  )

  return (
    <section aria-label={label} className={className}>
      {/* Edge to edge across the column, on the column's own ground (the chat's), closed by
          a hairline: a band under the identity header, not a card. */}
      <div className="p-4 flex flex-col border-b border-line-subtle">
        {/* The steps behind, folded into one line on a green rail. */}
        {doneSteps && !finished && (
          <>
            <div className="flex items-center gap-2.5 min-h-[28px] min-w-0">
              <span className="w-6 flex justify-center flex-shrink-0">
                <DoneDot key={index} animate />
              </span>
              <span className="text-xs text-text-secondary/70 truncate" title={doneSteps}>
                {doneSteps}
              </span>
            </div>
            <span aria-hidden="true" className="ml-[11px] w-0.5 h-3 bg-green" />
          </>
        )}

        <div key={stepKey} className="ds-csc-in flex gap-2.5">
          <div className="flex flex-col items-center w-6 flex-shrink-0">
            {finished ? (
              <DoneDot animate />
            ) : (
              <span
                style={{ '--csc-glow': colors.glow } as CSSProperties}
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-on-brand ${colors.badge} ${
                  working ? 'ds-csc-pulse' : ''
                }`}
              >
                {index}
              </span>
            )}
            {next !== undefined && (
              <span aria-hidden="true" className={`flex-1 w-0.5 mt-1 bg-gradient-to-b ${colors.rail} to-ink/10`} />
            )}
          </div>

          <div className={`flex-1 min-w-0 flex flex-col gap-1.5 ${next !== undefined ? 'pb-3.5' : ''}`}>
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-base font-semibold leading-tight text-ink truncate">{finished ? doneTitle ?? name : name}</span>
              {!finished && subline && <span className="text-[11px] text-text-secondary/70 truncate">{subline}</span>}
              <span className={`ml-auto flex-shrink-0 text-[10px] font-semibold uppercase tracking-[0.05em] ${colors.text}`}>
                {eyebrow}
              </span>
            </div>
            <h1 className="m-0 text-sm font-medium leading-[1.35] text-ink">{title}</h1>
            {body && <p className="m-0 text-xs leading-relaxed text-ink/65">{body}</p>}
            {progress !== undefined && (
              <ProgressBar
                value={Math.min(100, Math.max(0, progress * 100))}
                tone={PROGRESS[tone]}
                size="xs"
                track="strong"
                className="mt-1"
              />
            )}
            {buttons && <div className="mt-1.5">{buttons}</div>}
          </div>
        </div>

        {/* The next step, greyed, and how many come after it. */}
        {next !== undefined && nextName && (
          <div className="flex items-center gap-2.5 opacity-55 min-w-0">
            <span className="w-6 flex justify-center flex-shrink-0">
              <span className="w-[18px] h-[18px] rounded-full border-[1.5px] border-ink/30 flex items-center justify-center text-[10px] text-ink">
                {next}
              </span>
            </span>
            <span className="flex items-baseline gap-1.5 min-w-0 text-xs text-ink">
              {nextLabel && <span className="text-text-secondary flex-shrink-0">{nextLabel}</span>}
              <span className="font-medium truncate">{nextName}</span>
            </span>
            {moreLabel && <span className="text-[11px] text-text-secondary/70 flex-shrink-0">{moreLabel}</span>}
          </div>
        )}
      </div>
    </section>
  )
}
