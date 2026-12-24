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
  const isDriveOnly = files.every((file) => file.sourceKind === 'google-drive')
  return {
    /** An MD5 is accepted only from Google. Local files always have both hashes. */
    hasValidHashes:
      algorithm === 'sha256'
        ? files.every((file) => isSha256(file.hashes.sha256))
        : isDriveOnly && files.every((file) => isMd5(file.hashes.md5)),
    isIdentical: files.every(
      (file) => file.hashes[algorithm] === value && file.sizeBytes === sizeBytes,
    ),
  }
}
