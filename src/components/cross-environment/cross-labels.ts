import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import type {
  CrossUnverifiedFile,
  CrossUnverifiedReason,
} from '@/core/cross-environment/cross-matcher'
import { formatCount } from '@/lib/format'
import type { ChecksumAlgorithm } from '@/types'

export const ALGORITHM_LABELS: Record<ChecksumAlgorithm, string> = {
  sha256: 'SHA-256',
  md5: 'MD5',
}

const REASONS: Record<CrossUnverifiedReason, string> = {
  'no-checksum': 'No checksum from Google',
  'no-common-checksum': 'No checksum in common',
  contradictory: 'Checksums contradict',
  'not-hashed': 'Not hashed yet',
  'hash-failed': "Couldn't be hashed",
}

export function describeUnverified({ file, reason, sameSizeCount }: CrossUnverifiedFile): {
  place: string
  reason: string
  hint: string
} {
  const isLocal = file.origin.kind === 'local'
  const failure = reason === 'hash-failed' && file.hashFailure
  return {
    place: isLocal ? 'On this computer' : 'In Google Drive',
    reason: failure ? HASH_FAILURE_LABELS[failure] : REASONS[reason],
    hint: `${formatCount(sameSizeCount)} ${isLocal ? 'Drive' : 'local'} ${sameSizeCount === 1 ? 'file has' : 'files have'} this size`,
  }
}
