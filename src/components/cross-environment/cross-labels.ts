import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import type {
  CrossUnverifiedFile,
  CrossUnverifiedReason,
} from '@/core/cross-environment/cross-matcher'
import { formatCount } from '@/lib/format'

const REASONS: Record<CrossUnverifiedReason, string> = {
  'no-checksum': 'Too few details from Google',
  'no-common-checksum': 'Not enough details to compare',
  contradictory: 'The details disagree',
  'not-hashed': 'Contents not checked yet',
  'hash-failed': "Contents couldn't be checked",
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
    hint: `${formatCount(sameSizeCount)} ${sameSizeCount === 1 ? 'file' : 'files'} ${isLocal ? 'in Google Drive' : 'on this computer'} ${sameSizeCount === 1 ? 'has' : 'have'} the same size`,
  }
}
