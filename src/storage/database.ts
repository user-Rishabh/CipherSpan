export const DATABASE_NAME = 'cipherspan'
/** Plans for Google Drive have a database of their own, so they never mix with local ones. */
export const DRIVE_DATABASE_NAME = 'cipherspan-drive'
/** Plans for files on both sides. No cleanup opens this one. */
export const CROSS_DATABASE_NAME = 'cipherspan-cross'
/**
 * What is known about how pictures look, and what the user said about pairs of them. Nothing
 * that removes files opens this one.
 */
export const SIMILARITY_DATABASE_NAME = 'cipherspan-similar'
const DATABASE_VERSION = 3

export const STORES = {
  stagingSessions: 'staging-sessions',
  stagingDecisions: 'staging-decisions',
  cleanupSessions: 'cleanup-sessions',
  cleanupFiles: 'cleanup-files',
  imageFingerprints: 'image-fingerprints',
  pairDecisions: 'pair-decisions',
} as const

export type StoreName = (typeof STORES)[keyof typeof STORES]

/** The name contains the owner, so a query can only ever reach the data of one person. */
export function getDatabaseName(name: string, ownerId: string): string {
  return `${name}/${ownerId}`
}

export interface OwnedTransaction {
  transaction: IDBTransaction
  /** The owner at the time of the call. Every record is written with it and checked for it. */
  ownerId: string
}

/**
 * An IndexedDB database of the app. Each owner has one of their own, which is opened on first
 * use. Without an owner nothing can be read or written.
 */
export class Database {
  readonly #factory: () => IDBFactory
  readonly #name: string
  readonly #getOwnerId: () => string | null
  #connection: { ownerId: string; database: Promise<IDBDatabase> } | null = null

  /** The factory is read late, because even accessing it can throw. */
  constructor(
    factory: () => IDBFactory = () => indexedDB,
    name = DATABASE_NAME,
    getOwnerId: () => string | null = () => null,
  ) {
    this.#factory = factory
    this.#name = name
    this.#getOwnerId = getOwnerId
  }

  async begin(stores: readonly StoreName[], mode: IDBTransactionMode): Promise<OwnedTransaction> {
    // Read before anything is awaited, so that a change of owner cannot redirect this call.
    const ownerId = this.#getOwnerId()
    if (ownerId === null) throw new Error('Nobody is signed in')
    if (this.#connection?.ownerId !== ownerId) {
      this.close()
      this.#connection = { ownerId, database: this.#open(ownerId) }
    }
    const database = await this.#connection.database
    return { transaction: database.transaction([...stores], mode), ownerId }
  }

  close(): void {
    const connection = this.#connection
    this.#connection = null
    // Transactions that are under way still finish.
    connection?.database.then((database) => database.close()).catch(() => undefined)
  }

  async #open(ownerId: string): Promise<IDBDatabase> {
    const database = await openDatabase(this.#factory(), getDatabaseName(this.#name, ownerId))
    // Lets another tab upgrade or delete the database instead of blocking it.
    database.onversionchange = () => {
      database.close()
      if (this.#connection?.ownerId === ownerId) this.#connection = null
    }
    return database
  }
}

export async function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  const request = factory.open(name, DATABASE_VERSION)
  request.onupgradeneeded = ({ oldVersion }) => {
    const database = request.result
    if (oldVersion < 1) {
      database.createObjectStore(STORES.stagingSessions, { keyPath: 'scanId' })
      database.createObjectStore(STORES.stagingDecisions, { keyPath: ['scanId', 'groupId'] })
    }
    if (oldVersion < 2) {
      database.createObjectStore(STORES.cleanupSessions, { keyPath: 'sessionId' })
      database.createObjectStore(STORES.cleanupFiles, { keyPath: ['sessionId', 'fileId'] })
    }
    if (oldVersion < 3) {
      database.createObjectStore(STORES.imageFingerprints, { keyPath: 'sha256' })
      database.createObjectStore(STORES.pairDecisions, { keyPath: 'pairKey' })
    }
  }
  return toPromise(request)
}

/** Every key that starts with the ID. An empty array sorts after any string. */
export function rangeOf(id: string): IDBKeyRange {
  return IDBKeyRange.bound([id], [id, []])
}

export function toPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    transaction.onerror = () => reject(transaction.error)
  })
}
