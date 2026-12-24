import type {
  DriveCleanupFileRecord,
  DriveCleanupReport,
  DriveCleanupSession,
  DriveCleanupTotals,
} from '@/types'

export const DRIVE_REPORT_FILE_NAME = 'cipherspan-drive-cleanup-report.json'

const NOTICE =
  'Files listed as trashed were moved to the Google Drive trash. CipherSpan did not permanently delete any file. Trashed files can be restored in Google Drive and use storage until the trash is emptied. Google permanently deletes files that have been in the trash for 30 days.'

/** Totals always come from the individual records, so they cannot disagree with them. */
export function calculateDriveCleanupTotals(
  files: readonly DriveCleanupFileRecord[],
): DriveCleanupTotals {
  const select = (outcome: DriveCleanupFileRecord['outcome']) =>
    files.filter((file) => file.outcome === outcome)
  const sum = (items: readonly DriveCleanupFileRecord[]) =>
    items.reduce((total, { sizeBytes }) => total + sizeBytes, 0)
  const trashed = select('trashed')
  return {
    approvedFiles: files.length,
    trashedFiles: trashed.length,
    skippedFiles: select('skipped').length,
    failedFiles: select('failed').length,
    unknownFiles: select('unknown').length,
    notProcessedFiles: select('not-processed').length,
    permanentlyDeletedFiles: 0,
    estimatedRecoveryBytes: sum(files),
    trashedBytes: sum(trashed),
  }
}

export function createDriveReport(
  session: DriveCleanupSession,
  files: readonly DriveCleanupFileRecord[],
): DriveCleanupReport {
  return {
    schema: 'cipherspan-drive-cleanup-report',
    schemaVersion: 1,
    notice: NOTICE,
    ...session,
    totals: calculateDriveCleanupTotals(files),
    files: files.toSorted((a, b) => a.order - b.order),
  }
}
