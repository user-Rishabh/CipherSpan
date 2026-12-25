import { Database } from '@/storage/database'

export const TEST_OWNER = 'google:1001'

/** A database of one signed-in user. */
export function createTestDatabase(
  factory: () => IDBFactory,
  name?: string,
  ownerId: string | null = TEST_OWNER,
): Database {
  return new Database(factory, name, () => ownerId)
}
