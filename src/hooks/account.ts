import type { GoogleAccount, SignInProblem } from '@/adapters/google-drive/google-auth'
import {
  canChangeOwner,
  clearOwner,
  createGoogleOwner,
  followOwner,
  getOwner,
  setGoogleOwner,
} from '@/lib/owner'
import { ROUTES } from '@/lib/routes'
import {
  CROSS_DATABASE_NAME,
  DATABASE_NAME,
  DRIVE_DATABASE_NAME,
  getDatabaseName,
  SIMILARITY_DATABASE_NAME,
} from '@/storage/database'
import { deleteDatabase, moveRecords } from '@/storage/ownership'

const DATABASES = [
  DATABASE_NAME,
  DRIVE_DATABASE_NAME,
  CROSS_DATABASE_NAME,
  SIMILARITY_DATABASE_NAME,
]
/** Parameter of the sign-in page after another account was chosen. */
export const SWITCHED_PARAMETER = 'switched'
const WAIT_MS = 1_000

/** Tells other tabs of the same owner about a sign-out. */
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('cipherspan-account') : null

/**
 * Decides whose data is opened once Google has said who signed in. Runs before anything in
 * the app learns about the account.
 */
export async function admitAccount({ id, email }: GoogleAccount): Promise<SignInProblem | null> {
  const next = createGoogleOwner(id, email)
  if (next?.kind !== 'google') return 'account-unknown'
  const current = getOwner()
  if (current?.id === next.id) return null
  if (!canChangeOwner()) return 'account-busy'

  if (current?.kind === 'google') {
    // Nothing of the earlier user may survive in this page, so the page itself goes.
    leave(`?${SWITCHED_PARAMETER}`)
    return 'account-switched'
  }
  // The same person goes on in the same tab, now with an account.
  if (current) await claimGuestRecords(current.id, next.id)
  setGoogleOwner(next)
  return null
}

async function claimGuestRecords(guestId: string, ownerId: string): Promise<void> {
  for (const name of DATABASES) {
    try {
      await moveRecords(
        indexedDB,
        getDatabaseName(name, guestId),
        getDatabaseName(name, ownerId),
        ownerId,
      )
    } catch {
      // Without working storage nothing was saved that could be moved.
    }
  }
}

/** Signs out in every tab of this owner. Does nothing while a cleanup is running. */
export function signOut(): void {
  const owner = getOwner()
  if (!owner || !canChangeOwner()) return
  channel?.postMessage(owner.id)
  leave()
}

/**
 * Clears everything in memory at once, and then replaces the page, which also drops scanned
 * files, folder access and whatever else a running script could still hold.
 */
function leave(search = ''): void {
  const owner = getOwner()
  clearOwner()
  const go = () => window.location.replace(ROUTES.signIn + search)
  if (owner?.kind !== 'guest') return go()
  // Nobody can open the records of a guest again, so they don't stay behind.
  const deletion = Promise.allSettled(
    DATABASES.map((name) => deleteDatabase(indexedDB, getDatabaseName(name, owner.id))),
  )
  void Promise.race([deletion, new Promise((resolve) => setTimeout(resolve, WAIT_MS))]).then(go)
}

if (channel) {
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    const leaveWhenDone = () => {
      if (getOwner()?.id !== data) return
      if (canChangeOwner()) leave()
      else setTimeout(leaveWhenDone, WAIT_MS)
    }
    leaveWhenDone()
  }
}

// The Back button can bring back a frozen copy of a page that was left by signing out.
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted && !getOwner()) window.location.reload()
})

/** Holds a lock while the tab of a guest is open, so that other tabs leave its records alone. */
const getGuestLock = (guestId: string) => `cipherspan-${guestId}`

async function deleteAbandonedGuests(): Promise<void> {
  const names = (await indexedDB.databases()).flatMap(({ name }) => name ?? [])
  for (const name of names) {
    const [base = '', guestId = ''] = name.split('/')
    if (!DATABASES.includes(base) || !guestId.startsWith('guest:')) continue
    await navigator.locks.request(getGuestLock(guestId), { ifAvailable: true }, async (lock) => {
      if (lock) await deleteDatabase(indexedDB, name)
    })
  }
}

let heldGuestId: string | null = null
followOwner((ownerId) => {
  if (ownerId === null || !('locks' in navigator)) return
  if (ownerId.startsWith('guest:') && ownerId !== heldGuestId) {
    heldGuestId = ownerId
    void navigator.locks.request(
      getGuestLock(ownerId),
      () =>
        // Released once the guest has signed in or left. Closing the tab releases it too.
        new Promise<void>((resolve) => {
          followOwner((current) => {
            if (current !== ownerId) resolve()
          })
        }),
    )
  }
  deleteAbandonedGuests().catch(() => undefined)
})

/** Databases from before records had an owner. Nobody can say whose they are. */
async function listUnownedDatabases(): Promise<readonly string[]> {
  const names = (await indexedDB.databases()).flatMap(({ name }) => name ?? [])
  return names.filter((name) => DATABASES.includes(name))
}

export async function hasUnownedRecords(): Promise<boolean> {
  return (await listUnownedDatabases().catch(() => [])).length > 0
}

export async function deleteUnownedRecords(): Promise<void> {
  for (const name of await listUnownedDatabases()) await deleteDatabase(indexedDB, name)
}
