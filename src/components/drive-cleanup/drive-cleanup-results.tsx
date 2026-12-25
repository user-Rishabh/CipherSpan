import { useMemo, useState } from 'react'

import { OUTCOME_LABELS, REASON_LABELS } from '@/components/drive-cleanup/drive-cleanup-labels'
import { TablePagination } from '@/components/scanner/table-pagination'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DriveCleanupFileRecord, DriveCleanupOutcome } from '@/types'

const PAGE_SIZE = 25

/** Problems first, because they are what the user has to act on. */
const PRIORITY: Record<DriveCleanupOutcome, number> = {
  unknown: 0,
  failed: 1,
  skipped: 2,
  'not-processed': 3,
  trashed: 4,
}

function describe({ outcome, reason }: DriveCleanupFileRecord): string | null {
  if (outcome === 'unknown') {
    return 'Google was asked to move the file, but its answer was lost. Check the trash in Google Drive.'
  }
  return reason && REASON_LABELS[reason]
}

/** The audit details of one file. */
function listDetails(file: DriveCleanupFileRecord): readonly (readonly [string, string])[] {
  const isLocalMaster = file.masterSource === 'local'
  return [
    ['Size', formatBytes(file.sizeBytes)],
    ['Drive file ID', file.fileId],
    [
      'Master copy',
      isLocalMaster
        ? `${file.masterPath}, on this computer`
        : `${file.masterPath} (${file.masterFileId})`,
    ],
    ['Duplicate group', file.groupId],
    ['Time', file.finishedAt ? formatDateTime(file.finishedAt) : 'Not finished'],
  ]
}

export function DriveCleanupResults({ files }: { files: readonly DriveCleanupFileRecord[] }) {
  const [page, setPage] = useState(0)
  const sorted = useMemo(
    () => files.toSorted((a, b) => PRIORITY[a.outcome] - PRIORITY[b.outcome] || a.order - b.order),
    [files],
  )
  const start = page * PAGE_SIZE

  return (
    <div className="border-t">
      <ul className="divide-y" aria-label="Results for each file">
        {sorted.slice(start, start + PAGE_SIZE).map((file) => {
          const description = describe(file)
          return (
            <li
              key={file.fileId}
              className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:justify-between sm:gap-6"
            >
              <div className="min-w-0">
                <p className="font-medium break-all">{file.relativePath}</p>
                <dl className="mt-1 grid gap-x-3 text-muted-foreground sm:grid-cols-[auto_1fr]">
                  {listDetails(file).map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt>{label}</dt>
                      <dd className="break-all max-sm:mb-1">{value}</dd>
                    </div>
                  ))}
                </dl>
                {description && <p className="mt-1 leading-relaxed">{description}</p>}
              </div>
              <p
                className={cn(
                  'shrink-0 font-medium',
                  PRIORITY[file.outcome] < PRIORITY['not-processed'] && 'text-destructive',
                )}
              >
                {OUTCOME_LABELS[file.outcome]}
              </p>
            </li>
          )
        })}
      </ul>
      {files.length > PAGE_SIZE && (
        <TablePagination
          label="Result pages"
          page={page}
          pageSize={PAGE_SIZE}
          total={files.length}
          totalLabel={`${formatCount(files.length)} files`}
          onPageChange={setPage}
        />
      )}
    </div>
  )
}
