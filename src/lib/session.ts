import { ObservableState } from '@/core/observable-state'

const STORAGE_KEY = 'cipherspan-session'

/**
 * Remembers in this tab that the user has passed the sign-in page, so a reload does
 * not send them back to it. This is navigation, not access control: CipherSpan has
 * no accounts of its own, and the Google sign-in lives only in `GoogleAuth`.
 */
function read(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === 'active'
  } catch {
    // Storage can be blocked. The session then lasts until the page is reloaded.
    return false
  }
}

function write(isActive: boolean): void {
  try {
    if (isActive) sessionStorage.setItem(STORAGE_KEY, 'active')
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // See above.
  }
}

const state = new ObservableState<boolean>(read())

export const session = {
  isActive: state.get,
  subscribe: state.subscribe,
  start: (): void => {
    write(true)
    state.set(true)
  },
  end: (): void => {
    write(false)
    state.set(false)
  },
}
