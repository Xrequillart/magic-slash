import { Card } from './Card'
import { ChatMarkdown } from './ChatMarkdown'
import { CardHeading } from './CardHeading'
import { Icon } from './Icon'
import { File, ListChecks, Sparkles } from './icons'
import { RowList } from './RowList'
import { StepStatusList, type StepStatus } from './StepStatusList'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * THE AGENT'S PLAN, in the two forms the stage-driven column draws it (#395).
 *
 * `proposal` (board 2 · Plan proposed): the plan waiting for the reader's go-ahead. Numbered
 * steps, each with the files or area it touches under it, then two lines saying how the
 * work will be run ("Strategy: 2 sub-agents in parallel") and how wide it reaches
 * ("About 9 files touched"). The heading counts the steps in words: "5 steps".
 *
 * With `markdown`, the proposal is the plan as Claude wrote it in the chat, word for word,
 * in place of the numbered steps: the reader approves what they read, not a summary of it.
 *
 * `todo` (board 3 · Code): the same plan once approved, read as a to-do while the agent codes.
 * What is done is ticked and struck through, the step under way stands on a lighter ground. The heading's figure is the step being worked on over the total, "3 / 5", the same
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
  /** `proposal` only: the plan as Claude showed it, markdown. Drawn in place of the steps. */
  markdown?: string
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
    <div className="flex items-center gap-3 text-[13px] leading-relaxed text-text-secondary">
      <span className="w-6 flex-shrink-0 flex justify-center">
        <Icon glyph={icon} size="md" tone="inherit" className="text-icon" />
      </span>
      <span className="min-w-0">{children}</span>
    </div>
  )
}

/** A numbered step: `ToVerifyCard`'s row, a number in the round box instead of a tick. */
function ProposedStep({ step, position }: { step: PlanCardStep; position: number }) {
  return (
    <li className="flex gap-3 px-3 py-3">
      <span className="w-6 flex-shrink-0 flex justify-center">
        <span className="w-5 h-5 rounded-full bg-ink/10 flex items-center justify-center text-[11px] font-bold leading-none text-ink">
          {position}
        </span>
      </span>
      <span className="min-w-0 flex flex-col gap-1">
        <Text size="sm" className="leading-snug break-words">{step.title}</Text>
        {step.files && <span className="text-[13px] leading-snug text-text-secondary break-words">{step.files}</span>}
      </span>
    </li>
  )
}

export function PlanCard({ variant, title, count, steps, markdown, strategy, reach, className = '' }: PlanCardProps) {
  if (steps.length === 0) return null
  const figure = variant === 'todo' ? `${planPosition(steps)} / ${steps.length}` : count

  return (
    <Card ground="raised" padding="none" className={`px-4 py-5 flex flex-col gap-4 ${className}`.trim()}>
      <CardHeading icon={ListChecks} title={title} value={figure || undefined} />

      {variant === 'todo' ? (
        <StepStatusList highlight items={steps.map((step) => ({ label: step.title, state: step.state ?? 'pending' }))} />
      ) : (
        <>
          {markdown ? (
            <div className="px-3 min-w-0 break-words">
              <ChatMarkdown text={markdown} />
            </div>
          ) : (
            <RowList>
              {steps.map((step, index) => (
                <ProposedStep key={`${index}:${step.title}`} step={step} position={index + 1} />
              ))}
            </RowList>
          )}
          {(strategy || reach) && (
            <div className="px-3 flex flex-col gap-2">
              {strategy && <Fact icon={Sparkles}>{strategy}</Fact>}
              {reach && <Fact icon={File}>{reach}</Fact>}
            </div>
          )}
        </>
      )}
    </Card>
  )
}
