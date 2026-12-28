import type { Page } from '@playwright/test'

export interface StoredData {
  localStorage: Record<string, string>
  sessionStorage: Record<string, string>
  cookies: string
  /** Names of caches for requests. */
  caches: readonly string[]
  /** Every record of every IndexedDB database, by the names of the database and the store. */
  databases: Record<string, Record<string, readonly Record<string, unknown>[]>>
}

/** Everything that the page could leave behind in this browser. */
export function readStoredData(page: Page): Promise<StoredData> {
  return page.evaluate(async () => {
    const settle = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const databases: StoredData['databases'] = {}
    for (const { name = '' } of await indexedDB.databases()) {
      const database = await settle(indexedDB.open(name))
      const stores: StoredData['databases'][string] = {}
      for (const store of database.objectStoreNames) {
        stores[store] = await settle(database.transaction(store).objectStore(store).getAll())
      }
      database.close()
      databases[name] = stores
    }
    return {
      localStorage: { ...localStorage },
      sessionStorage: { ...sessionStorage },
      cookies: document.cookie,
      caches: await caches.keys(),
      databases,
    }
  })
}

/** All records of the databases of one owner, such as `google:1001`. */
export function listRecords(
  { databases }: StoredData,
  owner: string,
): readonly Record<string, unknown>[] {
  return Object.entries(databases)
    .filter(([name]) => name.endsWith(`/${owner}`))
    .flatMap(([, stores]) => Object.values(stores).flat())
}
