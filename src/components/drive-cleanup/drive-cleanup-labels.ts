import type { DriveCleanupOutcome, DriveCleanupReason, DriveCleanupStatus } from '@/types'

export const OUTCOME_LABELS: Record<DriveCleanupOutcome, string> = {
  trashed: 'Moved to Trash',
  skipped: 'Needs attention',
  failed: 'Not moved',
  unknown: 'Result unknown',
  'not-processed': 'Not reached',
}

export const STATUS_LABELS: Record<DriveCleanupStatus, string> = {
  running: 'Running',
  completed: 'Finished',
  cancelled: 'Stopped by you',
  stopped: 'Stopped early',
  interrupted: 'Cut off',
}

export const REASON_LABELS: Record<DriveCleanupReason, string> = {
  'not-approved': 'Your choices changed after you confirmed, so this file was left alone.',
  'is-master': 'This is the file you keep.',
  'already-trashed': 'The file was already in Trash.',
  'not-found': 'The file no longer exists, or you no longer have access to it.',
  'type-changed': 'The file has become a different kind of file.',
  'size-changed': 'The size changed since the scan.',
  'checksum-changed': 'The content changed since the scan.',
  'checksum-missing': 'Google no longer gives the details needed to check this file.',
  'not-owner': 'The file belongs to someone else. Only its owner can remove it.',
  'shared-drive': 'The file is in a shared drive, where CipherSpan does not remove files.',
  'cannot-trash': 'Google does not allow you to move this file to Trash.',
  'master-not-found': 'The file to keep no longer exists, or you no longer have access to it.',
  'master-trashed': 'The file to keep is in Trash.',
  'master-changed': 'The file to keep changed since the scan.',
  'master-unverifiable': 'Google no longer gives the details needed to check the file to keep.',
  'master-unreadable':
    "The copy to keep on this computer couldn't be read, so nothing was moved. Scan the folder again.",
  'sign-in-expired': 'The permission has expired or was withdrawn.',
  'permission-denied': 'Google refused to move this file.',
  'api-disabled': "Google Drive isn't turned on for this app.",
  'rate-limited': 'Google is busy at the moment.',
  network: "Google Drive couldn't be reached.",
  server: 'Google Drive had a temporary problem.',
  unexpected: "Google Drive sent an answer that CipherSpan couldn't use.",
}
