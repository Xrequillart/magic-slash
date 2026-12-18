import { BranchCard, type BranchCardProps } from './BranchCard'
import { ButtonIcon } from './ButtonIcon'
import { Card } from './Card'
import { EditableText, type EditableTextContent } from './EditableText'
import type { HeaderRepoAction } from './HeaderRepoCard'
import { Icon } from './Icon'
import { FolderPlus, X } from './icons'
import { Label, type LabelProps } from './Label'
import { RepoSwitcher, type RepoSwitcherProps } from './RepoSwitcher'
import { RepositoryStatusCard, type RepositoryStanding } from './RepositoryStatusCard'
import { RepoTile, repoDisplayName } from './RepoTile'
import { SelectIcon, type SelectIconProps } from './SelectIcon'
import { Status, type StatusProps, type StatusTone } from './Status'
import { Switch } from './Switch'
import { COLUMN_GROUND, PANEL_BAR_HEIGHT } from './plate'
import { Text } from './Text'
import { TicketCard, type TicketCardProps } from './TicketCard'

/**
 * Who an agent is: the ticket it is on, where that ticket stands, and the two things
 * a person wrote about it.
 *
 * FOUR FACTS IN ONE CARD, in the order a reader needs them. The ticket and the status
 * share the top row because they are the same question asked twice — WHICH piece of
 * work, and HOW FAR — and a reader scanning a column of agents answers both from that
 * row without reading a word. The title and the description are underneath because
 * they are what you read once you have found the agent you wanted.
 *
 * BOTH HALVES OF THE TOP ROW MAY BE ABSENT, and they are absent for different reasons.
 * An agent with no status has not reported one yet; an agent with no ticket has one to
 * be given, which is why the empty slot is still a control — see `quiet` on `Label`.
 * The row survives either way rather than collapsing, because a card whose header
 * appears and disappears reads as two different cards.
 *
 * EVERYTHING ARRIVES AS DATA. The ticket is a `Label`'s props, the status is a
 * `Status`'s, and each field is an `EditableText`'s — so the app decides which tracker
 * a ticket belongs to, which states exist and what the strings say, and this decides
 * only where the four of them sit. The same split every card in this folder makes.
 */
/**
 * THE IDENTITY FORM, which is the right column's fixed header since #394: the repository
 * (the repository mark on its own hue, its name capitalised, the branch chip) with the editor and GitHub
 * buttons and the session's kind, a hairline, then the ticket — its id, its title and where
 * the TRACKER says it stands. `repo` is what switches to it; without it the card is the
 * four-fact card above, unchanged, for the callers that still draw that one.
 *
 * NO WORKFLOW STATUS. The stepper under this header already shows the step: `status` is
 * ignored in this form.
 */

/** The repository an agent works in, as the identity header draws it. */
export interface TitleAgentCardRepo {
  /** The repository's name. */
  name: string
  /** The repository's own hue, any CSS colour. Absent, the tile wears the accent. */
  color?: string
  /** The checked-out branch, as the chip (with its copy control) `RepositoryCard` draws. */
  branch?: BranchCardProps
  /** The branch is not read yet: a placeholder of the chip's size holds its place. */
  branchLoading?: boolean
  /** The scripts menu (run a test, a build, a dev server), `HeaderRepoCard`'s. */
  scripts?: Omit<SelectIconProps, 'size' | 'tone'>
  /** "Open in VS Code". Its mark is the caller's, as on `HeaderRepoCard`. */
  editor?: HeaderRepoAction
  /** "Open on GitHub". */
  remote?: HeaderRepoAction
  /**
   * Detach the repository from the agent: the cross `HeaderRepoCard` ends its row with, last
   * of the controls and red on hover. No icon to pass, for that card's reason.
   */
  remove?: Omit<HeaderRepoAction, 'icon'>
  /**
   * Attach another repository to the agent: a folder-plus button first of the row's controls,
   * where the column's dashed "Add a repository" box used to close the list. No icon to pass.
   */
  add?: Omit<HeaderRepoAction, 'icon'>
  /**
   * Every repository of the agent, behind this one's name: GIVEN, the name opens a menu that
   * changes which one the column shows, and `add` becomes its last row.
   */
  switcher?: Omit<RepoSwitcherProps, 'add' | 'className'>
  /**
   * Where the repository stands, for a session about no ticket. GIVEN, the repository is
   * drawn as a card under the subject (`RepositoryStatusCard`): the branch against origin,
   * what changed, the last commit, Pull and Push. Not pinned, unlike the bar it replaces:
   * with no step under it, there is nothing for a pinned bar to stay above.
   */
  standing?: RepositoryStanding
}

/** A reading on a pill: the tracker's status, the session's kind. */
export interface TitleAgentCardPill {
  label: string
  tone?: StatusTone
}

export interface TitleAgentCardProps {
  /**
   * The repository. GIVEN, the card draws its identity form (see the header); absent, the
   * four-fact card.
   */
  repo?: TitleAgentCardRepo
  /** The kind of session, as a pill at the end of the repository row: "Code session". */
  sessionLabel?: string
  /**
   * A short reading beside the session pill, identity form only, already formatted: the
   * model ("Opus 4.7"). Absent, the pill stands alone.
   */
  sessionMeta?: string
  /** Archives the session: a label at the far end of the session row, identity form only. */
  archive?: { label: string; title: string; onClick: () => void }
  /**
   * Where the ticket stands IN ITS TRACKER — "In Progress", "Done" — at the end of the
   * ticket row. Never the workflow status: that is `status`. Absent, no pill (offline, no
   * tracker, or not loaded yet).
   */
  trackerStatus?: TitleAgentCardPill
  /**
   * The ticket, as the badge that opens it — or the invitation to pick one, which is
   * the same badge wearing `quiet` (the identity form draws that one as a dashed button, where
   * the ticket's card will stand). One prop for both, because the slot is the slot: a
   * card whose header changed shape with the state would be two cards.
   *
   * Absent entirely only where there is no slot at all.
   */
  ticket?: Omit<LabelProps, 'size' | 'truncate'>
  /**
   * Where the work stands, and the picker that moves it. Absent while an agent has
   * reported nothing — which is not the same as a status of "none", and the card says
   * so by drawing nothing rather than an empty pill.
   *
   * ONLY `size` IS THE CARD'S: the row stands at one height. `className` stays the
   * caller's, as it does on the ticket beside it — `Status` already limits it to
   * layout, and taking it away here would leave no way to hang a margin or a marker on
   * the pill. The site's scroll tour rings this one through it.
   *
   * Not drawn in the identity form: the stepper shows the step.
   */
  status?: Omit<StatusProps, 'size'>
  /**
   * The linked ticket as a card (tracker mark and id, its title, its tracker status, its
   * assignee), `TicketCard`'s arguments. Identity form only: GIVEN, it replaces the ticket
   * badge and the tracker pill of the ticket row, and the agent's title stands alone above it.
   */
  linkedTicket?: TicketCardProps
  /** The agent's own name. A heading, and the card's loudest line. */
  title: EditableTextContent
  /** What it is for, in a line or two. Under the title, in both forms. */
  description?: EditableTextContent
  /**
   * WHETHER THE SESSION IS ABOUT A TICKET, as a switch on a line of its own at the foot of the
   * subject: "Global session, no ticket". On, the caller drops the ticket slot and the step;
   * this card only draws the switch. Identity form and the column with no repository.
   */
  scope?: { label: string; checked: boolean; onChange: (next: boolean) => void }
  /**
   * Margins. Not the ground, the radius or the padding — those are the card's. Not read in
   * the identity form, which is laid straight into its column.
   */
  className?: string
}

/** The header's first band: who the agent is, its title at 18px and everything else at 12. Shared with the column of an agent with no repository. */
export function AgentSubject({
  sessionLabel,
  sessionMeta,
  archive,
  trackerStatus,
  ticket,
  linkedTicket,
  title,
  description,
  scope,
  hint,
}: Pick<TitleAgentCardProps, 'sessionLabel' | 'sessionMeta' | 'archive' | 'trackerStatus' | 'ticket' | 'linkedTicket' | 'title' | 'description' | 'scope'> & {
  /** One line under the title, where there is no description yet. */
  hint?: string
}) {
  return (
    // `mb-px`: the row the pinned toolbar's lip covers (see `IdentityHeader`), so it is not the
    // hairline that disappears under it.
    <div className="mb-px p-4 flex flex-col gap-2.5 border-b border-line-subtle">
      {(sessionLabel || sessionMeta || archive) && (
        <div className="flex items-center gap-2 min-w-0">
          {sessionLabel && <Status label={sessionLabel} tone="accent" strength="soft" className="flex-shrink-0" />}
          {sessionMeta && <Text size="xs" tone="secondary" className="truncate">{sessionMeta}</Text>}
          {archive && (
            <span className="ml-auto flex-shrink-0 flex">
              <Label tone="neutral" size="sm" title={archive.title} onClick={archive.onClick}>{archive.label}</Label>
            </span>
          )}
        </div>
      )}
      {/* The title and the description sit together: both fields carry their own `py-1.5`. */}
      <div className="min-w-0">
        <EditableText as="h2" variant="title" {...title} />
        {description && <EditableText multiline {...description} />}
        {hint && <Text size="xs" tone="secondary" className="block px-2">{hint}</Text>}
      </div>
      {linkedTicket ? (
        <TicketCard {...linkedTicket} inline />
      ) : ticket?.quiet ? (
        // No ticket yet: the place its card will take, at the card's own height and radius.
        <button
          type="button"
          title={ticket.title}
          onClick={ticket.onClick}
          className="w-full h-10 flex items-center justify-center gap-2 px-3 rounded-xl border border-dashed border-ink/20 text-text-secondary hover:text-ink hover:border-ink/40 hover:bg-surface transition-colors"
        >
          {ticket.icon && <Icon glyph={ticket.icon} size="sm" tone="inherit" />}
          <Text size="xs" tone="inherit" className="truncate">{ticket.children}</Text>
        </button>
      ) : (
        (ticket || trackerStatus) && (
          <div className="flex items-center gap-2.5 min-w-0">
            {ticket && <Label {...ticket} size="sm" />}
            <span className="flex-1" />
            {trackerStatus && (
              <Status label={trackerStatus.label} tone={trackerStatus.tone ?? 'accent'} strength="soft" />
            )}
          </div>
        )
      )}
      {scope && (
        <label className="flex items-center gap-2.5 min-w-0 px-2 cursor-pointer">
          <Text size="xs" tone="secondary" className="flex-1 min-w-0 truncate">{scope.label}</Text>
          <Switch checked={scope.checked} onChange={scope.onChange} label={scope.label} size="sm" />
        </label>
      )}
    </div>
  )
}

/** The toolbar's box, `PANEL_BAR_HEIGHT` tall, pinned to the top of the column while the cards scroll under it. */
const COLUMN_TOOLBAR =
  `sticky top-0 z-20 flex-shrink-0 flex items-center gap-2 min-w-0 px-4 ${COLUMN_GROUND} border-b border-line-subtle`

/**
 * THE IDENTITY HEADER, subject first (board B1). Two bands:
 *
 * - THE SUBJECT (`AgentSubject`): the session's kind, its model and the way to archive it, the
 *   agent's title and description, and the linked ticket on one line. It scrolls away.
 * - A TOOLBAR: where the agent works (the repository, then its branch with its copy control)
 *   and every tool, to the far edge. It opens what depends on the repository, the cards under
 *   it, and is PINNED to the top of the column once the subject has scrolled past.
 */
function IdentityHeader({
  repo,
  sessionLabel,
  sessionMeta,
  archive,
  trackerStatus,
  ticket,
  linkedTicket,
  title,
  description,
  scope,
}: Omit<TitleAgentCardProps, 'className'> & { repo: TitleAgentCardRepo }) {
  const tools = repo.scripts || repo.editor || repo.remote
  // With the switcher, attaching one more is its menu's last row.
  const add = repo.switcher ? undefined : repo.add
  const membership = add || repo.remove

  return (
    // Edge to edge across the column, on the column's own ground (the chat's), closed by a
    // hairline: a header bar, not a card. `contents`, so that the toolbar is pinned within the
    // COLUMN: within a box of its own it would scroll away with the subject.
    <div className="contents">
      <AgentSubject
        sessionLabel={sessionLabel}
        sessionMeta={sessionMeta}
        archive={archive}
        trackerStatus={trackerStatus}
        ticket={ticket}
        linkedTicket={linkedTicket}
        title={title}
        description={description}
        scope={scope}
      />
      {repo.standing ? (
        <RepositoryStatusCard repo={repo} standing={repo.standing} />
      ) : (
      <div data-column-toolbar="" className={COLUMN_TOOLBAR} style={{ height: PANEL_BAR_HEIGHT }}>
        {/* A LIP of one pixel above the bar, on its ground: the compositor can land a pinned
            box half a pixel low, and the cards scrolling under it showed through the slit. */}
        <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 -top-px h-px ${COLUMN_GROUND}`} />
        {repo.switcher ? (
          <RepoSwitcher {...repo.switcher} add={repo.add} className="max-w-[40%]" />
        ) : (
          <>
            <RepoTile color={repo.color} />
            <span className="text-sm font-semibold text-ink truncate flex-shrink-0 max-w-[40%]" title={repo.name}>{repoDisplayName(repo.name)}</span>
          </>
        )}
        {repo.branch && <BranchCard {...repo.branch} className="flex-1 min-w-0" />}
        {!repo.branch && repo.branchLoading && (
          /* The chip's own 32px and ground, pulsing: the row does not jump when the branch
             lands. */
          <span aria-hidden="true" className="flex-1 min-w-0 h-8 rounded-xl bg-ink/5 animate-pulse" />
        )}
        {!repo.branch && !repo.branchLoading && <span className="flex-1" />}
        {(tools || membership) && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {repo.scripts && <SelectIcon {...repo.scripts} tone="purple" size="lg" />}
            {repo.editor && (
              <ButtonIcon icon={repo.editor.icon} title={repo.editor.title} onClick={repo.editor.onClick} tone="vscode" size="lg" />
            )}
            {repo.remote && <ButtonIcon icon={repo.remote.icon} title={repo.remote.title} onClick={repo.remote.onClick} size="lg" />}
            {add && <ButtonIcon icon={FolderPlus} title={add.title} onClick={add.onClick} size="lg" />}
            {repo.remove && (
              <ButtonIcon icon={X} title={repo.remove.title} onClick={repo.remove.onClick} tone="danger" size="lg" />
            )}
          </div>
        )}
      </div>
      )}
    </div>
  )
}

export function TitleAgentCard({
  repo,
  sessionLabel,
  sessionMeta,
  archive,
  trackerStatus,
  ticket,
  linkedTicket,
  status,
  title,
  description,
  scope,
  className = '',
}: TitleAgentCardProps) {
  if (repo) {
    return (
      <IdentityHeader
        repo={repo}
        sessionLabel={sessionLabel}
        sessionMeta={sessionMeta}
        archive={archive}
        trackerStatus={trackerStatus}
        ticket={ticket}
        linkedTicket={linkedTicket}
        title={title}
        description={description}
        scope={scope}
      />
    )
  }

  return (
    <Card ground="raised" className={className}>
      <div className="flex items-center justify-between mb-3 gap-2">
        {ticket ? <Label {...ticket} size="sm" /> : <span />}
        {status && <Status {...status} />}
      </div>

      <EditableText as="h2" variant="title" {...title} />

      {/* `mt-1` and not the `mt-3` this was: both fields carry `py-1.5` of their own, so
          12px of margin sat on top of 12px of padding and pushed a description away from
          the title it belongs to. 4px keeps the two hover grounds from touching while
          still reading as one block. */}
      {description && (
        <div className="mt-1">
          <EditableText multiline {...description} />
        </div>
      )}
    </Card>
  )
}
