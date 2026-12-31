'use client'

import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { postAcceptUrl } from './inviteLink'
import { getSupabase } from './supabase'

/**
 * Where the guard sends people. Defined in `./routes` — a module with no
 * imports — so the showcase pages can link to the login page without pulling this
 * file's Supabase client into their bundle. Re-exported here because the guard below,
 * and everything that already imports them, reads better naming one module.
 */
import { LOGIN_PATH } from './routes'

export { LOGIN_PATH }

/**
 * Tracks the current Supabase auth session in the browser. `loading` is true
 * until the initial session read resolves, so pages can avoid redirect flicker.
 */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = getSupabase()
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  return { session, loading }
}

/**
 * Off to the download page: the account has no page of its own on the web. A full page
 * load, because the login form is on the app host and that page is on the public one.
 */
export function leaveSignedIn(): void {
  window.location.replace(postAcceptUrl(window.location.origin))
}

/**
 * Guard for the login page: already signed in, off to the download page. `pending` stays true
 * until the session is known AND through the redirect, so the form never flashes at
 * somebody who is already in.
 */
export function useRequireGuest() {
  const { session, loading } = useSession()
  const signedIn = !loading && session !== null

  useEffect(() => {
    if (signedIn) leaveSignedIn()
  }, [signedIn])

  return { pending: loading || signedIn }
}

/** Ends the session of THIS browser. The desktop app and other devices keep theirs. */
export async function signOut(): Promise<void> {
  await getSupabase().auth.signOut({ scope: 'local' })
}
