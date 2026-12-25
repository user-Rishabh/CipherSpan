const DATABASE_NAME = 'cipherspan'
/** Plans for Google Drive have a database of their own, so they never mix with local ones. */
export const DRIVE_DATABASE_NAME = 'cipherspan-drive'
/** Plans for files on both sides. No cleanup opens this one. */
export const CROSS_DATABASE_NAME = 'cipherspan-cross'
const DATABASE_VERSION = 2

export const STORES = {
  stagingSessions: 'staging-sessions',
  stagingDecisions: 'staging-decisions',
  cleanupSessions: 'cleanup-sessions',
  cleanupFiles: 'cleanup-files',
} as const

type StoreName = (typeof STORES)[keyof typeof STORES]

/** An IndexedDB database of the app. It is opened on first use. */
export class Database {
  readonly #factory: () => IDBFactory
  readonly #name: string
  #connection: Promise<IDBDatabase> | null = null

  /** The factory is read late, because even accessing it can throw. */
  constructor(factory: () => IDBFactory = () => indexedDB, name = DATABASE_NAME) {
    this.#factory = factory
    this.#name = name
  }

  async begin(stores: readonly StoreName[], mode: IDBTransactionMode): Promise<IDBTransaction> {
    this.#connection ??= this.#open()
    return (await this.#connection).transaction([...stores], mode)
  }

  async #open(): Promise<IDBDatabase> {
    const request = this.#factory().open(this.#name, DATABASE_VERSION)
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
    }
    const database = await toPromise(request)
    // Lets another tab upgrade the database instead of blocking it.
    database.onversionchange = () => {
      database.close()
      this.#connection = null
    }
    return database
  }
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
