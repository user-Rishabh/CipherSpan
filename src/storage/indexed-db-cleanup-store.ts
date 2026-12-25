import { createReport } from '@/core/cleanup/cleanup-report'
import type { CleanupStore } from '@/core/cleanup/cleanup-types'
import { finished, rangeOf, STORES, toPromise, type Database } from '@/storage/database'
import { requireOwned, withoutOwner } from '@/storage/ownership'
import type { CleanupFileRecord, CleanupReport, CleanupSession } from '@/types'

const CLEANUP_STORES = [STORES.cleanupSessions, STORES.cleanupFiles]

type FileRow = CleanupFileRecord & { sessionId: string; ownerId: string }

/** Keeps cleanup records in IndexedDB, with one small row for each file. */
export class IndexedDbCleanupStore implements CleanupStore {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async load(): Promise<readonly CleanupReport[]> {
    const { transaction, ownerId } = await this.#database.begin(CLEANUP_STORES, 'readonly')
    const [allSessions, allRows] = await Promise.all([
      toPromise<CleanupSession[]>(transaction.objectStore(STORES.cleanupSessions).getAll()),
      toPromise<FileRow[]>(transaction.objectStore(STORES.cleanupFiles).getAll()),
    ])
    // The database holds one owner's data only. This makes sure of it for every record.
    const sessions = allSessions.filter((session) => session.ownerId === ownerId)
    const rows = allRows.filter((row) => row.ownerId === ownerId)
    const bySession = new Map<string, CleanupFileRecord[]>()
    for (const { sessionId, ...file } of rows.map(withoutOwner)) {
      const files = bySession.get(sessionId) ?? []
      files.push(file)
      bySession.set(sessionId, files)
    }
    return sessions
      .map((session) =>
        createReport(
          // Nothing can still be running when the page has just been opened.
          session.status === 'running' ? { ...session, status: 'interrupted' } : session,
          bySession.get(session.sessionId) ?? [],
        ),
      )
      .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
  }

  async saveSession(session: CleanupSession): Promise<void> {
    const { transaction, ownerId } = await this.#database.begin(CLEANUP_STORES, 'readwrite')
    if (session.ownerId !== ownerId) {
      transaction.abort()
      throw new Error('The record belongs to someone else')
    }
    transaction.objectStore(STORES.cleanupSessions).put(session)
    await finished(transaction)
  }

  async saveFiles(sessionId: string, files: readonly CleanupFileRecord[]): Promise<void> {
    const { transaction, ownerId } = await this.#database.begin(CLEANUP_STORES, 'readwrite')
    await requireOwned(transaction, sessionId, ownerId)
    const store = transaction.objectStore(STORES.cleanupFiles)
    for (const file of files) store.put({ ...file, sessionId, ownerId } satisfies FileRow)
    await finished(transaction)
  }

  async deleteSession(sessionId: string): Promise<void> {
    const { transaction, ownerId } = await this.#database.begin(CLEANUP_STORES, 'readwrite')
    await requireOwned(transaction, sessionId, ownerId)
    transaction.objectStore(STORES.cleanupSessions).delete(sessionId)
    transaction.objectStore(STORES.cleanupFiles).delete(rangeOf(sessionId))
    await finished(transaction)
  }
}
