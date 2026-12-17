import { CardHeading } from './CardHeading'
import { ChevronRight, FolderGit2, Sparkles } from './icons'
import { Icon } from './Icon'
import { RepoTile, repoDisplayName } from './RepoTile'
import { RowList } from './RowList'
import { Text } from './Text'
import type { IconComponent } from './types'

/**
 * HOW TO BEGIN, for an agent with no repository yet: the ways to start, each with the command
 * it writes in the prompt, then every repository it can work in. Two bands of the column in
 * one list style, a 32px tile and two lines a row.
 */
export type StartActionTone = 'accent' | 'green' | 'orange' | 'purple' | 'teal'

export interface StartAction {
  /** The row's key. */
  id: string
  /** The command it writes, shown at the end of the row: "/magic:start". None for a way to
   *  begin that writes nothing (turning the session global). */
  command?: string
  icon: IconComponent
  tone: StartActionTone
  title: string
  description: string
  onClick: () => void
}

export interface StartRepository {
  /** The checkout path. */
  id: string
  name: string
  color?: string
  /** Under the name: its folder. */
  detail?: string
}

export interface StartAgentCardProps {
  actionsTitle: string
  /** Empty draws no first band: the agent is already at work on something. */
  actions: StartAction[]
  /** The rows do nothing: Claude Code waits on an answer. `title` says why, on hover. */
  locked?: { title: string }
  repositoriesTitle: string
  /** ALL of them: nothing is folded. */
  repositories: StartRepository[]
  onSelectRepository: (id: string) => void
  /** Said instead of the list when no repository is configured. */
  emptyLabel: string
}

const TONE: Record<StartActionTone, string> = {
  accent: 'bg-accent/15 text-accent',
  green: 'bg-green/15 text-green',
  orange: 'bg-orange/15 text-orange',
  purple: 'bg-purple/15 text-purple',
  teal: 'bg-teal/15 text-teal',
}
const BAND = 'px-4 py-5 flex flex-col gap-4 border-b border-line-subtle'
const ROW = 'w-full flex items-center gap-3 px-3 py-2.5 border-none bg-transparent text-left cursor-pointer transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:bg-ink/10 disabled:opacity-50 disabled:cursor-not-allowed'

function Lines({ title, detail }: { title: string; detail?: string }) {
  return (
    <span className="flex-1 min-w-0 flex flex-col">
      <Text size="sm" weight="bold" className="truncate leading-tight">{title}</Text>
      {detail && <Text size="xs" tone="secondary" className="truncate" title={detail}>{detail}</Text>}
    </span>
  )
}

export function StartAgentCard({ actionsTitle, actions, locked, repositoriesTitle, repositories, onSelectRepository, emptyLabel }: StartAgentCardProps) {
  return (
    <>
      {actions.length > 0 && (
        <section className={BAND}>
          <CardHeading icon={Sparkles} title={actionsTitle} />
          <RowList>
            {actions.map((action) => (
              <li key={action.id}>
                <button type="button" onClick={action.onClick} disabled={Boolean(locked)} title={locked?.title} className={ROW}>
                  <span aria-hidden="true" className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${TONE[action.tone]}`}>
                    <Icon glyph={action.icon} size="lg" tone="inherit" />
                  </span>
                  <Lines title={action.title} detail={action.description} />
                  {action.command && <span className="flex-shrink-0 font-mono text-xs text-text-secondary">{action.command}</span>}
                </button>
              </li>
            ))}
          </RowList>
        </section>
      )}
      <section className={BAND}>
        <CardHeading icon={FolderGit2} title={repositoriesTitle} value={repositories.length > 0 ? String(repositories.length) : undefined} />
        {repositories.length > 0 ? (
          <RowList>
            {repositories.map((repo) => (
              <li key={repo.id}>
                <button type="button" onClick={() => onSelectRepository(repo.id)} className={ROW}>
                  <RepoTile color={repo.color} />
                  <Lines title={repoDisplayName(repo.name)} detail={repo.detail} />
                  <Icon glyph={ChevronRight} size="md" tone="inherit" className="flex-shrink-0 text-icon" />
                </button>
              </li>
            ))}
          </RowList>
        ) : (
          <Text size="sm" tone="secondary">{emptyLabel}</Text>
        )}
      </section>
    </>
  )
}
