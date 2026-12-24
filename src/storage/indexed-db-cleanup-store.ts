import { createReport } from '@/core/cleanup/cleanup-report'
import type { CleanupStore } from '@/core/cleanup/cleanup-types'
import type { Database} from '@/storage/database';
import { finished, rangeOf, STORES, toPromise } from '@/storage/database'
import type { CleanupFileRecord, CleanupReport, CleanupSession } from '@/types'

const CLEANUP_STORES = [STORES.cleanupSessions, STORES.cleanupFiles]

type FileRow = CleanupFileRecord & { sessionId: string }

/** Keeps cleanup records in IndexedDB, with one small row for each file. */
export class IndexedDbCleanupStore implements CleanupStore {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async load(): Promise<readonly CleanupReport[]> {
    const transaction = await this.#database.begin(CLEANUP_STORES, 'readonly')
    const [sessions, rows] = await Promise.all([
      toPromise<CleanupSession[]>(transaction.objectStore(STORES.cleanupSessions).getAll()),
      toPromise<FileRow[]>(transaction.objectStore(STORES.cleanupFiles).getAll()),
    ])
    const bySession = new Map<string, CleanupFileRecord[]>()
    for (const { sessionId, ...file } of rows) {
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
    const transaction = await this.#database.begin(CLEANUP_STORES, 'readwrite')
    transaction.objectStore(STORES.cleanupSessions).put(session)
    await finished(transaction)
  }

  async saveFiles(sessionId: string, files: readonly CleanupFileRecord[]): Promise<void> {
    const transaction = await this.#database.begin(CLEANUP_STORES, 'readwrite')
    const store = transaction.objectStore(STORES.cleanupFiles)
    for (const file of files) store.put({ ...file, sessionId } satisfies FileRow)
    await finished(transaction)
  }

  async deleteSession(sessionId: string): Promise<void> {
    const transaction = await this.#database.begin(CLEANUP_STORES, 'readwrite')
    transaction.objectStore(STORES.cleanupSessions).delete(sessionId)
    transaction.objectStore(STORES.cleanupFiles).delete(rangeOf(sessionId))
    await finished(transaction)
  }
}
