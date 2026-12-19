import { useMemo } from 'react'
import { PlanTable, type PlanTableRow, type StatusTone } from '@ds/desktop'
import type { PlanCard } from '../../utils/planRows'
import { planLabel, planRecency } from '../../utils/planRows'
import { useRepoColors } from '../../components/agent-info-sidebar/RepoMark'
import { formatTimestamp } from '../../components/agent-info-sidebar/utils'
import { useStore } from '../../store'
import { configKeyForRepoId } from '../../utils/projectColors'
import { useT, type MessageKey, type Translate } from '../../i18n'

/**
 * THE WIRING, and that is all that is left here.
 *
 * The drawing is `@ds/desktop/PlanTable.tsx`: the header, the columns, the hover and the
 * focus ring. What could not go is everything in this file: the store, the translator,
 * the plural rule for the counts, the relative date, and the resolution from a plan's
 * cloud repository id to the local key its colour is filed under. A design system has no
 * dictionary and no store, so all of it arrives at the table as data.
 */

/** "no ticket" / "1 ticket" / "7 tickets". */
function ticketCountLabel(count: number, t: Translate): string {
  if (count === 0) return t('plans.tickets.none')
  return t(count === 1 ? 'plans.tickets.one' : 'plans.tickets.other', { count })
}

/**
 * "1 comment" / "7 comments", and NOTHING for a plan nobody has written on.
 *
 * The asymmetry with the tickets beside it is deliberate. "No ticket" is a fact about the
 * plan — it was never broken down — and a row states it. A plan with no comments is the
 * ordinary case, and a chip saying so on every row of the list would be a column of
 * "0 comment" that no reader is served by.
 */
function commentCountLabel(count: number, t: Translate): string | undefined {
  if (count === 0) return undefined
  return t(count === 1 ? 'plans.comments.one' : 'plans.comments.other', { count })
}

/**
 * How the two statuses read: a plate and a word.
 *
 * Exported because the DETAIL page draws the same status at the top of the plan it was
 * opened from, and a row and its page disagreeing about one state is the exact drift one
 * table exists to prevent.
 *
 * The colour is the webapp's: `green` once the tickets exist, `yellow` while the spec is
 * still being written, so a session reads the same on both surfaces.
 */
export const STATUS_LOOK = {
  planned: { tone: 'green', labelKey: 'plans.status.planned' },
  planning: { tone: 'yellow', labelKey: 'plans.status.planning' },
  in_progress: { tone: 'purple', labelKey: 'plans.status.inProgress' },
  done: { tone: 'blue', labelKey: 'plans.status.done' },
  abandoned: { tone: 'red', labelKey: 'plans.status.abandoned' },
} as const satisfies Record<PlanCard['status'], { tone: StatusTone; labelKey: MessageKey }>

export function PlanList({
  cards,
  now,
  truncated,
  onSelect,
  loading = false,
}: {
  cards: PlanCard[]
  /** The overview is still being read: the table's header over placeholder lines. */
  loading?: boolean
  now: number
  /** The read came back at its cap: said as the table's last line. */
  truncated: boolean
  onSelect: (card: PlanCard) => void
}) {
  const t = useT()
  const repositories = useStore((s) => s.config?.repositories)
  const colors = useRepoColors()

  const rows = useMemo(
    () =>
      cards.map((card): PlanTableRow => {
        const { tone, labelKey } = STATUS_LOOK[card.status]
        /**
         * The repository's COLOUR IDENTITY, which is not its name: names are unique only
         * within one organization, so the cloud `repoId` (a uuid) is resolved to the local
         * key that records it. Undefined for a repository never cloned here, which draws
         * the neutral plate.
         */
        const colorKey = configKeyForRepoId(card.repoId, repositories)
        // WHEN THE PLAN WAS STARTED, the key the list is ordered by, so the column runs in
        // order. 0 is a timestamp no Date could parse, which would otherwise read "NaNy ago".
        const when = planRecency(card)
        return {
          id: card.id,
          number: card.number,
          title: planLabel(card),
          idea: card.idea || undefined,
          status: { label: t(labelKey), tone },
          when: when > 0 ? t('relative.ago', { time: formatTimestamp(when, now, t) }) : undefined,
          repository: { label: card.repoName ?? t('plans.noRepo'), color: colorKey ? colors[colorKey] : undefined },
          author: { name: card.author, avatarUrl: card.avatarUrl },
          tickets: { count: card.ticketCount, label: ticketCountLabel(card.ticketCount, t) },
          comments: card.commentCount > 0
            ? { count: card.commentCount, label: commentCountLabel(card.commentCount, t) ?? '' }
            : undefined,
          // Only on a TEAM repository: on a personal one every plan is its author's alone.
          personal: card.orgId && card.editPolicy === 'personal' ? t('plans.access.personal') : undefined,
        }
      }),
    [cards, now, t, repositories, colors],
  )

  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards])

  return (
    <PlanTable
      columns={{
        plan: t('plans.column.plan'),
        repository: t('plans.column.repository'),
        author: t('plans.column.author'),
        activity: t('plans.column.activity'),
        status: t('plans.column.status'),
        when: t('plans.column.when'),
      }}
      rows={rows}
      onSelect={(id) => {
        const card = byId.get(id)
        if (card) onSelect(card)
      }}
      note={truncated ? t('plans.truncated') : undefined}
      loading={loading}
    />
  )
}
