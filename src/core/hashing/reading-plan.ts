import type { FileNode } from '@/types'

/** Decides which files have to be read completely. All others are settled by their size alone. */
export interface ReadingNeeds {
  /** Sizes of files in other places, which could be copies of a file in this folder. */
  otherSizes?: ReadonlySet<number>
  /** Files that another check needs, whatever their size. */
  isNeededAnyway?: (file: FileNode) => boolean
}

/**
 * Two files can only be the same if they have the same size. So a file is read if another one has
 * its size, here or in another place, and nothing is concluded from the size beyond that. A file
 * without a known size is always read.
 */
export function selectFilesToRead(
  files: readonly FileNode[],
  { otherSizes, isNeededAnyway }: ReadingNeeds = {},
): ReadonlySet<string> {
  // Value is the first file ID seen for that size, or null once 2+ distinct IDs share it.
  const sizeOwner = new Map<number, string | null>()
  for (const { id, sizeBytes } of files) {
    if (sizeBytes === null) continue
    const prev = sizeOwner.get(sizeBytes)
    if (prev === undefined) sizeOwner.set(sizeBytes, id)
    else if (prev !== id && prev !== null) sizeOwner.set(sizeBytes, null)
  }
  const needed = new Set<string>()
  for (const file of files) {
    if (
      file.sizeBytes === null ||
      sizeOwner.get(file.sizeBytes) === null ||
      otherSizes?.has(file.sizeBytes) ||
      isNeededAnyway?.(file)
    ) {
      needed.add(file.id)
    }
  }
  return needed
}

/** Whether nothing is known about the content yet, and nobody has said that it isn't needed. */
export function isUnsettled({ hashStatus }: Pick<FileNode, 'hashStatus'>): boolean {
  return hashStatus !== 'hashed' && hashStatus !== 'unique-size'
}

/**
 * Files that were left out or stopped before, and that a file in the other place could be a copy
 * of. Files that could not be read are not tried again by themselves.
 */
export function listDeferredFiles(
  files: readonly FileNode[],
  otherSizes: ReadonlySet<number>,
): readonly FileNode[] {
  return files.filter(
    ({ hashStatus, sizeBytes }) =>
      hashStatus !== 'hashed' &&
      hashStatus !== 'failed' &&
      (sizeBytes === null || otherSizes.has(sizeBytes)),
  )
}
