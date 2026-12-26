const KEY = 'cipherspan-welcome-seen'

/** Whether this browser has shown the introduction. Says nothing about who used it. */
export function hasSeenWelcome(): boolean {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    // Without storage it would come back on every visit, which is worse than not showing it.
    return true
  }
}

export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Nothing depends on it.
  }
}
