import { useMemo, useState } from 'react'

import { OUTCOME_LABELS, REASON_LABELS } from '@/components/cleanup/cleanup-labels'
import { TablePagination } from '@/components/scanner/table-pagination'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CleanupFileRecord, CleanupOutcome } from '@/types'

const PAGE_SIZE = 25

/** Problems first, because they are what the user has to act on. */
const PRIORITY: Record<CleanupOutcome, number> = {
  interrupted: 0,
  failed: 1,
  skipped: 2,
  'not-processed': 3,
  deleted: 4,
}

function describe({ outcome, reason, temporaryName }: CleanupFileRecord): string | null {
  if (outcome === 'interrupted') {
    return `The page was closed while this file was being deleted. If the file is missing, look for "${temporaryName}" in the same folder.`
  }
  if (!reason) return null
  return temporaryName
    ? `${REASON_LABELS[reason]} Look for "${temporaryName}" in the same folder.`
    : REASON_LABELS[reason]
}

interface CleanupFileResultsProps {
  files: readonly CleanupFileRecord[]
  rootName: string
}

export function CleanupFileResults({ files, rootName }: CleanupFileResultsProps) {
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
          const isProblem = PRIORITY[file.outcome] < PRIORITY['not-processed']
          const description = describe(file)
          return (
            <li
              key={file.fileId}
              className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:justify-between sm:gap-6"
            >
              <div className="min-w-0">
                <p className="break-all">
                  {rootName}/{file.relativePath}
                </p>
                <p className="mt-0.5 break-all text-muted-foreground">
                  {formatBytes(file.sizeBytes)}, you kept {file.retainedPath}
                </p>
                {description && <p className="mt-1 leading-relaxed">{description}</p>}
              </div>
              <p className={cn('shrink-0 font-medium', isProblem && 'text-destructive')}>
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
