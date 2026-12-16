import { useCallback, useState } from 'react'
import type { ToVerifyCardProps } from '@ds/desktop'
import { useStore } from '../../store'
import { useT } from '../../i18n'
import { isToVerifyDone, isToVerifyOpen, toggleToVerify, type ToVerifyFold } from './utils'
import type { TerminalMetadata, ToVerifyItem } from '../../../types'

interface ToVerifyCardOptions {
  /** The agent whose list this is. '' when nothing is inspected, which no card ever sees. */
  terminalId: string
  /** `metadata.toVerify`, as the agent last sent it. */
  items: ToVerifyItem[] | undefined
  /** `useTerminals().updateTerminalMetadata`: the store first, then the main process. */
  updateTerminalMetadata: (id: string, metadata: Partial<TerminalMetadata>) => unknown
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
 * A TICK IS WRITTEN TO THE AGENT'S METADATA, which is what makes it survive a restart and
 * reach a second machine. The list is read from the store AT CLICK TIME rather than from
 * the render that drew the box: two quick ticks, or a re-send from the agent between the
 * render and the click, would otherwise write a list that has already been replaced.
 */
export function useToVerifyCard({
  terminalId,
  items,
  updateTerminalMetadata,
}: ToVerifyCardOptions): ToVerifyCardProps | undefined {
  const t = useT()
  // PER AGENT: folding one agent's list says nothing about the next one's. In memory only, so
  // a restart goes back to the default: out while something is left to test, folded after.
  const [folds, setFolds] = useState<Record<string, ToVerifyFold | undefined>>({})

  const onToggle = useCallback(
    (index: number, checked: boolean) => {
      const latest = useStore.getState().terminals.find((terminal) => terminal.id === terminalId)?.metadata?.toVerify
      if (!latest) return
      const next = toggleToVerify(latest, index, checked)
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

  const done = isToVerifyDone(items)
  const open = isToVerifyOpen(folds[terminalId], done)

  return {
    title: t('agentInfo.toVerify.title'),
    helper: t('agentInfo.toVerify.helper'),
    progress: t('agentInfo.stage.footer.tally', {
      checked: items.filter((item) => item.checked).length,
      total: items.length,
    }),
    items,
    copyLabels: { copy: t('common.copy'), copied: t('common.copied') },
    onToggle,
    collapse: {
      open,
      label: t(open ? 'usage.minimize' : 'usage.expand'),
      onToggle: () => setFolds((previous) => ({ ...previous, [terminalId]: { open: !open, done } })),
    },
  }
}
