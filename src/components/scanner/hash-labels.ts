import type { HashFailureReason } from '@/types'

export const HASH_FAILURE_LABELS: Record<HashFailureReason, string> = {
  'permission-denied': 'Permission denied',
  'not-found': 'Moved or deleted since the scan',
  unreadable: "Couldn't be read",
  changed: 'Changed since the scan. Scan again to include it.',
  'worker-failed': 'The background worker stopped',
  'hash-error': "The hash couldn't be calculated",
}
