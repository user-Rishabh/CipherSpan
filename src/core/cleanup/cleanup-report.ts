import type { CleanupFileRecord, CleanupReport, CleanupSession, CleanupTotals } from '@/types'

export const REPORT_FILE_NAME = 'cipherspan-cleanup-report.json'

const NOTICE =
  'Files listed as deleted were removed by the browser. They may not be in the Recycle Bin, and CipherSpan cannot restore them. The recovered storage is the combined size of the deleted files.'

/** Totals always come from the individual records, so they cannot disagree with them. */
export function calculateCleanupTotals(files: readonly CleanupFileRecord[]): CleanupTotals {
  const count = (outcome: CleanupFileRecord['outcome']) =>
    files.filter((file) => file.outcome === outcome).length
  return {
    approvedFiles: files.length,
    deletedFiles: count('deleted'),
    skippedFiles: count('skipped'),
    failedFiles: count('failed'),
    notProcessedFiles: count('not-processed'),
    interruptedFiles: count('interrupted'),
    recoveredBytes: files.reduce(
      (total, file) => total + (file.outcome === 'deleted' ? file.sizeBytes : 0),
      0,
    ),
  }
}

export function createReport(
  session: CleanupSession,
  files: readonly CleanupFileRecord[],
): CleanupReport {
  return {
    schema: 'cipherspan-cleanup-report',
    schemaVersion: 1,
    notice: NOTICE,
    ...session,
    totals: calculateCleanupTotals(files),
    files: files.toSorted((a, b) => a.order - b.order),
  }
}
