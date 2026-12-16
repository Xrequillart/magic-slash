import type { SidebarStart, StartAction, TitleAgentCardProps } from '@ds/desktop'
import { Eye, Lightbulb, ListTodo, RotateCcw } from '@ds/desktop/icons'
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
}

export function useStartColumn({ agentId, metadata, state, repositories, ticketCard, model, archive, onSelectRepository }: StartColumnInput): SidebarStart {
  const t = useT()
  const colors = useRepoColors()
  const lock = primaryLock(state)
  // A status means a skill is already running: the repositories alone are left to pick.
  const begun = Boolean(metadata?.status)
  const actions: StartAction[] = ACTIONS.map(({ id, ...action }) => ({
    ...action,
    title: t(`agentInfo.start.${id}.title`),
    description: t(`agentInfo.start.${id}.description`),
    onClick: () => prefillPrompt(agentId, action.command),
  }))
  return {
    noRepositoryLabel: t('agentInfo.start.noRepository'),
    subject: {
      sessionLabel: t('agentInfo.stage.sessionCode'),
      sessionMeta: model,
      archive,
      ticket: ticketCard.ticket,
      title: ticketCard.title,
      description: metadata?.description ? ticketCard.description : undefined,
      hint: metadata?.description || begun ? undefined : t('agentInfo.start.hint'),
    },
    actionsTitle: t('agentInfo.start.title'),
    actions: begun ? [] : actions,
    locked: lock ? { title: t(lock) } : undefined,
    repositoriesTitle: t(begun ? 'agentInfo.start.repositories' : 'agentInfo.start.orRepository'),
    repositories: repositories.map((repo) => ({ id: repo.path, name: repo.name, color: colors[repo.name], detail: repo.path.replace(/^\/Users\/[^/]+/, '~') })),
    onSelectRepository,
    emptyLabel: t('agentInfo.noRepositories'),
  }
}
