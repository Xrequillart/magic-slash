import { useMemo } from 'react'
import { Activity } from '@ds/desktop/icons'
import { useT } from '../../i18n'
import { useStore } from '../../store'
import { useAppUpdate } from '../../store/appUpdate'
import { useSetupHealth } from '../../store/setupHealth'
import { statusPanelModel } from './statusRows'

/**
 * The button that opens the Magic Slash status sheet, as data: the left sidebar's foot draws
 * it, and the title bar while that sidebar is folded away.
 *
 * Its badge (#379) counts the rows the sheet would show in red or orange. `statusPanelModel`
 * decides what counts, so the badge and the sheet cannot disagree. The readings are kept
 * fresh by `TitleBar`, mounted for as long as the window is.
 */
export function useStatusControl() {
  const t = useT()
  const open = useStore((s) => s.statusPanelOpen)
  const setOpen = useStore((s) => s.setStatusPanelOpen)
  const setup = useSetupHealth((s) => s.setup)
  const setupFailed = useSetupHealth((s) => s.setupFailed)
  const mcp = useSetupHealth((s) => s.mcp)
  const gh = useSetupHealth((s) => s.gh)
  const version = useAppUpdate((s) => s.version)
  const status = useAppUpdate((s) => s.status)
  const pending = useAppUpdate((s) => s.pending)
  const issues = useMemo(
    () => statusPanelModel({ setup, setupFailed, mcp, gh, app: { version, status, pending } }).issues,
    [setup, setupFailed, mcp, gh, version, status, pending],
  )

  return {
    open,
    title: t('statusPanel.title'),
    icon: Activity,
    onToggle: () => setOpen(!open),
    // Nothing drawn at zero: the components' rule.
    badge: { count: issues, label: t('statusPanel.badge') },
  }
}
