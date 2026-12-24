import { useCallback, useEffect, useState } from 'react'
import { showToast } from '../components/Toast'
import { useT } from '../i18n'

/**
 * The running version, and the check for a newer one: the account menu's version line and
 * the left sidebar's version card.
 *
 * `check()` on the updater resolves when the server has answered, so the status read
 * straight after it is the answer rather than what the last check left behind. Three ways
 * it can go, and each gets its own ending:
 *
 *  * an update is there: `UpdateModal`, mounted at the app's root, has held the window with
 *    its splash since the check began. Resolves true, for a caller with something to close.
 *  * there is none: `upToDate`, for the caller to say. Silence was the first version and it
 *    reads as a button that did nothing.
 *  * it failed: a toast, in red.
 */
export function useUpdateCheck() {
  const t = useT()
  const [version, setVersion] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [upToDate, setUpToDate] = useState(false)

  useEffect(() => {
    window.electronAPI.updater.getVersion().then(setVersion).catch(() => undefined)
  }, [])

  const check = useCallback(async (): Promise<boolean> => {
    setChecking(true)
    setUpToDate(false)
    try {
      await window.electronAPI.updater.check()
      const status = await window.electronAPI.updater.getStatus()
      if (status.type === 'available' || status.type === 'downloading' || status.type === 'downloaded') return true
      if (status.type === 'error') showToast(status.message || t('accountMenu.checkUpdatesFailed'), 'error')
      else setUpToDate(true)
    } catch {
      showToast(t('accountMenu.checkUpdatesFailed'), 'error')
    } finally {
      setChecking(false)
    }
    return false
  }, [t])

  const clear = useCallback(() => setUpToDate(false), [])

  return { version, checking, upToDate, check, clear }
}
