import { useEffect, useState } from 'react'
import type { TitleAgentCardPill } from '@ds/desktop'
import { useT } from '../../i18n'
import { jiraStatusTone } from '../../pages/Tasks/parts'
import type { TicketHeader } from '../../../types'
import type { TaskSelection } from '../../utils/taskSelection'

interface TicketHeaderInput {
  /** The agent's ticket, placed in a configured repository. Null: nothing to read. */
  taskSelection: TaskSelection | null
  /**
   * The agent's workflow status. NOT shown, only read as a reason to ask again: a skill
   * that moves the workflow usually moves the ticket in its tracker too (`/magic:start` to
   * In Progress, `/magic:done` to Done).
   */
  status: string | undefined
  /** Off while the column is folded away: nothing is read for a card nobody sees. */
  enabled: boolean
}

export interface TicketHeaderView {
  /** Where the ticket stands IN ITS TRACKER, never the workflow status. */
  trackerStatus?: TitleAgentCardPill
  /** The ticket's own title, as its tracker spells it. */
  title?: string
  /** Who it is assigned to. Absent when nobody is, or not read yet. */
  assignee?: string
  /**
   * Whether the TRACKER counts the ticket as finished: a closed GitHub issue, a Jira status
   * in the done category. Read from the state, never from the pill's colour (an open GitHub
   * issue is green too).
   */
  finished?: boolean
  /**
   * Whether the TRACKER shows work started on it: a Jira status out of the "to do" category.
   * GitHub has no such state (an open issue is open), so it is never true there; the assignee
   * is what says the ticket was taken. Read by Prep's checklist (#395), which ticks "taken"
   * only on what it observed.
   */
  started?: boolean
}

/**
 * The agent's linked ticket as its tracker sees it, for the identity header's ticket card
 * (#394): its title, where it stands ("In Progress", "Done") and who it is assigned to.
 *
 * ONE READ OF `tasks:ticketHeader`. Null on every failure (no credential, an unconfigured
 * repository, a deleted ticket, offline): the card then shows the id alone.
 *
 * The previous answer is dropped as soon as the question changes, so a switch to another
 * agent never shows the last agent's ticket for the length of a request.
 */
export function useTicketHeader({ taskSelection, status, enabled }: TicketHeaderInput): TicketHeaderView {
  const t = useT()
  const [header, setHeader] = useState<TicketHeader | null>(null)

  const configKey = taskSelection?.configKey
  const key = !taskSelection
    ? undefined
    : taskSelection.tracker === 'github'
      ? `#${taskSelection.number}`
      : taskSelection.key

  useEffect(() => {
    setHeader(null)
    if (!enabled || !configKey || !key) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return

    let cancelled = false
    window.electronAPI.tasks.ticketHeader(configKey, key)
      .then((read) => {
        if (!cancelled) setHeader(read)
      })
      .catch(() => {
        // Nothing to show, as for every other "no answer".
      })
    return () => { cancelled = true }
  }, [enabled, configKey, key, status])

  if (!header) return {}
  const { state } = header
  const trackerStatus: TitleAgentCardPill | undefined = state.tracker === 'github'
    ? state.state === 'OPEN'
      ? { label: t('tasks.detail.stateOpen'), tone: 'green' }
      : { label: t('tasks.detail.stateClosed'), tone: 'purple' }
    : state.name ? { label: state.name, tone: jiraStatusTone(state.name, state.category) } : undefined
  return {
    trackerStatus,
    title: header.title || undefined,
    assignee: header.assignee,
    finished: state.tracker === 'github' ? state.state === 'CLOSED' : state.category === 'done',
    started: state.tracker === 'jira' && state.category !== 'new',
  }
}
