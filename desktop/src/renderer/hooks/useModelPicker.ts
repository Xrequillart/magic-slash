import { useCallback, useState } from 'react'
import type { ContextAgentModelPicker } from '@ds/desktop'
import type { ClaudeModelOption } from '../../types'
import { useT } from '../i18n'

/** `claude-opus-5-5[1m]` and `claude-opus-5-5` are one model: the suffix is a context size. */
function baseModelId(id: string): string {
  return id.replace(/\[[^\]]*\]$/, '')
}

/**
 * THE MODEL PICKER, for the info column's context card and the discussion's menu: the list
 * `/model` offers, from the same CLI question Settings → Agents asks (`claude:listModels`,
 * kept by main for the life of the app), and a pick submitted to the agent's terminal as
 * `/model <value>` — with the argument, Claude Code switches without opening its dialog.
 * Nothing is held here about which model is in force: the next statusLine reports it.
 */
export function useModelPicker(terminalId: string, modelId: string | undefined): ContextAgentModelPicker {
  const t = useT()
  const [models, setModels] = useState<ClaudeModelOption[] | 'loading' | 'failed' | null>(null)

  const onOpen = useCallback(() => {
    if (Array.isArray(models)) return
    setModels('loading')
    window.electronAPI.config.listClaudeModels()
      .then(setModels)
      .catch(() => setModels('failed'))
  }, [models])

  const onSelect = useCallback((value: string) => {
    // ⌃U first: what stands in the prompt would otherwise be sent with the command after it.
    if (terminalId) void window.electronAPI.terminal.submit(terminalId, `\x15/model ${value}`)
  }, [terminalId])

  const current = modelId ? baseModelId(modelId) : undefined
  const list = Array.isArray(models) ? models : []
  // The FIRST row on that model, and only it: an alias and a full id can both resolve to it.
  const selectedValue = list.find((m) => current && baseModelId(m.resolvedModel ?? m.value) === current)?.value

  return {
    options: list.map((m) => ({ id: m.value, label: m.label, selected: m.value === selectedValue })),
    onOpen,
    onSelect,
    loading: models === 'loading',
    labels: {
      title: t('agentInfo.model.change'),
      loading: t('agentInfo.model.loading'),
      empty: t('agentInfo.model.unavailable'),
    },
  }
}
