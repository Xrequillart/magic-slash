import { remainingAfterNext, stageSegments, STAGE_TOTAL, type StageSegment, type StageTone } from './stage'

/**
 * Where a session stands, on one row and one bar: the current step big, the next one named,
 * the rest counted.
 *
 * NOT `Stepper`. That one is the settings' zoom control, a value walked up and down; this is
 * a progress readout nobody presses. Two components with one word in common.
 *
 * FOCUSED, ON PURPOSE. Eight labelled steps across a 560px column are eight words nobody
 * reads; the boards draw the CURRENT one as a numbered badge and a title, name only the step
 * after it in a quiet chip ("Next 4 Commit"), and fold everything beyond into "+K". The bar
 * underneath carries the whole journey without a word: green behind, the current step in its
 * tone, grey ahead.
 *
 * DONE IS A DIFFERENT SHAPE, not a ninth step: no badge, no chip, one title ("All steps are
 * done") and eight green segments. `doneTitle` is what switches to it.
 *
 * EVERY STRING IS THE CALLER'S, already translated: "Step 3 of 8 · for 42 min" is a sentence
 * this folder cannot build.
 */

export interface StageStepperProps {
  /**
   * The current step, 1-based. Absent (or with `doneTitle`) the stepper draws its Done form.
   */
  index?: number
  /** How many steps the bar has. Eight, in this app. */
  total?: number
  /** The current step's name: "Code", "Review". Unused in the Done form. */
  name?: string
  /** The line under the name: "Step 3 of 8 · for 42 min". */
  subline?: string
  /** The word before the chip: "Next". The chip is drawn only with this and `nextName`. */
  nextLabel?: string
  /** The NEXT step's name, printed in the chip after its number. */
  nextName?: string
  /** The current step's colour: its badge and its segment. See `StageTone`. */
  tone?: StageTone
  /**
   * The Done form's one line: "All steps are done". Given, the badge, the subline and the
   * chip are gone and every segment is green.
   */
  doneTitle?: string
  /** Names the stepper for a screen reader. The bar itself is decoration. */
  label?: string
  className?: string
}

/** The badge's plate, per tone. Full literals: Tailwind reads this file as text. */
const BADGE: Record<StageTone, string> = {
  accent: 'bg-accent',
  success: 'bg-green',
  danger: 'bg-red',
  warning: 'bg-yellow',
  review: 'bg-orange',
  merged: 'bg-purple',
}

/** One segment of the bar: green behind, the tone at the current step, a faint track ahead. */
function segmentClass(segment: StageSegment): string {
  if (segment.kind === 'done') return 'bg-green'
  if (segment.kind === 'future') return 'bg-ink/10'
  return BADGE[segment.tone]
}

export function StageStepper({
  index,
  total = STAGE_TOTAL,
  name,
  subline,
  nextLabel,
  nextName,
  tone = 'accent',
  doneTitle,
  label,
  className = '',
}: StageStepperProps) {
  const done = doneTitle !== undefined || index === undefined
  const segments = stageSegments({ total, index: done ? undefined : index, tone })
  const next = !done && index !== undefined && index < total ? index + 1 : undefined
  const more = !done && index !== undefined ? remainingAfterNext(index, total) : 0

  return (
    <div role="group" aria-label={label} className={`flex flex-col gap-3 ${className}`.trim()}>
      {done ? (
        <span className="text-base font-semibold leading-tight text-ink">{doneTitle ?? name ?? ''}</span>
      ) : (
        <div className="flex items-center gap-2.5 min-w-0">
          {/* 30px, the boards' own size: between two rungs of the ladder, and it is the one
              thing in the card that has to be found first. */}
          <span
            className={`w-[30px] h-[30px] rounded-full flex items-center justify-center flex-shrink-0 text-sm font-bold text-on-brand ${BADGE[tone]}`}
          >
            {index}
          </span>
          <div className="flex flex-col min-w-0">
            <span className="text-base font-semibold leading-tight text-ink truncate">{name}</span>
            {subline && <span className="text-[11px] text-text-secondary/70 truncate">{subline}</span>}
          </div>
          {next !== undefined && nextLabel && nextName && (
            <span className="ml-auto inline-flex items-center gap-1.5 flex-shrink-0 text-[11px] text-text-secondary/60">
              {nextLabel}
              <span className="inline-flex items-center gap-[5px] h-[22px] px-2 rounded-full border border-line-strong text-text-secondary">
                <span className="font-semibold">{next}</span>
                {nextName}
              </span>
              {more > 0 && <span className="opacity-60">{`+${more}`}</span>}
            </span>
          )}
        </div>
      )}

      <div aria-hidden="true" className="flex gap-[3px]">
        {segments.map((segment, i) => (
          <span key={i} className={`flex-1 h-[3px] rounded-sm ${segmentClass(segment)}`} />
        ))}
      </div>
    </div>
  )
}
