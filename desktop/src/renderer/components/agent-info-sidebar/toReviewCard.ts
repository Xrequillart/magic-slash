import { useCallback, useState } from 'react'
import type { ToReviewCardProps } from '@ds/desktop'
import { useStore } from '../../store'
import { useT } from '../../i18n'
import { promptBytes } from '../../utils/chatPrompt'
import { runSkill } from './runSkill'
import { primaryLock } from './stageModel'
import { isToVerifyOpen, listRowIds, type ToVerifyFold } from './utils'
import type { ChangedFile, TerminalMetadata, TerminalState, ToReviewItem } from '../../../types'

interface ToReviewCardOptions {
  /** The agent whose list this is. '' when nothing is inspected, which no card ever sees. */
  terminalId: string
  /** `metadata.toReview`, as the agent last sent it. */
  items: ToReviewItem[] | undefined
  state: TerminalState | undefined
  /** The uncommitted files of a worktree, so that a file still changed opens with its diff. */
  changedFiles: (repoPath: string) => ChangedFile[] | undefined
  updateTerminalMetadata: (id: string, metadata: Partial<TerminalMetadata>) => unknown
}

/** What is open and being written on one agent's list, by row id. In memory only. */
interface Reading {
  /** Absent: the first row not seen yet. `null`: none, the user shut it. */
  open?: string | null
  talking?: boolean
  sending?: boolean
  drafts?: Record<string, string>
}

/**
 * The "to read before the PR" card: the choices the agent made on its own and what it knows to
 * be fragile. Built as `useToVerifyCard` is, and for the same reasons: a hook whose result the
 * column draws, `seen` in the agent's metadata, the list read again at click time.
 *
 * THE FIRST ROW NOT SEEN IS THE OPEN ONE, so « Seen » walks down the list by itself.
 */
export function useToReviewCard({ terminalId, items, state, changedFiles, updateTerminalMetadata }: ToReviewCardOptions): ToReviewCardProps | undefined {
  const t = useT()
  const setSelectedFile = useStore((s) => s.setSelectedFile)
  const [folds, setFolds] = useState<Record<string, ToVerifyFold | undefined>>({})
  const [readings, setReadings] = useState<Record<string, Reading | undefined>>({})

  const patch = useCallback((change: (previous: Reading) => Reading) => {
    setReadings((all) => ({ ...all, [terminalId]: change(all[terminalId] ?? {}) }))
  }, [terminalId])

  if (!terminalId || !items || items.length === 0) return undefined

  const ids = listRowIds(items)
  const { open: openId, talking = false, sending = false, drafts = {} } = readings[terminalId] ?? {}
  const openIndex = openId === undefined ? items.findIndex((item) => !item.seen) : openId === null ? -1 : ids.indexOf(openId)
  const draft = drafts[ids[openIndex]] ?? ''
  const seenCount = items.filter((item) => item.seen).length
  const done = seenCount === items.length
  const open = isToVerifyOpen(folds[terminalId], done)
  // Only a question on screen holds a message back: a Return would answer it. While Claude
  // works, its own queue takes the message.
  const lock = state === 'waiting' ? primaryLock(state) : undefined

  const markSeen = (index: number, seen: boolean) => {
    const latest = useStore.getState().terminals.find((terminal) => terminal.id === terminalId)?.metadata?.toReview
    const at = latest ? listRowIds(latest).indexOf(ids[index]) : -1
    if (!latest || at < 0) return
    void updateTerminalMetadata(terminalId, { toReview: latest.map((item, i) => (i === at ? { ...item, seen } : item)) })
    // Seen, the next one opens; put back, it is the one being read.
    patch((previous) => ({ ...previous, open: seen ? undefined : ids[index], talking: false }))
  }

  const send = async (index: number) => {
    const message = draft.trim()
    if (sending || lock || !message) return
    const { text, file, line } = items[index]
    const rowId = ids[index]
    const point = file ? `${text} (${file}${line ? `:${line}` : ''})` : text
    patch((previous) => ({ ...previous, sending: true }))
    const prompt = t('agentInfo.toReview.prompt', { point, message })
    const delivered = await runSkill(terminalId, promptBytes(prompt), t, t('agentInfo.toReview.message'))
    // Not sent, the field and its text stay where they are.
    patch((previous) => ({
      ...previous,
      sending: false,
      ...(delivered && { talking: false, drafts: { ...previous.drafts, [rowId]: '' } }),
    }))
  }

  return {
    title: t('agentInfo.toReview.title'),
    progress: seenCount > 0
      ? t('agentInfo.stage.footer.tally', { checked: seenCount, total: items.length })
      : String(items.length),
    items: items.map(({ text, kind, why, code, file, line, seen }) => ({
      text, kind, why, code, seen,
      file: file ? { path: file, label: `${file.split('/').pop()}${line ? `:${line}` : ''}` } : undefined,
    })),
    labels: {
      fragile: t('agentInfo.toReview.fragile'),
      choice: t('agentInfo.toReview.choice'),
      viewCode: t('agentInfo.toReview.viewCode'),
      talk: t('agentInfo.toReview.talk'),
      seen: t('agentInfo.toReview.seen'),
      unsee: t('agentInfo.toReview.unsee'),
      placeholder: t('agentInfo.toReview.placeholder'),
      cancel: t('common.cancel'),
      send: t('agentInfo.toVerify.send'),
    },
    openIndex,
    onOpen: (index) => patch((previous) => ({ ...previous, open: index === openIndex ? null : ids[index], talking: false })),
    actions: {
      onSeen: markSeen,
      onViewCode: (index) => {
        const { source, file, line } = items[index]
        if (!source || !file) return
        const status = changedFiles(source)?.find((changed) => changed.path === file)?.status ?? ''
        setSelectedFile({ repoPath: source, path: file, status, line })
      },
      talking,
      draft,
      // The row is named: left to « the first not seen », it could move under the field.
      onTalking: (next) => patch((previous) => ({ ...previous, open: ids[openIndex], talking: next })),
      onDraft: (text) => patch((previous) => ({ ...previous, drafts: { ...previous.drafts, [ids[openIndex]]: text } })),
      onSend: (index) => void send(index),
      sending,
      locked: lock && t(lock),
    },
    collapse: {
      open,
      label: t(open ? 'usage.minimize' : 'usage.expand'),
      onToggle: () => setFolds((previous) => ({ ...previous, [terminalId]: { open: !open, done } })),
    },
  }
}
