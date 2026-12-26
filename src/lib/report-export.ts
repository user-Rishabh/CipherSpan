import { downloadCsv, downloadJson } from '@/lib/download'
import { getOwnerId } from '@/lib/owner'
import { withoutOwner } from '@/storage/ownership'
import type { CleanupReport, DriveCleanupReport } from '@/types'

export type AnyCleanupReport = CleanupReport | DriveCleanupReport

const COLUMNS = [
  'Storage',
  'Folder or account',
  'Started',
  'File name',
  'Location',
  'File ID',
  'Duplicate group',
  'File kept',
  'Size in bytes',
  'Result',
  'Reason',
  'Time',
] as const

export type ExportFormat = 'json' | 'csv'

/**
 * Turns the record of one cleanup into a file. Returns null if it doesn't belong to the given
 * owner, whatever the caller believes: this is the last check before data leaves the app.
 */
export function createReportExport(
  report: AnyCleanupReport,
  format: ExportFormat,
  ownerId: string | null,
): string | null {
  if (ownerId === null || report.ownerId !== ownerId) return null
  // The ID is only needed inside the app.
  if (format === 'json') return JSON.stringify(withoutOwner(report), null, 2)
  return toCsv([COLUMNS, ...toRows(report)])
}

export function exportReport(report: AnyCleanupReport, format: ExportFormat): void {
  const content = createReportExport(report, format, getOwnerId())
  if (content === null) return
  const isDrive = report.schema === 'cipherspan-drive-cleanup-report'
  const name = isDrive ? 'cipherspan-drive-cleanup-report' : 'cipherspan-cleanup-report'
  if (format === 'json') downloadJson(`${name}.json`, content)
  else downloadCsv(`${name}.csv`, content)
}

function toRows(report: AnyCleanupReport): (string | number)[][] {
  if (report.schema === 'cipherspan-drive-cleanup-report') {
    return report.files.map((file) => [
      'Google Drive',
      report.sessionId,
      report.startedAt,
      file.name,
      file.relativePath,
      file.fileId,
      file.groupId,
      file.masterPath,
      file.sizeBytes,
      file.outcome,
      file.reason ?? '',
      file.finishedAt ?? '',
    ])
  }
  return report.files.map((file) => [
    'This computer',
    report.sessionId,
    report.startedAt,
    file.name,
    file.relativePath,
    file.fileId,
    file.groupId,
    file.retainedPath,
    file.sizeBytes,
    file.outcome,
    file.reason ?? '',
    file.finishedAt ?? '',
  ])
}

function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return rows.map((row) => row.map(toCell).join(',')).join('\r\n')
}

function toCell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  // A spreadsheet would run a file name like "=HYPERLINK(...)" as a formula.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${text.replaceAll('"', '""')}"`
}
