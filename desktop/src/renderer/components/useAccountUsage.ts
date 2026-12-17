import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import type { MenuUsage, UsageLimit } from '@ds/desktop'
import { LIMIT_THRESHOLDS, formatReset } from './agent-info-sidebar/LimitGauge'
import { latestUsage } from './usage/latestUsage'
import { useT } from '../i18n'
import type { ClaudeAccount } from '../../types'

/**
 * The Claude account's gauges, in the account menu: the limits every agent reports alike,
 * read off the latest one that carries them (`latestUsage`, the settings tab's and the
 * status panel's own pick).
 *
 * `enabled` is the reader's switch (Settings, Claude Code). `visible` is the menu being
 * down: the 30s tick that keeps the countdowns fresh runs only then.
 */
export function useAccountUsage({ enabled, visible }: { enabled: boolean; visible: boolean }): MenuUsage | undefined {
  const terminals = useStore((s) => s.terminals)
  const t = useT()

  // Account rate limits are account-global (identical across agents); take the
  // most recently reported usage that actually carries plan limits. `latestUsage` is
  // the one pick the settings tab and the status panel make too (#381).
  const accountUsage = useMemo(() => latestUsage(terminals), [terminals])

  const [account, setAccount] = useState<ClaudeAccount | null>(null)
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    window.electronAPI.usage.getAccount().then((a) => { if (!cancelled) setAccount(a) })
    return () => { cancelled = true }
  }, [enabled])

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled || !visible) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [enabled, visible])

  if (!enabled) return undefined

  const accountLabel = account?.displayName ?? account?.emailAddress ?? t('usage.claudeAccount')

  // Formatted here rather than in the component: a countdown needs a translator and a
  // clock, and `now` ticks every 30s so the strings stay honest.
  const limits: UsageLimit[] = []
  if (typeof accountUsage?.fiveHourPercent === 'number') {
    limits.push({
      id: 'session',
      label: t('usage.session'),
      shortLabel: t('usage.sessionShort'),
      percent: accountUsage.fiveHourPercent,
      reset: typeof accountUsage.fiveHourResetsAt === 'number'
        ? formatReset(accountUsage.fiveHourResetsAt, now, t)
        : undefined,
    })
  }
  if (typeof accountUsage?.sevenDayPercent === 'number') {
    limits.push({
      id: 'weekly',
      label: t('usage.weekly'),
      shortLabel: t('usage.weeklyShort'),
      percent: accountUsage.sevenDayPercent,
      reset: typeof accountUsage.sevenDayResetsAt === 'number'
        ? formatReset(accountUsage.sevenDayResetsAt, now, t)
        : undefined,
    })
  }

  return { account: accountLabel, title: t('accountMenu.usage'), limits, thresholds: LIMIT_THRESHOLDS, emptyHint: t('usage.noDataHint') }
}
