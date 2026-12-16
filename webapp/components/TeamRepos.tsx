'use client'

import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, FolderGit2 } from 'lucide-react'
import type { TeamOverview } from '@/lib/team'
import { buildTeamRows, type RepoScope, type TeamAgent, type TeamRepoRow } from '@/lib/teamRows'
import { Badge, Card, SectionHeader, type BadgeTone } from '@/components/ui'
import type { MessageKey, Translate } from '@/lib/i18n'
import { useT } from '@/lib/i18n/useLanguage'
import { SkillStats } from '@/components/SkillStats'
import { TabStrip } from '@/components/TabStrip'
import { TabSweep } from '@/components/TabSweep'

/**
 * Workflow status → badge tone. Mirrors STATUS_CONFIG in the desktop's Team page
 * (renderer/pages/Dashboard/parts.tsx); an unrecognized status falls through to a
 * neutral pill rather than disappearing.
 */
const STATUS_TONES: Record<string, BadgeTone> = {
  'in progress': 'accent',
  committed: 'yellow',
  'ready for PR': 'neutral',
  'PR created': 'accent',
  // The desktop gives this its own teal; the six tones here have no equivalent, and
  // green is the honest read of a passing pipeline.
  'CI green': 'green',
  'in review': 'purple',
  'changes requested': 'red',
  'Review addressed': 'green',
  'PR merged': 'green',
  done: 'green',
  // A colleague's PR being read: that PR is its author's, so neither is a live PR here.
  reviewing: 'accent',
  reviewed: 'green',
}

/**
 * The same statuses, named for display. The STORED value is the English phrase — the
 * desktop writes it into `agents.status` — so it doubles as the lookup key here, and
 * a status this build has never heard of is printed verbatim rather than dropped.
 */
const STATUS_LABELS: Record<string, MessageKey> = {
  'in progress': 'team.status.inProgress',
  committed: 'team.status.committed',
  'ready for PR': 'team.status.readyForPR',
  'PR created': 'team.status.prCreated',
  'CI green': 'team.status.ciGreen',
  'in review': 'team.status.inReview',
  'changes requested': 'team.status.changesRequested',
  'Review addressed': 'team.status.reviewAddressed',
  'PR merged': 'team.status.prMerged',
  done: 'team.status.done',
  reviewing: 'team.status.reviewing',
  reviewed: 'team.status.reviewed',
}

/**
 * "no agent" / "1 agent" / "3 agents". One catalogue entry per form rather than an
 * `s` appended to a count: the plural rule is the translation's business, not this
 * function's.
 */
function agentCountLabel(count: number, t: Translate): string {
  if (count === 0) return t('team.agents.none')
  return count === 1 ? t('team.agents.one') : t('team.agents.many', { count })
}

function AgentRow({ agent, email }: { agent: TeamAgent; email?: string }) {
  const { t } = useT()
  return (
    <div className="flex items-center gap-3 border-t border-black/5 py-2.5 pl-11 pr-4">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-ink">{agent.label}</p>
        <p className="truncate text-xs text-muted">
          {email ?? agent.ownerId ?? t('team.unassigned')}
        </p>
      </div>
      {agent.ticketId && (
        <span className="shrink-0 rounded bg-accent/10 px-2 py-0.5 text-[11px] text-accent">{agent.ticketId}</span>
      )}
      {agent.status && (
        <Badge tone={STATUS_TONES[agent.status] ?? 'neutral'}>
          {STATUS_LABELS[agent.status] ? t(STATUS_LABELS[agent.status]) : agent.status}
        </Badge>
      )}
      {agent.prUrl && (
        <a
          href={agent.prUrl}
          target="_blank"
          rel="noreferrer"
          title={t('team.openPr')}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-black/10 px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-black/[0.03] hover:text-ink"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>{t('team.viewPr')}</span>
        </a>
      )}
    </div>
  )
}

function RepoCard({
  row,
  emailByOwner,
}: {
  row: TeamRepoRow
  emailByOwner: Record<string, string>
}) {
  const { t } = useT()
  const [expanded, setExpanded] = useState(false)
  const hasAgents = row.agents.length > 0
  const Chevron = expanded ? ChevronDown : ChevronRight

  return (
    <Card className="overflow-hidden">
      <button
        onClick={() => setExpanded((v) => !v)}
        disabled={!hasAgents}
        className={`flex w-full items-center gap-3 px-4 py-3.5 text-left ${
          hasAgents ? 'transition-colors hover:bg-black/[0.02]' : 'cursor-default'
        }`}
      >
        <Chevron className={`h-4 w-4 shrink-0 text-muted ${hasAgents ? '' : 'opacity-0'}`} />
        {/* Same repository tile as the organization list and the repository page:
            the row's color tints the icon rather than standing alone as a dot.
            `row.color` always resolves — buildTeamRows falls back to the palette —
            so there is no colorless branch to handle here. */}
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${row.color}1f`, color: row.color }}
        >
          <FolderGit2 className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{row.name}</span>
        <span className="shrink-0 text-xs text-muted">{agentCountLabel(row.agents.length, t)}</span>
        {row.prCount > 0 && <Badge tone="purple">{t('team.onPr', { count: row.prCount })}</Badge>}
      </button>
      {expanded &&
        row.agents.map((agent) => (
          <AgentRow key={agent.id} agent={agent} email={agent.ownerId ? emailByOwner[agent.ownerId] : undefined} />
        ))}
    </Card>
  )
}

/**
 * Who is working on what, per repository — one tab per organization, plus a
 * personal one. The web counterpart of the desktop app's Team page, reading the
 * same rows. Switching tabs is a view change and nothing else: there is no
 * active organization to set.
 */
export function TeamRepos({ overview }: { overview: TeamOverview | null }) {
  const { t } = useT()
  const [scope, setScope] = useState<RepoScope | undefined>(undefined)

  const tabs = useMemo(() => {
    if (!overview) return []
    const list: { scope: RepoScope; label: string }[] = overview.orgs.map((o) => ({
      scope: o.id,
      label: o.name,
    }))
    // Only offer the personal tab when there is something in it.
    const hasPersonal =
      overview.repos.some((r) => !r.orgId) || overview.agents.some((a) => !a.orgId)
    if (hasPersonal) list.push({ scope: null, label: t('team.personal') })
    return list
  }, [overview, t])

  // Default to the first tab with agents in it, so a busy org is not hidden
  // behind a click just because it sorts second.
  const activeScope: RepoScope | undefined = useMemo(() => {
    if (scope !== undefined && tabs.some((t) => t.scope === scope)) return scope
    const busy = tabs.find((t) => overview?.agents.some((a) => (a.orgId ?? null) === t.scope))
    return busy?.scope ?? tabs[0]?.scope
  }, [scope, tabs, overview])

  const { rows, unmatched } = useMemo(() => {
    if (!overview || activeScope === undefined) return { rows: [], unmatched: 0 }
    return buildTeamRows(overview.agents, overview.repos, overview.localFolders, activeScope)
  }, [overview, activeScope])

  if (!overview) {
    return (
      <>
        <SectionHeader icon={FolderGit2} title={t('team.repositories')} />
        <Card className="p-8 text-center text-sm text-muted">{t('common.loading')}</Card>
      </>
    )
  }

  const totalAgents = rows.reduce((n, r) => n + r.agents.length, 0)
  const totalPr = rows.reduce((n, r) => n + r.prCount, 0)

  return (
    <>
      {/* The tabs sit ABOVE both sections: they scope the skill stats as well as
          the repository list, so they can no longer sit under the one section
          they happened to precede.

          `TabStrip`, the app's one control for "pick a tab", rather than a
          second, smaller-looking one here. `null` is a
          legitimate scope (the personal tab) and cannot be a React key or a callback
          argument, so 'personal' stands in for it on the way through TabStrip and is
          resolved back to the scope on the way out. */}
      {tabs.length > 1 && (
        <div className="mb-4">
          <TabStrip
            ariaLabel={t('team.repositories')}
            items={tabs.map((tab) => ({ key: tab.scope ?? 'personal', label: tab.label }))}
            activeKey={activeScope === undefined ? undefined : (activeScope ?? 'personal')}
            onSelect={(key) => setScope(key === 'personal' ? null : key)}
          />
        </div>
      )}

      {/* Everything the tab scopes, in one wrapper so switching tab travels the way the
          strip does: a tab further right arrives from the right. Not keyed on the scope —
          keying would remount SkillStats and make it refetch what it already has for a
          tab you are coming back to. */}
      <TabSweep
        tabKey={activeScope === undefined ? undefined : (activeScope ?? 'personal')}
        order={tabs.map((tab) => tab.scope ?? 'personal')}
      >

      {/* What this tab RUNS, before what it HAS. Every count below says how much work
          is in flight; this one says whether the cycle is being used at all.
          `activeScope` is passed WHOLE rather than coerced: null is the personal tab
          and undefined is "no tab resolved yet", and the two must not collapse. */}
      <SkillStats scope={activeScope} />

      <SectionHeader
        icon={FolderGit2}
        title={t('team.repositories')}
        action={
          rows.length > 0 ? (
            <span className="text-xs text-muted">
              {agentCountLabel(totalAgents, t)} · {t('team.onPr', { count: totalPr })}
            </span>
          ) : undefined
        }
      />

      {rows.length === 0 ? (
        <Card className="p-8 text-center">
          <FolderGit2 className="mx-auto mb-3 h-8 w-8 text-black/15" />
          {/* An empty tab is a different situation from having no repo at all,
              and only the latter deserves the "go share one" nudge. */}
          <p className="text-sm text-muted">
            {tabs.length > 1 ? t('team.emptyScope') : t('team.empty')}
          </p>
          {tabs.length <= 1 && <p className="mt-1 text-xs text-muted">{t('team.emptyHint')}</p>}
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((row) => (
            <RepoCard key={row.id} row={row} emailByOwner={overview.emailByOwner} />
          ))}
        </div>
      )}

      {unmatched > 0 && (
        <p className="mt-3 text-xs text-muted">
          {unmatched === 1
            ? t('team.unmatched.one')
            : t('team.unmatched.many', { count: unmatched })}
        </p>
      )}

      </TabSweep>
    </>
  )
}
