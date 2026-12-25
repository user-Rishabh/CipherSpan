import { isSha256 } from '@/core/deduplication/duplicate-matcher'
import type { ContentFingerprint, StagingGroup } from '@/types'

const MD5_PATTERN = /^[0-9a-f]{32}$/

export function isMd5(value: string): boolean {
  return MD5_PATTERN.test(value)
}

type Matched = Pick<StagingGroup, 'sha256' | 'fingerprint'>

/** What the files of a group were matched by. Local groups always use SHA-256. */
export function getFingerprint({ sha256, fingerprint }: Matched): ContentFingerprint {
  return fingerprint ?? { algorithm: 'sha256', value: sha256 }
}

export function getGroupChecks(group: Matched & Pick<StagingGroup, 'files' | 'sizeBytes'>) {
  const { algorithm, value } = getFingerprint(group)
  const { files, sizeBytes } = group
  return {
    /**
     * An MD5 is accepted only if a Drive file has nothing better. Local files always have
     * both hashes, so a group without a Drive file has to match by SHA-256.
     */
    hasValidHashes:
      algorithm === 'sha256'
        ? files.every((file) => isSha256(file.hashes.sha256))
        : files.some(({ sourceKind, hashes }) => sourceKind === 'google-drive' && !hashes.sha256) &&
          files.every(
            ({ sourceKind, hashes }) =>
              isMd5(hashes.md5) && (sourceKind === 'google-drive' || isSha256(hashes.sha256)),
          ),
    isIdentical:
      files.every((file) => file.hashes[algorithm] === value && file.sizeBytes === sizeBytes) &&
      // Files that share an MD5 must not differ in the SHA-256 that some of them have.
      new Set(files.flatMap(({ hashes }) => hashes.sha256 || [])).size <= 1,
  }
}
