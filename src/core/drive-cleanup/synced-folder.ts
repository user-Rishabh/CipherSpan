import { MY_DRIVE } from '@/core/drive/drive-index'

/**
 * Whether a local file and a Drive file are at the same place in their folders, as they
 * are when the folder is synced. Then both are one file. Only a hint, never proof.
 */
export function isAtSamePlace(localPath: string, drivePath: string, rootName: string): boolean {
  return drivePath === `${MY_DRIVE}/${localPath}` || drivePath.endsWith(`/${rootName}/${localPath}`)
}
