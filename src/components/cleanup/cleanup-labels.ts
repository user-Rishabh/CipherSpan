import type { CleanupOutcome, CleanupReason, CleanupSessionStatus } from '@/types'

export const OUTCOME_LABELS: Record<CleanupOutcome, string> = {
  deleted: 'Deleted',
  skipped: 'Needs attention',
  failed: 'Not deleted',
  'not-processed': 'Not reached',
  interrupted: 'Cut off',
}

export const SESSION_LABELS: Record<CleanupSessionStatus, string> = {
  running: 'Running',
  completed: 'Finished',
  cancelled: 'Stopped by you',
  stopped: 'Stopped early',
  interrupted: 'Cut off',
}

export const REASON_LABELS: Record<CleanupReason, string> = {
  'not-approved': 'Your choices changed after you confirmed, so this file was left alone.',
  'is-retained-file': 'This is the file you keep.',
  'outside-folder': "The file isn't at the place where it was scanned.",
  'permission-denied': "The browser wasn't allowed to read the file.",
  'not-found': 'The file was already moved or deleted.',
  unreadable: "The file couldn't be read.",
  'size-changed': 'The size changed since the scan.',
  'content-changed': 'The content changed since the scan.',
  'changed-during-check': 'The file changed while it was being checked.',
  'retained-missing': 'The copy to keep was moved or deleted.',
  'retained-unreadable': "The copy to keep couldn't be read.",
  'retained-changed': 'The copy to keep changed since the scan.',
  'same-file':
    'This and the copy to keep may be the same file, reached through a linked folder. Deleting it could remove your only copy.',
  'hash-failed': "The content couldn't be checked.",
  'set-aside-failed': 'The file is locked, or the browser may not change it.',
  'delete-failed': "The browser couldn't delete the file. It is still there.",
  'restore-failed': "The file wasn't deleted, but it still has a temporary name.",
}
