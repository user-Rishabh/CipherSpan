import type { DecisionChange, StagingStore } from '@/core/staging/staging-types'
import type { StagingDecision, StagingSession } from '@/types'

const DATABASE_NAME = 'cipherspan'
const DATABASE_VERSION = 1
const SESSIONS = 'staging-sessions'
const DECISIONS = 'staging-decisions'

type SessionRecord = Omit<StagingSession, 'decisions'>

interface DecisionRecord {
  scanId: string
  groupId: string
  decision: StagingDecision
}

/**
 * Saves plans in IndexedDB. Decisions have their own store, so changing one
 * writes a single small record instead of the whole plan.
 */
export class IndexedDbStagingStore implements StagingStore {
  readonly #factory: () => IDBFactory
  #database: Promise<IDBDatabase> | null = null

  /** The factory is read on first use, because even accessing it can throw. */
  constructor(factory: () => IDBFactory = () => indexedDB) {
    this.#factory = factory
  }

  async load(): Promise<readonly StagingSession[]> {
    const transaction = await this.#begin('readonly')
    const [records, decisions] = await Promise.all([
      toPromise<unknown[]>(transaction.objectStore(SESSIONS).getAll()),
      toPromise<DecisionRecord[]>(transaction.objectStore(DECISIONS).getAll()),
    ])

    const byScan = new Map<string, Record<string, StagingDecision>>()
    for (const { scanId, groupId, decision } of decisions) {
      const entry = byScan.get(scanId) ?? {}
      entry[groupId] = decision
      byScan.set(scanId, entry)
    }
    return records
      .filter(isSessionRecord)
      .map((record) => ({ ...record, decisions: byScan.get(record.scanId) ?? {} }))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  }

  async saveSession({ decisions, ...record }: StagingSession): Promise<void> {
    const transaction = await this.#begin('readwrite')
    transaction.objectStore(SESSIONS).put(record)
    const store = transaction.objectStore(DECISIONS)
    store.delete(rangeOf(record.scanId))
    for (const [groupId, decision] of Object.entries(decisions)) {
      store.put({ scanId: record.scanId, groupId, decision } satisfies DecisionRecord)
    }
    await finished(transaction)
  }

  async saveDecisions(scanId: string, changes: readonly DecisionChange[]): Promise<void> {
    const transaction = await this.#begin('readwrite')
    const store = transaction.objectStore(DECISIONS)
    for (const [groupId, decision] of changes) {
      if (decision) store.put({ scanId, groupId, decision } satisfies DecisionRecord)
      else store.delete([scanId, groupId])
    }
    await finished(transaction)
  }

  async deleteSession(scanId: string): Promise<void> {
    const transaction = await this.#begin('readwrite')
    transaction.objectStore(SESSIONS).delete(scanId)
    transaction.objectStore(DECISIONS).delete(rangeOf(scanId))
    await finished(transaction)
  }

  async #begin(mode: IDBTransactionMode): Promise<IDBTransaction> {
    this.#database ??= this.#open()
    return (await this.#database).transaction([SESSIONS, DECISIONS], mode)
  }

  async #open(): Promise<IDBDatabase> {
    const request = this.#factory().open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(SESSIONS, { keyPath: 'scanId' })
      request.result.createObjectStore(DECISIONS, { keyPath: ['scanId', 'groupId'] })
    }
    const database = await toPromise(request)
    // Lets another tab upgrade the database instead of blocking it.
    database.onversionchange = () => {
      database.close()
      this.#database = null
    }
    return database
  }
}

/** Every decision of one scan. An empty array sorts after any string key. */
function rangeOf(scanId: string): IDBKeyRange {
  return IDBKeyRange.bound([scanId], [scanId, []])
}

/** Ignores plans written by an incompatible version. */
function isSessionRecord(value: unknown): value is SessionRecord {
  const record = value as Partial<SessionRecord> | null
  return (
    record?.schemaVersion === 1 &&
    typeof record.scanId === 'string' &&
    typeof record.createdAt === 'string' &&
    Array.isArray(record.groups)
  )
}

function toPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    transaction.onerror = () => reject(transaction.error)
  })
}
