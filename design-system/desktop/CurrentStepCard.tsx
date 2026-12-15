import { Button } from './Button'
import { Icon } from './Icon'
import { Zap } from './icons'
import { ProgressBar, type ProgressTone } from './ProgressBar'
import { StageStepper, type StageStepperProps } from './StageStepper'
import type { StageTone } from './stage'
import type { IconComponent } from './types'

/**
 * The step a session is on, FUSED with what to do about it.
 *
 * TWO HALVES IN ONE CARD, and the fusion is the point of the redesign. On top, the
 * `StageStepper`: which step, how far along the eight. Under it, a panel tinted in the step's
 * own tone that says what is happening now or what the reader should do next — an eyebrow
 * ("Next action"), a title that is the sentence to read, an optional line of context, an
 * optional progress bar, and the buttons. The step and its action used to live in two places;
 * a reader had to connect them. Now the colour does.
 *
 * THE PRIMARY BUTTON RUNS A SKILL IN THE AGENT. It prints the skill beside its label in the
 * mono face (`Commit  /magic:commit`) so the reader sees exactly what will be typed, and the
 * hint under it says nothing has to be copied. What `onClick` does is the caller's; the card
 * only promises the reader what it will look like.
 *
 * ONE PRIMARY AT MOST, in the step's tone, full width at 36px. Everything else is a secondary:
 * 32px, neutral, stacked under it. With `pair` — the Plan board's "Approve the plan / Edit" —
 * the primary and the one secondary stand side by side at the same height, because they are
 * then two answers to one question rather than an action and its footnotes.
 *
 * A `<section>` NAMED BY `label` ("Current step"), so a screen reader can jump to it.
 */

/** One button of the panel. */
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
}

export interface CurrentStepCardProps {
  /** The section's accessible name: "Current step". */
  label: string
  /** The top half. Its `tone` is set from this card's own, so the two cannot disagree. */
  stepper: Omit<StageStepperProps, 'tone'>
  /** The step's colour: the badge, the current segment and the whole panel. */
  tone: StageTone
  /** The mark in the panel's tile. */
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
  /** The line under the primary: "Runs right in the agent, nothing to copy". */
  hint?: string
  /**
   * Draw the primary and the FIRST secondary side by side, both at 36px: two answers to one
   * question. The hint and any further secondary are not drawn in this form.
   */
  pair?: boolean
  className?: string
}

/** The panel, per tone: its tint, the hairline on top, the tile and the eyebrow. Literals. */
const PANEL: Record<StageTone, { ground: string; tile: string; eyebrow: string }> = {
  accent: { ground: 'bg-accent/10 border-accent/25', tile: 'bg-accent/15 text-accent', eyebrow: 'text-accent' },
  success: { ground: 'bg-green/10 border-green/25', tile: 'bg-green/15 text-green', eyebrow: 'text-green' },
  danger: { ground: 'bg-red/10 border-red/25', tile: 'bg-red/15 text-red', eyebrow: 'text-red' },
  warning: { ground: 'bg-yellow/10 border-yellow/25', tile: 'bg-yellow/15 text-yellow', eyebrow: 'text-yellow' },
  review: { ground: 'bg-orange/10 border-orange/25', tile: 'bg-orange/15 text-orange', eyebrow: 'text-orange' },
  merged: { ground: 'bg-purple/10 border-purple/25', tile: 'bg-purple/15 text-purple', eyebrow: 'text-purple' },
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

export function CurrentStepCard({
  label,
  stepper,
  tone,
  icon,
  eyebrow,
  title,
  body,
  progress,
  primary,
  secondary = [],
  hint,
  pair = false,
  className = '',
}: CurrentStepCardProps) {
  const panel = PANEL[tone]

  return (
    <section aria-label={label} className={className}>
      {/* Edge to edge across the column, on the column's own ground (the chat's), closed by
          a hairline: a band under the identity header, not a card. */}
      <div className="flex flex-col border-b border-line-subtle">
        <div className="px-4 pt-3.5 pb-3">
          <StageStepper {...stepper} tone={tone} />
        </div>

        <div className={`border-t p-4 flex flex-col gap-3 ${panel.ground}`}>
          <div className="flex items-start gap-2.5">
            {icon && (
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${panel.tile}`}>
                <Icon glyph={icon} size="md" tone="inherit" />
              </span>
            )}
            <div className="flex flex-col gap-1 min-w-0">
              <span className={`text-[10px] font-semibold uppercase tracking-[0.06em] ${panel.eyebrow}`}>{eyebrow}</span>
              <h1 className="m-0 text-[15px] font-semibold leading-[1.3] text-ink">{title}</h1>
              {body && <p className="m-0 text-xs leading-relaxed text-ink/70">{body}</p>}
            </div>
          </div>

          {progress !== undefined && (
            <ProgressBar
              value={Math.min(100, Math.max(0, progress * 100))}
              tone={PROGRESS[tone]}
              size="xs"
              track="strong"
            />
          )}

          {pair && primary && secondary.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              <PrimaryButton action={primary} tone={tone} />
              <Button
                size="lg"
                tone="neutral"
                icon={secondary[0].icon}
                onClick={secondary[0].onClick}
                disabled={secondary[0].disabled}
                busy={secondary[0].busy}
                title={secondary[0].title}
                className="w-full"
              >
                {secondary[0].label}
              </Button>
            </div>
          ) : (
            (primary || secondary.length > 0) && (
              <div className="flex flex-col gap-2">
                {primary && <PrimaryButton action={primary} tone={tone} />}
                {primary && hint && (
                  <span className="flex items-center gap-1.5 text-[10px] text-text-secondary/60">
                    <Icon glyph={Zap} size="xs" tone="inherit" />
                    {hint}
                  </span>
                )}
                {secondary.map((action) => (
                  <Button
                    key={action.label}
                    size="md"
                    tone="neutral"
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
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </section>
  )
}
