import { Card } from './Card'
import { Icon } from './Icon'
import { File, ListChecks, Sparkles } from './icons'
import { SectionHeader } from './SectionHeader'
import { StepStatusList, type StepStatus } from './StepStatusList'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * THE AGENT'S PLAN, in the two forms the stage-driven column draws it (#395).
 *
 * `proposal` (board 2 · Plan proposed): the plan waiting for the reader's go-ahead. Numbered
 * steps, each with the files or area it touches in small muted text, then a plate saying how
 * the work will be run ("Strategy: 2 sub-agents in parallel") and how wide it reaches
 * ("About 9 files touched"). The heading counts the steps in words: "5 steps".
 *
 * `todo` (board 3 · Code): the same plan once approved, read as a to-do while the agent codes.
 * What is done is ticked and dims, the step under way is lifted onto a plate, what is ahead is
 * plain. The heading's figure is the step being worked on over the total, "3 / 5", the same
 * number the current-step card's "Step 3 of 5" says above it.
 *
 * ONE CARD AND NOT TWO: the two boards draw one object at two moments, and a reader who
 * approved five steps should find the same five, in the same words, ticking over.
 *
 * Every string arrives translated; the figures in the headings are the card's own, computed
 * from the steps, except the proposal's "5 steps", which is a word the caller pluralises.
 */

export interface PlanCardStep {
  /** What the step does. */
  title: string
  /** The files or the area it touches, already joined: "main/github-graphql.ts". */
  files?: string
  /** Where it stands. Read in `todo` only; absent reads as `pending`. */
  state?: StepStatus
}

export interface PlanCardProps {
  variant: 'proposal' | 'todo'
  /** The heading: "Proposed plan", "The plan". */
  title: string
  /** `proposal` only: the steps counted in words, beside the heading. "5 steps". */
  count?: string
  steps: PlanCardStep[]
  /** `proposal` only: how the work will be run. "Strategy: a single agent". */
  strategy?: string
  /** `proposal` only: how wide it reaches. "About 9 files touched". */
  reach?: string
  className?: string
}

/** The figure in a to-do's heading: the step being worked on (done + 1), capped at the total. */
export function planPosition(steps: Pick<PlanCardStep, 'state'>[]): number {
  const done = steps.filter((step) => step.state === 'done').length
  return Math.min(done + 1, steps.length)
}

function Fact({ icon, children }: { icon: IconComponent; children: string }) {
  return (
    <div className="flex items-center gap-2 text-text-secondary/85">
      <Icon glyph={icon} size="sm" tone="inherit" className="flex-shrink-0" />
      <Text size="xs" tone="inherit" className="min-w-0 flex-grow">
        {children}
      </Text>
    </div>
  )
}

export function PlanCard({ variant, title, count, steps, strategy, reach, className = '' }: PlanCardProps) {
  if (steps.length === 0) return null
  const figure = variant === 'todo' ? `${planPosition(steps)} / ${steps.length}` : count

  return (
    <Card ground="raised" className={`flex flex-col gap-3 ${className}`.trim()}>
      <SectionHeader icon={ListChecks} title={title} count={figure || undefined} spacing="none" />

      {variant === 'todo' ? (
        <StepStatusList highlight items={steps.map((step) => ({ label: step.title, state: step.state ?? 'pending' }))} />
      ) : (
        <>
          <ol className="list-none m-0 p-0 flex flex-col gap-[10px]">
            {steps.map((step, index) => (
              <li key={`${index}:${step.title}`} className="flex gap-[10px] leading-[1.45]">
                <span className="w-5 h-5 rounded-md bg-ink/5 flex items-center justify-center flex-shrink-0 text-ink">
                  <Text size="2xs" weight="bold" tone="inherit">
                    {String(index + 1)}
                  </Text>
                </span>
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-ink/85">
                    <Text size="xs" tone="inherit" className="leading-[1.45]">
                      {step.title}
                    </Text>
                  </span>
                  {step.files && (
                    <span className="text-text-secondary/50">
                      <Text size="2xs" tone="inherit" className="break-all">
                        {step.files}
                      </Text>
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {(strategy || reach) && (
            <div className="rounded-lg bg-ink/5 p-3 flex flex-col gap-2">
              {strategy && <Fact icon={Sparkles}>{strategy}</Fact>}
              {reach && <Fact icon={File}>{reach}</Fact>}
            </div>
          )}
        </>
      )}
    </Card>
  )
}
