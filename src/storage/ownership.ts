import { finished, openDatabase, STORES, toPromise } from '@/storage/database'
import type { StoreName } from '@/storage/database'

/** The stamp is only needed in storage. */
export function withoutOwner<T extends { ownerId: string }>(record: T): Omit<T, 'ownerId'> {
  const { ownerId, ...rest } = record
  void ownerId
  return rest
}

/** Ends the transaction unless this cleanup exists and belongs to the owner. */
export async function requireOwned(
  transaction: IDBTransaction,
  sessionId: string,
  ownerId: string,
): Promise<void> {
  const session = await toPromise<{ ownerId?: unknown } | undefined>(
    transaction.objectStore(STORES.cleanupSessions).get(sessionId),
  )
  if (session?.ownerId === ownerId) return
  transaction.abort()
  throw new Error('There is no such record for this user')
}

/**
 * Hands the records of a guest over to the account the same tab has just signed in with. The
 * guest's database is deleted only after everything has arrived.
 */
export async function moveRecords(
  factory: IDBFactory,
  from: string,
  to: string,
  newOwnerId: string,
): Promise<void> {
  const names = Object.values(STORES) as StoreName[]
  const source = await openDatabase(factory, from)
  try {
    const reading = source.transaction(names, 'readonly')
    const contents = await Promise.all(
      names.map(async (name) => ({
        name,
        rows: await toPromise<object[]>(reading.objectStore(name).getAll()),
      })),
    )
    const target = await openDatabase(factory, to)
    try {
      const writing = target.transaction(names, 'readwrite')
      for (const { name, rows } of contents) {
        for (const row of rows) writing.objectStore(name).put({ ...row, ownerId: newOwnerId })
      }
      await finished(writing)
    } finally {
      target.close()
    }
  } finally {
    source.close()
  }
  await deleteDatabase(factory, from)
}

export function deleteDatabase(factory: IDBFactory, name: string): Promise<void> {
  return toPromise(factory.deleteDatabase(name)).then(() => undefined)
}
