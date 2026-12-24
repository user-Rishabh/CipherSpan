import { useSyncExternalStore } from 'react'

import { signOutOfGoogle } from '@/hooks/use-google-drive'
import { ROUTES } from '@/lib/routes'
import { session } from '@/lib/session'

export function useHasSession(): boolean {
  return useSyncExternalStore(session.subscribe, session.isActive)
}

/** Forgets the Google sign-in and everything else in memory. Saved plans stay. */
export function signOut(): void {
  signOutOfGoogle()
  session.end()
  // Loading the page anew also drops the scanned files and folder access.
  window.location.assign(ROUTES.signIn)
}
