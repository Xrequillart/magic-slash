import { useState } from 'react'
import type { Translate } from '../../i18n'
import type { TrayQuestion } from '../../../types'
import { showToast } from '../Toast'

/**
 * Answers the agent's pending question from a button of the column: the plan's Approve / Edit
 * (#395), the review's Post / Post nothing (#347). The index is the option's own place in the
 * question. The token makes a stale click harmless: the main process refuses an answer to a
 * question that is no longer the pending one.
 *
 * `busy` is per agent, and holds every button of the card until the answer is in.
 */
export function useAnswerQuestion(agentId: string, question: TrayQuestion | null, t: Translate) {
  const [answering, setAnswering] = useState<Record<string, boolean>>({})
  const answer = (index: number) => {
    if (!question || answering[agentId]) return
    setAnswering((current) => ({ ...current, [agentId]: true }))
    window.electronAPI.tray.answerQuestion(agentId, question.token, { kind: 'option', index })
      .catch(() => ({ ok: false }))
      .then((result) => {
        if (!result.ok) showToast(t('agentInfo.stage.plan.answerFailed'), 'error')
      })
      .finally(() =>
        setAnswering((current) => {
          const { [agentId]: _done, ...rest } = current
          return rest
        }),
      )
  }
  return { busy: Boolean(answering[agentId]), answer }
}
