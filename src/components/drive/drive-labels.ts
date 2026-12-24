import type { SignInProblem } from '@/adapters/google-drive/google-auth'
import type { DriveErrorKind } from '@/core/drive/drive-types'
import type { DriveSupport } from '@/types'

export const SIGN_IN_MESSAGES: Record<SignInProblem, string> = {
  'library-unavailable':
    "Google's sign-in couldn't be loaded. Check your connection and any content blocker, then try again.",
  'popup-blocked': 'The browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'popup-closed': 'The sign-in window was closed before you finished.',
  denied: "Access wasn't given, so Google Drive stays disconnected.",
  'permission-missing':
    'You signed in, but left out the permission to see file details. Connect again and tick that permission.',
  failed: "Google couldn't complete the sign-in. Try again.",
}

export const DRIVE_ERROR_MESSAGES: Record<DriveErrorKind, string> = {
  'sign-in-expired': 'Your Google sign-in expired or was withdrawn. Connect again, then start a new scan.',
  'access-denied':
    'Google refused access to the file list. Your organization may not allow this app, or the permission was withdrawn.',
  'api-disabled': "The Google Drive API isn't turned on for this app's Google Cloud project.",
  'rate-limited': 'Google is limiting requests at the moment. Wait a few minutes and scan again.',
  network: "Google Drive couldn't be reached. Check your connection and scan again.",
  server: 'Google Drive has a temporary problem. Try again later.',
  unexpected: "Google Drive sent an answer that CipherSpan couldn't use. Try again.",
}

export const SUPPORT_LABELS: Record<DriveSupport, string> = {
  comparable: 'Supported',
  'google-workspace': 'Google file',
  shortcut: 'Shortcut',
  'no-checksum': 'No checksum',
}

export const SUPPORT_DETAILS: Record<DriveSupport, string> = {
  comparable: 'Google provides the size and checksums of this file.',
  'google-workspace': 'Docs, Sheets, Slides and similar files have no fixed content to compare.',
  shortcut: 'A shortcut points to another file and has no content of its own.',
  'no-checksum': 'Google does not provide the size and both checksums for this file.',
}
