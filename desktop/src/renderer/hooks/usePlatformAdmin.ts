import { useEffect } from 'react'
import { useStore } from '../store'
import { useAuth } from './useAuth'

/**
 * Whether the signed-in account runs the platform, asked once per account and kept in the
 * store for the sidebar and the page tabs. Mounted once, by `App`.
 *
 * It only decides what is SHOWN: the database checks every back-office call on its own.
 */
export function usePlatformAdmin(): void {
  const { status } = useAuth()
  const account = status.loggedIn ? status.user?.id ?? '' : null
  const setPlatformAdmin = useStore((s) => s.setPlatformAdmin)

  useEffect(() => {
    // Off before asking: an account change must not leave the last one's entry on screen.
    setPlatformAdmin(false)
    if (account === null) return
    let cancelled = false
    window.electronAPI.admin.isPlatformAdmin()
      .then((admin) => { if (!cancelled) setPlatformAdmin(admin) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [account, setPlatformAdmin])
}
