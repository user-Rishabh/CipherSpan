import type { DecisionChange, StagingStore } from '@/core/staging/staging-types'
import {
  finished,
  rangeOf,
  STORES,
  toPromise,
  type Database,
  type OwnedTransaction,
} from '@/storage/database'
import { withoutOwner } from '@/storage/ownership'
import type { StagingDecision, StagingSession } from '@/types'

const { stagingSessions: SESSIONS, stagingDecisions: DECISIONS } = STORES

type SessionRecord = Omit<StagingSession, 'decisions'> & { ownerId: string }

interface DecisionRecord {
  ownerId: string
  scanId: string
  groupId: string
  decision: StagingDecision
}

/**
 * Saves plans in IndexedDB. Decisions have their own store, so changing one
 * writes a single small record instead of the whole plan.
 */
export class IndexedDbStagingStore implements StagingStore {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async load(): Promise<readonly StagingSession[]> {
    const { transaction, ownerId } = await this.#begin('readonly')
    const [records, decisions] = await Promise.all([
      toPromise<unknown[]>(transaction.objectStore(SESSIONS).getAll()),
      toPromise<DecisionRecord[]>(transaction.objectStore(DECISIONS).getAll()),
    ])

    const byScan = new Map<string, Record<string, StagingDecision>>()
    for (const { scanId, groupId, decision, ownerId: decisionOwner } of decisions) {
      if (decisionOwner !== ownerId) continue
      const entry = byScan.get(scanId) ?? {}
      entry[groupId] = decision
      byScan.set(scanId, entry)
    }
    return (
      records
        .filter(isSessionRecord)
        // The database holds one owner's data only. This makes sure of it for every record.
        .filter((record) => record.ownerId === ownerId)
        .map(withoutOwner)
        .map((record) => ({
          ...record,
          decisions: byScan.get(record.scanId) ?? {},
        }))
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    )
  }

  async saveSession({ decisions, ...record }: StagingSession): Promise<void> {
    const { transaction, ownerId } = await this.#begin('readwrite')
    transaction.objectStore(SESSIONS).put({ ...record, ownerId } satisfies SessionRecord)
    const store = transaction.objectStore(DECISIONS)
    store.delete(rangeOf(record.scanId))
    for (const [groupId, decision] of Object.entries(decisions)) {
      store.put({ ownerId, scanId: record.scanId, groupId, decision } satisfies DecisionRecord)
    }
    await finished(transaction)
  }

  async saveDecisions(scanId: string, changes: readonly DecisionChange[]): Promise<void> {
    const { transaction, ownerId } = await this.#begin('readwrite')
    const store = transaction.objectStore(DECISIONS)
    for (const [groupId, decision] of changes) {
      if (decision) store.put({ ownerId, scanId, groupId, decision } satisfies DecisionRecord)
      else store.delete([scanId, groupId])
    }
    await finished(transaction)
  }

  async deleteSession(scanId: string): Promise<void> {
    const { transaction } = await this.#begin('readwrite')
    transaction.objectStore(SESSIONS).delete(scanId)
    transaction.objectStore(DECISIONS).delete(rangeOf(scanId))
    await finished(transaction)
  }

  #begin(mode: IDBTransactionMode): Promise<OwnedTransaction> {
    return this.#database.begin([SESSIONS, DECISIONS], mode)
  }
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
