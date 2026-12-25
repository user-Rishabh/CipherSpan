import type { DriveCleanupOutcome, DriveCleanupReason, DriveCleanupStatus } from '@/types'

export const OUTCOME_LABELS: Record<DriveCleanupOutcome, string> = {
  trashed: 'Moved to Trash',
  skipped: 'Needs attention',
  failed: 'Not moved',
  unknown: 'Result unknown',
  'not-processed': 'Not processed',
}

export const STATUS_LABELS: Record<DriveCleanupStatus, string> = {
  running: 'Running',
  completed: 'Completed',
  cancelled: 'Cancelled',
  stopped: 'Stopped early',
  interrupted: 'Interrupted',
}

export const REASON_LABELS: Record<DriveCleanupReason, string> = {
  'not-approved': 'The plan changed, so your approval no longer covered this file.',
  'is-master': 'This is the file to keep.',
  'already-trashed': 'The file was already in the trash.',
  'not-found': 'The file no longer exists, or you no longer have access to it.',
  'type-changed': 'The file is no longer a binary file.',
  'size-changed': 'The size changed since the scan.',
  'checksum-changed': 'The content changed since the scan.',
  'checksum-missing': 'Google no longer gives the checksum that is needed to verify the file.',
  'not-owner': 'The file belongs to someone else. Only its owner can move it to the trash.',
  'shared-drive': 'The file is in a shared drive, which CipherSpan does not clean up.',
  'cannot-trash': 'Google does not allow you to move this file to the trash.',
  'master-not-found': 'The file to keep no longer exists, or you no longer have access to it.',
  'master-trashed': 'The file to keep is in the trash.',
  'master-changed': 'The file to keep changed since the scan.',
  'master-unverifiable':
    'Google no longer gives the checksum that is needed to verify the file to keep.',
  'master-unreadable':
    "The copy to keep on this computer couldn't be read, so it couldn't be verified. Scan the folder again.",
  'sign-in-expired': 'Cleanup access expired or was withdrawn.',
  'permission-denied': 'Google refused to move this file.',
  'api-disabled': "The Google Drive API isn't turned on for this app.",
  'rate-limited': 'Google is limiting requests at the moment.',
  network: "Google Drive couldn't be reached.",
  server: 'Google Drive had a temporary problem.',
  unexpected: "Google Drive sent an answer that CipherSpan couldn't use.",
}
