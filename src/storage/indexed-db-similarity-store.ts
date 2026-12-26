import type { ImageFingerprint } from '@/core/similarity/image-types'
import type {
  PairDecision,
  PairDecisions,
  SimilarityStore,
} from '@/core/similarity/similarity-types'
import { finished, STORES, toPromise, type Database } from '@/storage/database'

const { imageFingerprints: FINGERPRINTS, pairDecisions: DECISIONS } = STORES

/** Both kinds of records name contents by their SHA-256 hash. They hold no name of a file. */
interface FingerprintRecord {
  ownerId: string
  sha256: string
  fingerprint: ImageFingerprint
}

interface PairRecord {
  ownerId: string
  pairKey: string
  decision: PairDecision
}

export class IndexedDbSimilarityStore implements SimilarityStore {
  readonly #database: Database

  constructor(database: Database) {
    this.#database = database
  }

  async loadFingerprints(ids: readonly string[]): Promise<ReadonlyMap<string, ImageFingerprint>> {
    const { transaction, ownerId } = await this.#database.begin([FINGERPRINTS], 'readonly')
    const store = transaction.objectStore(FINGERPRINTS)
    const records = await Promise.all(
      ids.map((id) => toPromise<FingerprintRecord | undefined>(store.get(id))),
    )
    return new Map(
      records.flatMap((record) =>
        // The database holds one owner's data only. This makes sure of it for every record.
        record?.ownerId === ownerId ? [[record.sha256, record.fingerprint] as const] : [],
      ),
    )
  }

  async saveFingerprints(entries: readonly (readonly [string, ImageFingerprint])[]): Promise<void> {
    const { transaction, ownerId } = await this.#database.begin([FINGERPRINTS], 'readwrite')
    const store = transaction.objectStore(FINGERPRINTS)
    for (const [sha256, fingerprint] of entries) {
      store.put({ ownerId, sha256, fingerprint } satisfies FingerprintRecord)
    }
    await finished(transaction)
  }

  async loadDecisions(): Promise<PairDecisions> {
    const { transaction, ownerId } = await this.#database.begin([DECISIONS], 'readonly')
    const records = await toPromise<PairRecord[]>(transaction.objectStore(DECISIONS).getAll())
    return new Map(
      records
        .filter((record) => record.ownerId === ownerId)
        .map(({ pairKey, decision }) => [pairKey, decision]),
    )
  }

  async saveDecision(pairKey: string, decision: PairDecision | null): Promise<void> {
    const { transaction, ownerId } = await this.#database.begin([DECISIONS], 'readwrite')
    const store = transaction.objectStore(DECISIONS)
    if (decision) store.put({ ownerId, pairKey, decision } satisfies PairRecord)
    else store.delete(pairKey)
    await finished(transaction)
  }

  async clear(): Promise<void> {
    const { transaction } = await this.#database.begin([FINGERPRINTS, DECISIONS], 'readwrite')
    transaction.objectStore(FINGERPRINTS).clear()
    transaction.objectStore(DECISIONS).clear()
    await finished(transaction)
  }
}
