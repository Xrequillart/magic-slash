import type { CSSProperties } from 'react'
import { BranchCard, type BranchCardProps } from './BranchCard'
import { ButtonIcon } from './ButtonIcon'
import { Card } from './Card'
import { EditableText, type EditableTextProps } from './EditableText'
import type { HeaderRepoAction } from './HeaderRepoCard'
import { FolderGit2, X } from './icons'
import { Icon } from './Icon'
import { Label, type LabelProps } from './Label'
import { RAISED_PLATE } from './plate'
import { SelectIcon, type SelectIconProps } from './SelectIcon'
import { Status, type StatusProps, type StatusTone } from './Status'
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
   * Where the ticket stands IN ITS TRACKER — "In Progress", "Done" — at the end of the
   * ticket row. Never the workflow status: that is `status`. Absent, no pill (offline, no
   * tracker, or not loaded yet).
   */
  trackerStatus?: TitleAgentCardPill
  /**
   * The ticket, as the badge that opens it — or the invitation to pick one, which is
   * the same badge wearing `quiet`. One prop for both, because the slot is the slot: a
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
  title: Omit<EditableTextProps, 'variant' | 'multiline' | 'as' | 'className'>
  /** What it is for, in a line or two. Under the title, in both forms. */
  description?: Omit<EditableTextProps, 'variant' | 'multiline' | 'as' | 'className'>
  /** Margins. Not the ground, the radius or the padding — those are the card's. */
  className?: string
}

/**
 * The repository's tile: the repository mark (`HeaderRepoCard`'s) on a 15% plate of its own
 * hue. The hue is the caller's and Tailwind never saw it, so it travels as a variable and
 * both colours are mixed from it in literal classes: `Button`'s `tint` move.
 */
function RepoTile({ color }: { color?: string }) {
  const style = color ? ({ '--repo-color': color } as CSSProperties) : undefined
  const tone = color
    ? 'bg-[color:color-mix(in_srgb,var(--repo-color)_15%,transparent)] text-[color:var(--repo-color)]'
    : 'bg-accent/15 text-accent'
  return (
    <span
      aria-hidden="true"
      style={style}
      className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${tone}`}
    >
      <Icon glyph={FolderGit2} size="sm" tone="inherit" />
    </span>
  )
}

function IdentityHeader({
  repo,
  sessionLabel,
  trackerStatus,
  ticket,
  linkedTicket,
  title,
  description,
  className,
}: TitleAgentCardProps & { repo: TitleAgentCardRepo; className: string }) {
  // The name with its first letter capitalised: `magic-slash` reads as `Magic-slash`.
  const name = repo.name.charAt(0).toUpperCase() + repo.name.slice(1)

  return (
    // Edge to edge across the column, on the column's own ground (the chat's), closed by a
    // hairline: a header bar, not a card. Top to bottom: what the agent is (its title and
    // description), the ticket it works on, then where it works (repository and branch).
    <div className={`p-4 flex flex-col gap-3 border-b border-line-subtle ${className}`.trim()}>
      {/* The title and the description sit together, `mt-1` apart as on the four-fact card:
          both fields carry their own `py-1.5`. */}
      <div className="min-w-0">
        {/* The session's kind faces the title, top right. */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex-1 min-w-0">
            <EditableText as="h2" variant="title" {...title} />
          </div>
          {sessionLabel && <Status label={sessionLabel} tone="accent" strength="soft" className="flex-shrink-0" />}
        </div>
        {description && (
          <div className="mt-1">
            <EditableText multiline {...description} />
          </div>
        )}
      </div>

      {linkedTicket ? (
        <TicketCard {...linkedTicket} inline />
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

      {/* Where the agent works, as one card: the repository, its buttons and its branch. The
          inline ticket card's frame (`px-2.5 py-2`, `rounded-lg`, the raised plate), so the two
          line up edge for edge. */}
      <div className={`flex flex-col gap-2 px-2.5 py-2 rounded-lg ${RAISED_PLATE}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <RepoTile color={repo.color} />
          <span className="text-sm font-semibold text-ink truncate min-w-0 flex-1" title={repo.name}>{name}</span>
          {(repo.scripts || repo.editor || repo.remote || repo.remove) && (
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {repo.scripts && <SelectIcon {...repo.scripts} tone="purple" />}
              {repo.editor && (
                <ButtonIcon icon={repo.editor.icon} title={repo.editor.title} onClick={repo.editor.onClick} tone="vscode" />
              )}
              {repo.remote && <ButtonIcon icon={repo.remote.icon} title={repo.remote.title} onClick={repo.remote.onClick} />}
              {repo.remove && (
                <ButtonIcon icon={X} title={repo.remove.title} onClick={repo.remove.onClick} tone="danger" />
              )}
            </div>
          )}
        </div>

        {repo.branch && <BranchCard {...repo.branch} />}
      </div>
    </div>
  )
}

export function TitleAgentCard({
  repo,
  sessionLabel,
  trackerStatus,
  ticket,
  linkedTicket,
  status,
  title,
  description,
  className = '',
}: TitleAgentCardProps) {
  if (repo) {
    return (
      <IdentityHeader
        repo={repo}
        sessionLabel={sessionLabel}
        trackerStatus={trackerStatus}
        ticket={ticket}
        linkedTicket={linkedTicket}
        title={title}
        description={description}
        className={className}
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
