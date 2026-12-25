import type { SignInProblem } from '@/adapters/google-drive/google-auth'
import type { UnverifiedReason } from '@/core/drive/drive-duplicates'
import type { DriveErrorKind, DriveScanProgress } from '@/core/drive/drive-types'
import { formatCount } from '@/lib/format'
import type { DriveSupport, FileOrigin } from '@/types'

type DriveOrigin = Extract<FileOrigin, { kind: 'google-drive' }>

export const SIGN_IN_MESSAGES: Record<SignInProblem, string> = {
  'library-unavailable':
    "Google's sign-in couldn't be loaded. Check your connection and any content blocker, then try again.",
  'popup-blocked': 'The browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'popup-closed': 'The sign-in window was closed before you finished.',
  denied: "Access wasn't given, so Google Drive stays disconnected.",
  'permission-missing':
    'You signed in, but left out the permission to see file details. Connect again and tick that permission.',
  'wrong-account':
    'You chose another Google account, or the account could not be confirmed. Use the account whose files were scanned.',
  'account-unknown':
    "Google didn't say which account was used, so CipherSpan can't keep its data apart from others. Try again.",
  'account-busy':
    'A cleanup is still running for the account that is signed in. Wait until it has finished, then switch.',
  'account-switched': 'You chose another Google account. The previous one is being signed out.',
  failed: "Google couldn't complete the sign-in. Try again.",
}

export const DRIVE_ERROR_MESSAGES: Record<DriveErrorKind, string> = {
  'sign-in-expired': 'Your Google sign-in expired or was withdrawn. Connect again, then start a new scan.',
  'access-denied':
    'Google refused access to the file list. Your organization may not allow this app, or the permission was withdrawn.',
  'not-found': "Google couldn't find what CipherSpan asked for. Try again.",
  'api-disabled': "The Google Drive API isn't turned on for this app's Google Cloud project.",
  'rate-limited': 'Google is limiting requests at the moment. Wait a few minutes and scan again.',
  network: "Google Drive couldn't be reached. Check your connection and scan again.",
  server: 'Google Drive has a temporary problem. Try again later.',
  unexpected: "Google Drive sent an answer that CipherSpan couldn't use. Try again.",
}

export const CLASS_LABELS: Record<DriveSupport, string> = {
  comparable: 'Supported binary files',
  'google-workspace': 'Workspace files',
  'no-checksum': 'Without usable checksums',
  'unsupported-type': 'Unsupported types',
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
    { label: 'Files discovered', value: formatCount(filesDiscovered) },
    ...CLASSES.map((value) => ({
      label: CLASS_LABELS[value],
      value: formatCount(filesByClass[value]),
    })),
    { label: 'Failed requests', value: formatCount(failedRequests) },
  ]
}

/** Says for one file whether it can be compared. Names the algorithm if there is only one. */
export function describeSupport({
  support,
  checksums: { md5, sha256 },
}: Pick<DriveOrigin, 'support' | 'checksums'>): { label: string; detail: string } {
  switch (support) {
    case 'comparable':
      if (!sha256) return { label: 'MD5 only', detail: `Checksum from Google\nMD5: ${md5}` }
      if (!md5) return { label: 'SHA-256 only', detail: `Checksum from Google\nSHA-256: ${sha256}` }
      return { label: 'Supported', detail: `Checksums from Google\nMD5: ${md5}\nSHA-256: ${sha256}` }
    case 'google-workspace':
      return {
        label: 'Workspace',
        detail: 'Docs, Sheets, Slides and similar files have no fixed content to compare.',
      }
    case 'unsupported-type':
      return {
        label: 'Unsupported',
        detail: 'Shortcuts and links to other apps have no content of their own.',
      }
    case 'no-checksum':
      if (md5 || sha256) return { label: 'No size', detail: 'Google does not report the size.' }
      return { label: 'No checksum', detail: 'Google reports no checksum for this file.' }
  }
}

export const UNVERIFIED_REASONS: Record<UnverifiedReason, string> = {
  'google-workspace': 'Workspace file, no checksum',
  'unsupported-type': 'No content of its own',
  'no-size': 'No size from Google',
  'no-checksum': 'No checksum from Google',
  'no-common-checksum': 'No checksum in common',
  contradictory: 'Checksums contradict',
}
