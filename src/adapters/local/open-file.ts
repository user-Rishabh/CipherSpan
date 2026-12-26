import { HashSessionError } from '@/core/hashing/hash-types'
import { classifyFileError } from '@/core/file-errors'
import type { FileNode } from '@/types'

/** Gets the current version of a scanned file from its handle. Contents are not loaded. */
export async function openLocalFile({ origin, name }: FileNode): Promise<File> {
  if (origin.kind !== 'local') throw new Error(`${name} is not a local file`)

  try {
    return await origin.handle.getFile()
  } catch (error) {
    if (classifyFileError(error) === 'permission-denied') {
      // Distinguishes one protected file from access being withdrawn for the site.
      const permission = await origin.handle.queryPermission({ mode: 'read' })
      if (permission !== 'granted') {
        throw new HashSessionError(
          'Permission to read this folder was withdrawn, so the check stopped. Start it again and allow access to continue.',
          { cause: error },
        )
      }
    }
    throw error
  }
}
