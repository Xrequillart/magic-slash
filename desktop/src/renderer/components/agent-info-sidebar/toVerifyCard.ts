import { useCallback, useState } from 'react'
import type { ToVerifyCardProps } from '@ds/desktop'
import { useStore } from '../../store'
import { useT } from '../../i18n'
import { promptBytes } from '../../utils/chatPrompt'
import { runSkill } from './runSkill'
import { primaryLock } from './stageModel'
import { isToVerifyDone, isToVerifyOpen, reportToVerify, toggleToVerify, toVerifyIds, type ToVerifyFold } from './utils'
import type { TerminalMetadata, TerminalState, ToVerifyItem } from '../../../types'

interface ToVerifyCardOptions {
  /** The agent whose list this is. '' when nothing is inspected, which no card ever sees. */
  terminalId: string
  /** `metadata.toVerify`, as the agent last sent it. */
  items: ToVerifyItem[] | undefined
  /** What the agent is doing: a problem is only sent to one that is at its prompt. */
  state: TerminalState | undefined
  /** `useTerminals().updateTerminalMetadata`: the store first, then the main process. */
  updateTerminalMetadata: (id: string, metadata: Partial<TerminalMetadata>) => unknown
}

/** What is being answered on one agent's list, by row id (`toVerifyIds`). In memory only. */
interface Answering {
  open?: string
  reporting?: boolean
  sending?: string
  drafts?: Record<string, string>
}

/**
 * The "to test by you" card, for an implementation agent: what the agent could not verify
 * itself at the end of `/magic:start`. The card is `ToVerifyCard`, and where it sits in the
 * column (under the ticket) is `SidebarAgentCoderInfo`'s.
 *
 * A HOOK AND NOT A COMPONENT, for the reason the ticket and usage cards are hooks: the
 * column renders the card, so what it wants is arguments. `undefined` when there is
 * nothing to test, so the column draws no card at all.
 *
 * AN ANSWER IS WRITTEN TO THE AGENT'S METADATA, which is what makes it survive a restart and
 * reach a second machine. The list is read from the store AT CLICK TIME rather than from
 * the render that drew the row, and the row found again by its id: a re-send from the agent
 * between the two would otherwise write a list that has already been replaced.
 *
 * A PROBLEM IS TYPED INTO THE AGENT (`runSkill`), and only marked once it got there. The main
 * process hands it back to test again when the agent's turn ends (`refreshedToVerify`), which
 * is why it waits for an agent at its prompt: the end of a turn already running would
 * otherwise pass for the answer.
 */
export function useToVerifyCard({
  terminalId,
  items,
  state,
  updateTerminalMetadata,
}: ToVerifyCardOptions): ToVerifyCardProps | undefined {
  const t = useT()
  // PER AGENT: folding one agent's list says nothing about the next one's. In memory only, so
  // a restart goes back to the default: out while something is left to test, folded after.
  const [folds, setFolds] = useState<Record<string, ToVerifyFold | undefined>>({})
  const [answers, setAnswers] = useState<Record<string, Answering | undefined>>({})

  const patch = useCallback((change: (previous: Answering) => Answering) => {
    setAnswers((all) => ({ ...all, [terminalId]: change(all[terminalId] ?? {}) }))
  }, [terminalId])

  const write = useCallback(
    (rowId: string, change: (latest: ToVerifyItem[], index: number) => ToVerifyItem[]) => {
      const latest = useStore.getState().terminals.find((terminal) => terminal.id === terminalId)?.metadata?.toVerify
      if (!latest) return
      const next = change(latest, toVerifyIds(latest).indexOf(rowId))
      if (next === latest) return
      // Finishing or reopening the list starts over from the default, or a list unfolded once
      // finished would stay out the next time its last point is ticked.
      if (isToVerifyDone(next) !== isToVerifyDone(latest)) {
        setFolds((previous) => ({ ...previous, [terminalId]: undefined }))
      }
      void updateTerminalMetadata(terminalId, { toVerify: next })
    },
    [terminalId, updateTerminalMetadata],
  )

  if (!terminalId || !items || items.length === 0) return undefined

  const ids = toVerifyIds(items)
  const { open: openId, reporting = false, sending, drafts = {} } = answers[terminalId] ?? {}
  const openIndex = openId === undefined ? -1 : ids.indexOf(openId)
  const draft = openId === undefined ? '' : drafts[openId] ?? ''
  const done = isToVerifyDone(items)
  const open = isToVerifyOpen(folds[terminalId], done)
  const problems = items.filter((item) => item.problem).length
  const lock = primaryLock(state)

  const send = async (index: number) => {
    const rowId = ids[index]
    const problem = draft.trim()
    if (sending || lock || !problem) return
    patch((previous) => ({ ...previous, sending: rowId }))
    const prompt = t('agentInfo.toVerify.prompt', { point: items[index].text, problem })
    const delivered = await runSkill(terminalId, promptBytes(prompt), t, t('agentInfo.toVerify.fix'))
    if (delivered) write(rowId, (latest, i) => reportToVerify(latest, i, problem))
    patch((previous) => ({
      ...previous,
      sending: undefined,
      // Not sent, the field and its text stay where they are.
      ...(delivered && {
        drafts: { ...previous.drafts, [rowId]: '' },
        ...(previous.open === rowId && { open: undefined, reporting: false }),
      }),
    }))
  }

  return {
    title: t('agentInfo.toVerify.title'),
    helper: t('agentInfo.toVerify.helper'),
    progress: problems > 0
      ? t(problems === 1 ? 'agentInfo.toVerify.problems.one' : 'agentInfo.toVerify.problems.other', { count: problems })
      : t('agentInfo.stage.footer.tally', { checked: items.filter((item) => item.checked).length, total: items.length }),
    items,
    labels: {
      works: t('agentInfo.toVerify.works'),
      broken: t('agentInfo.toVerify.broken'),
      reopen: t('agentInfo.toVerify.reopen'),
      placeholder: t('agentInfo.toVerify.placeholder'),
      cancel: t('common.cancel'),
      send: t('agentInfo.toVerify.send'),
      fixing: t('agentInfo.toVerify.fixing'),
      retest: t('agentInfo.toVerify.retest'),
    },
    openIndex,
    onOpen: (index) => patch((previous) => ({
      ...previous,
      open: previous.open === ids[index] ? undefined : ids[index],
      reporting: false,
    })),
    answer: {
      reporting,
      draft,
      sending: sending !== undefined,
      locked: lock && t(lock),
      onReporting: (next) => patch((previous) => ({ ...previous, reporting: next })),
      onDraft: (text) => patch((previous) => (previous.open === undefined
        ? previous
        : { ...previous, drafts: { ...previous.drafts, [previous.open]: text } })),
      onToggle: (index, checked) => {
        write(ids[index], (latest, i) => toggleToVerify(latest, i, checked))
        // Answered, it folds; taken back, it stays open to be tested.
        if (checked) patch((previous) => ({ ...previous, open: undefined, reporting: false }))
      },
      onSend: (index) => void send(index),
    },
    copyLabels: { copy: t('common.copy'), copied: t('common.copied') },
    collapse: {
      open,
      label: t(open ? 'usage.minimize' : 'usage.expand'),
      onToggle: () => setFolds((previous) => ({ ...previous, [terminalId]: { open: !open, done } })),
    },
  }
}
