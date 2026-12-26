import { ObservableState } from '@/core/observable-state'

/**
 * Whose data the app is working with. Everything that is saved belongs to exactly one owner.
 *
 * A Google owner comes only from the account ID that Google returned for the token of this
 * page. It is never read from storage, an address or any other place a page or a user could
 * write to, so it is gone after a reload and the user signs in again.
 *
 * A guest has no account. A random ID stands for this tab, so that nobody else who uses the
 * browser without an account gets to see the records.
 */
export type Owner =
  | { kind: 'google'; id: `google:${string}`; email: string | null }
  | { kind: 'guest'; id: `guest:${string}` }

const GUEST_KEY = 'cipherspan-guest'
const GUEST_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const ACCOUNT_ID = /^[\w-]+$/

/** The prefix is fixed here, so a changed value in the tab can never name a Google account. */
function readGuest(): Owner | null {
  try {
    const value = sessionStorage.getItem(GUEST_KEY) ?? ''
    return GUEST_ID.test(value) ? { kind: 'guest', id: `guest:${value}` } : null
  } catch {
    // Storage can be blocked. A guest then stays one until the page is reloaded.
    return null
  }
}

function writeGuest(value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(GUEST_KEY)
    else sessionStorage.setItem(GUEST_KEY, value)
  } catch {
    // See above.
  }
}

const state = new ObservableState<Owner | null>(readGuest())

export const getOwner = state.get
export const subscribeToOwner = state.subscribe
export const getOwnerId = (): string | null => state.get()?.id ?? null

/** Null if Google's answer has no usable ID. Nothing can be kept apart without one. */
export function createGoogleOwner(accountId: string, email: string | null): Owner | null {
  return ACCOUNT_ID.test(accountId) ? { kind: 'google', id: `google:${accountId}`, email } : null
}

export function startAsGuest(): void {
  if (state.get()) return
  const value = crypto.randomUUID()
  writeGuest(value)
  state.set({ kind: 'guest', id: `guest:${value}` })
}

export function setGoogleOwner(owner: Extract<Owner, { kind: 'google' }>): void {
  writeGuest(null)
  state.set(owner)
}

export function clearOwner(): void {
  writeGuest(null)
  state.set(null)
}

/**
 * Calls back for the current owner and after every change, with null when there is none. Also says
 * who it was before.
 */
export function followOwner(
  callback: (ownerId: string | null, previousId: string | null) => void,
): void {
  let known: string | null = null
  const report = () => {
    const previous = known
    known = getOwnerId()
    callback(known, previous)
  }
  report()
  state.subscribe(report)
}

/**
 * Whether a guest goes on with an account in the same tab. That is the only change of owner after
 * which it is still the same person. Every other one has to be treated as somebody else.
 */
export function isSamePerson(ownerId: string | null, previousId: string | null): boolean {
  return Boolean(previousId?.startsWith('guest:') && ownerId?.startsWith('google:'))
}

const activities = new Set<() => boolean>()

/** Registers something that must finish before the owner may change. */
export function blockOwnerChangeWhile(isRunning: () => boolean): void {
  activities.add(isRunning)
}

export function canChangeOwner(): boolean {
  return ![...activities].some((isRunning) => isRunning())
}
