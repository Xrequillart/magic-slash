import type {
  CurrentStepCardProps,
  IconComponent,
  PlanTicketsCardProps,
  SidebarAgentPlannerInfoProps,
  SpecCardProps,
  TitleAgentCardProps,
} from '@ds/desktop'
import { CheckCheck, FileCheck, Lightbulb, MessageCircleQuestion, Scissors, Search, Ticket } from '@ds/desktop/icons'
import { useStore } from '../../store'
import type { MessageKey, Translate } from '../../i18n'
import { usePendingQuestion } from '../../hooks/usePendingQuestion'
import { useAnswerQuestion } from './useAnswerQuestion'
import { useAgentIdentityFields, type AgentIdentity } from './AgentIdentityFields'
import { planQuestionAnswerable } from './stageModel'
import { PLANNER_STEPS, PLANNER_TOTAL, plannerTickets, resolvePlannerStep, trackerOfKey, type PlannerStep } from './plannerModel'
import type { PlannerPlanLabel } from './specCard'
import type { TerminalMetadata, TerminalState } from '../../../types'

const ICONS: Record<PlannerStep, IconComponent> = {
  idea: Lightbulb,
  explore: Search,
  frame: MessageCircleQuestion,
  split: Scissors,
  approve: FileCheck,
  create: Ticket,
  planned: CheckCheck,
}

const stepName = (step: PlannerStep): MessageKey => `agentInfo.planner.step.${step}` as MessageKey

interface PlannerColumnInput {
  agentId: string
  agentName: string
  metadata: TerminalMetadata | undefined
  state: TerminalState | undefined
  identity: AgentIdentity
  /** The model the agent runs on, the usage card's reading. */
  model?: string
  /** The repositories it plans against, by name. */
  repoNames: string[]
  archive: TitleAgentCardProps['archive']
  /** The spec's band and the plan's badge, from `useSpecCard`. */
  spec: { plan: PlannerPlanLabel; card: SpecCardProps }
  /** Whether the agent has said where it writes the spec. */
  hasSpec: boolean
  /** Off: nothing is read, and the column is not drawn. */
  enabled: boolean
  t: Translate
}

/**
 * THE PLANNER'S COLUMN (boards P1 to P7): the subject, the step and its buttons, the tickets
 * filed and the spec. The design system draws it (`SidebarAgentPlannerInfo`); this says what
 * each region holds. Every hook runs whatever the agent, React's rule: the result is dropped
 * when the column is off.
 */
export function usePlannerColumn({
  agentId,
  agentName,
  metadata,
  state,
  identity,
  model,
  repoNames,
  archive,
  spec,
  hasSpec,
  enabled,
  t,
}: PlannerColumnInput): Omit<SidebarAgentPlannerInfoProps, 'width' | 'collapsed' | 'animate'> | undefined {
  const openCloseAgentModal = useStore((s) => s.openCloseAgentModal)
  const question = usePendingQuestion(enabled ? agentId : '')
  // The order /magic:plan asks its review in: 0 validates, 1 asks for a change.
  const { busy: answering, answer } = useAnswerQuestion(agentId, question, t)
  const { title, description } = useAgentIdentityFields(identity)

  if (!enabled || !agentId) return undefined

  const stage = resolvePlannerStep({
    status: metadata?.status ?? '',
    phase: metadata?.phase,
    state,
    specKnown: hasSpec,
    questionAnswerable: planQuestionAnswerable(question),
  })

  const tickets = metadata?.planTickets ?? []
  const index = stage.index
  const nextStep = stage.done ? undefined : PLANNER_STEPS[index]
  const subline = t('agentInfo.stage.subline', { n: index, total: PLANNER_TOTAL })
  const allDone = t('agentInfo.planner.allDone')
  const stepper: CurrentStepCardProps['stepper'] = stage.done
    ? { total: PLANNER_TOTAL, doneTitle: allDone, label: allDone }
    : {
        index,
        total: PLANNER_TOTAL,
        name: t(stepName(stage.step)),
        subline,
        nextLabel: t('agentInfo.stage.next'),
        nextName: nextStep ? t(stepName(nextStep)) : undefined,
        label: subline,
      }
  const count = tickets.length
  const band = plannerTickets({
    step: stage.step,
    filed: tickets,
    proposed: metadata?.planProposed ?? [],
    created: metadata?.planCreated,
  })
  const ticketsBand: PlanTicketsCardProps | undefined = band
    ? {
        title: t(band.heading === 'created' ? 'agentInfo.planner.tickets' : 'agentInfo.planner.ticketsToCreate'),
        value: band.progress ? `${band.progress.done} / ${band.progress.total}` : undefined,
        tickets: band.rows.map((row) => ({
          id: row.key,
          tracker: row.key ? trackerOfKey(row.key) : undefined,
          title: row.title,
          kind: t(row.kind === 'epic' ? 'agentInfo.planner.kind.epic' : 'agentInfo.planner.kind.story'),
          epic: row.kind === 'epic',
          pending: row.pending,
          onOpen: row.url ? () => void window.electronAPI.shell.openExternal(row.url!) : undefined,
        })),
      }
    : undefined
  // The epic, once filed, is what the session produced: the subject shows it as a coder
  // shows its ticket (board P7).
  const epic = tickets.find((ticket) => ticket.kind === 'epic') ?? (tickets.length === 1 ? tickets[0] : undefined)


  const currentStep: CurrentStepCardProps = {
    label: t('agentInfo.stage.label'),
    stepper,
    tone: stage.tone,
    icon: ICONS[stage.step],
    eyebrow: t(stage.eyebrowKey as MessageKey),
    title: stage.done && count > 0
      ? t(count === 1 ? 'agentInfo.planner.planned.titleCount.one' : 'agentInfo.planner.planned.titleCount.other', { count })
      : t(stage.titleKey as MessageKey),
    body: stage.step === 'create' && band?.progress
      ? t('agentInfo.planner.create.progress', { done: band.progress.done, total: band.progress.total })
      : stage.bodyKey ? t(stage.bodyKey as MessageKey) : undefined,
    progress: stage.step === 'create' && band?.progress && band.progress.total > 0
      ? band.progress.done / band.progress.total
      : undefined,
    doneSteps: index > 1 && !stage.done
      ? PLANNER_STEPS.slice(0, index - 1).map((step) => t(stepName(step))).join(', ')
      : undefined,
    primary: stage.approval
      ? { label: t('agentInfo.planner.action.approve'), busy: answering, onClick: () => answer(0) }
      : stage.done
        ? {
            label: t('agentInfo.planner.action.close'),
            onClick: () => openCloseAgentModal({ terminalId: agentId, terminalName: agentName }),
          }
        : undefined,
    // Ask for a change: the agent then waits for it in its own pane, where the reader types it.
    secondary: stage.approval
      ? [{ label: t('agentInfo.planner.action.change'), disabled: answering, onClick: () => answer(1) }]
      : undefined,
  }

  return {
    subject: {
      sessionLabel: t('agentInfo.stage.sessionPlan'),
      sessionMeta: [model, ...repoNames].filter(Boolean).join(' · ') || undefined,
      archive,
      ticket: spec.plan,
      linkedTicket: epic
        ? {
            tracker: trackerOfKey(epic.key),
            ticketId: epic.key,
            title: epic.title ?? epic.key,
            onOpen: () => void window.electronAPI.shell.openExternal(epic.url),
          }
        : undefined,
      title,
      description: metadata?.description ? description : undefined,
    },
    currentStep,
    tickets: ticketsBand,
    spec: hasSpec ? spec.card : undefined,
  }
}
