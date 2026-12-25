import { useSyncExternalStore } from 'react'

import { getOwner, subscribeToOwner, type Owner } from '@/lib/owner'

/** Who is using the app. Null until someone signs in or goes on without an account. */
export function useOwner(): Owner | null {
  return useSyncExternalStore(subscribeToOwner, getOwner)
}

export function useHasSession(): boolean {
  return useOwner() !== null
}
