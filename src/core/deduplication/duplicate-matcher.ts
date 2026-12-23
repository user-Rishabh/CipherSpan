import type { HashedFile, MatchedFiles } from '@/core/deduplication/duplicate-types'
import type { FileNode } from '@/types'

const SHA256_PATTERN = /^[0-9a-f]{64}$/

export function isSha256(value: string): boolean {
  return SHA256_PATTERN.test(value)
}

/** Accepts only files with a complete hash and a real size. Everything else is left out. */
export function isEligible(file: FileNode): file is HashedFile {
  return (
    file.hashStatus === 'hashed' &&
    file.hashes !== null &&
    isSha256(file.hashes.sha256) &&
    file.sizeBytes !== null &&
    Number.isSafeInteger(file.sizeBytes) &&
    file.sizeBytes >= 0
  )
}

/** Drops repeated entries, so a file can never be matched with itself. */
export function selectEligible(files: readonly FileNode[]): readonly HashedFile[] {
  return [...new Map(files.filter(isEligible).map((file) => [file.id, file])).values()]
}

/**
 * Finds files with identical content: first by exact size, then by SHA-256
 * within each size. Names, types, locations and dates play no part.
 */
export function matchFiles(files: readonly HashedFile[]): readonly MatchedFiles[] {
  return groupBy(files, (file) => file.sizeBytes)
    .filter(isMatch)
    .flatMap((sameSize) => groupBy(sameSize, (file) => file.hashes.sha256))
    .filter(isMatch)
}

function groupBy<K>(
  files: readonly HashedFile[],
  getKey: (file: HashedFile) => K,
): readonly (readonly HashedFile[])[] {
  const groups = new Map<K, HashedFile[]>()
  for (const file of files) {
    const key = getKey(file)
    const group = groups.get(key)
    if (group) group.push(file)
    else groups.set(key, [file])
  }
  return [...groups.values()]
}

function isMatch(files: readonly HashedFile[]): files is MatchedFiles {
  return files.length >= 2
}
