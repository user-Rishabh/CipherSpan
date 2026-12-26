import type { HashFailureReason } from '@/types'

export const HASH_FAILURE_LABELS: Record<HashFailureReason, string> = {
  'permission-denied': "Your computer didn't allow access",
  'not-found': 'Moved or deleted since the scan',
  unreadable: "Couldn't be read",
  changed: 'Changed since the scan. Scan again to include it.',
  'worker-failed': 'The check was interrupted',
  'hash-error': "The contents couldn't be checked",
}
