import type { SidebarStart, StartAction, TitleAgentCardProps } from '@ds/desktop'
import { Eye, Globe, Lightbulb, ListTodo, RotateCcw } from '@ds/desktop/icons'
import { useT } from '../../i18n'
import { prefillPrompt } from '../../utils/promptPrefill'
import { useRepoColors } from './RepoMark'
import { primaryLock } from './stageModel'
import type { TerminalMetadata, TerminalState } from '../../../types'

/**
 * THE COLUMN OF A CODER AGENT WITH NO REPOSITORY: how to begin, then every repository it can
 * work in. A command is WRITTEN in the prompt and never sent: most of them want a ticket or an
 * idea after their name. `/magic:start` attaches the repository by itself, so picking one is a
 * shortcut and not a first step.
 */
const ACTIONS = [
  { id: 'start', command: '/magic:start', icon: ListTodo, tone: 'accent' },
  { id: 'continue', command: '/magic:continue', icon: RotateCcw, tone: 'green' },
  { id: 'plan', command: '/magic:plan', icon: Lightbulb, tone: 'orange' },
  { id: 'review', command: '/magic:review', icon: Eye, tone: 'purple' },
] as const

interface StartColumnInput {
  agentId: string
  metadata: TerminalMetadata | undefined
  state: TerminalState | undefined
  repositories: { name: string; path: string }[]
  ticketCard: TitleAgentCardProps
  model: string | undefined
  archive: TitleAgentCardProps['archive']
  onSelectRepository: (path: string) => void
  /** A global session: no ticket slot, no ticket commands to begin with. */
  global?: boolean
  /** The header's switch, shown on a global session only: the way back to a coder. A new
   *  session turns global from its last way to begin instead. */
  scope?: TitleAgentCardProps['scope']
  /** Turns the session global: the last way to begin. */
  onGoGlobal?: () => void
}

export function useStartColumn({ agentId, metadata, state, repositories, ticketCard, model, archive, onSelectRepository, global = false, scope, onGoGlobal }: StartColumnInput): SidebarStart {
  const t = useT()
  const colors = useRepoColors()
  const lock = primaryLock(state)
  // A status means a skill is already running: the repositories alone are left to pick.
  const begun = Boolean(metadata?.status)
  const actions: StartAction[] = ACTIONS.map(({ id, ...action }) => ({
    ...action,
    id,
    title: t(`agentInfo.start.${id}.title`),
    description: t(`agentInfo.start.${id}.description`),
    onClick: () => prefillPrompt(agentId, action.command),
  }))
  // A SESSION ABOUT NO TICKET IN PARTICULAR, last: it writes nothing, it drops the ticket
  // slot and the step.
  if (onGoGlobal) {
    actions.push({
      id: 'global',
      icon: Globe,
      tone: 'teal',
      title: t('agentInfo.start.global.title'),
      description: t('agentInfo.start.global.description'),
      onClick: onGoGlobal,
    })
  }
  return {
    subject: {
      sessionLabel: t(global ? 'agentInfo.stage.sessionGlobal' : 'agentInfo.stage.sessionCode'),
      sessionMeta: model,
      archive,
      ticket: global ? undefined : ticketCard.ticket,
      scope: global ? scope : undefined,
      title: ticketCard.title,
      description: metadata?.description ? ticketCard.description : undefined,
      hint: metadata?.description || begun || global ? undefined : t('agentInfo.start.hint'),
    },
    actionsTitle: t('agentInfo.start.title'),
    // The commands all begin on a ticket or an idea: a global session has neither to begin on.
    actions: begun || global ? [] : actions,
    locked: lock ? { title: t(lock) } : undefined,
    repositoriesTitle: t(begun ? 'agentInfo.start.repositories' : 'agentInfo.start.orRepository'),
    repositories: repositories.map((repo) => ({ id: repo.path, name: repo.name, color: colors[repo.name], detail: repo.path.replace(/^\/Users\/[^/]+/, '~') })),
    onSelectRepository,
    emptyLabel: t('agentInfo.noRepositories'),
  }
}
