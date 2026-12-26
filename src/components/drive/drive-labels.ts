import type { SignInProblem } from '@/adapters/google-drive/google-auth'
import type { UnverifiedReason } from '@/core/drive/drive-duplicates'
import type { DriveErrorKind, DriveScanProgress } from '@/core/drive/drive-types'
import { formatCount } from '@/lib/format'
import type { DriveSupport, FileOrigin } from '@/types'

type DriveOrigin = Extract<FileOrigin, { kind: 'google-drive' }>

export const SIGN_IN_MESSAGES: Record<SignInProblem, string> = {
  'library-unavailable':
    "Google's sign-in couldn't be loaded. Check your connection and any content blocker, then try again.",
  'popup-blocked':
    'The browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'popup-closed': 'The sign-in window was closed before you finished.',
  denied: "Access wasn't given, so Google Drive stays disconnected.",
  'permission-missing':
    'You signed in, but left out the permission to see file details. Connect again and tick that permission.',
  'wrong-account':
    'You chose another Google account, or the account could not be confirmed. Use the account whose files were scanned.',
  'account-unknown':
    "Google didn't say which account was used, so CipherSpan can't keep its data apart from others. Try again.",
  'account-busy':
    'Files are still being removed for the account that is signed in. Wait until that has finished, then switch.',
  'account-switched': 'You chose another Google account. The previous one is being signed out.',
  failed: "Google couldn't complete the sign-in. Try again.",
}

export const DRIVE_ERROR_MESSAGES: Record<DriveErrorKind, string> = {
  'sign-in-expired':
    'Your Google sign-in expired or was withdrawn. Connect again, then scan again.',
  'access-denied':
    'Google refused access to the file list. Your work or school may not allow this app, or the permission was withdrawn.',
  'not-found': "Google couldn't find what CipherSpan asked for. Try again.",
  'api-disabled':
    "The Google Drive isn't turned on for this app yet. Whoever runs CipherSpan has to enable the Google Drive API.",
  'rate-limited': 'Google is busy at the moment. Wait a few minutes and scan again.',
  network: "Google Drive couldn't be reached. Check your connection and scan again.",
  server: 'Google Drive has a temporary problem. Try again later.',
  unexpected: "Google Drive sent an answer that CipherSpan couldn't use. Try again.",
}

export const CLASS_LABELS: Record<DriveSupport, string> = {
  comparable: 'Can be compared',
  'google-workspace': 'Google Docs, Sheets and Slides',
  'no-checksum': 'Too few details from Google',
  'unsupported-type': 'Shortcuts and links',
}

const CLASSES = Object.keys(CLASS_LABELS) as DriveSupport[]

export const CLASS_OPTIONS = CLASSES.map((value) => ({ value, label: CLASS_LABELS[value] }))

/** The counts shown during and after a scan. */
export function getDriveCounts({
  filesDiscovered,
  filesByClass,
  failedRequests,
}: DriveScanProgress) {
  return [
    { label: 'Files found', value: formatCount(filesDiscovered) },
    ...CLASSES.map((value) => ({
      label: CLASS_LABELS[value],
      value: formatCount(filesByClass[value]),
    })),
    { label: 'Failed requests', value: formatCount(failedRequests) },
  ]
}

/** Says for one file whether it can be compared. */
export function describeSupport({ support }: Pick<DriveOrigin, 'support'>): {
  label: string
  detail: string
} {
  switch (support) {
    case 'comparable':
      return { label: 'Yes', detail: 'This file can be compared with others.' }
    case 'google-workspace':
      return {
        label: 'No, Google document',
        detail: 'Google Docs, Sheets, Slides and similar files have no fixed content to compare.',
      }
    case 'unsupported-type':
      return {
        label: 'No, shortcut or link',
        detail: 'Shortcuts and links only point to something else.',
      }
    case 'no-checksum':
      return {
        label: 'No, details missing',
        detail: 'Google gives too few details about this file to compare it.',
      }
  }
}

export const UNVERIFIED_REASONS: Record<UnverifiedReason, string> = {
  'google-workspace': "Google document, can't be compared",
  'unsupported-type': 'Shortcut or link',
  'no-size': "Google doesn't give its size",
  'no-checksum': 'Too few details from Google',
  'no-common-checksum': 'Not enough details to compare',
  contradictory: 'The details from Google disagree',
}
