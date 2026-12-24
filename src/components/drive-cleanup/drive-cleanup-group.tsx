import { useState } from 'react'

import { DriveLink } from '@/components/drive/drive-link'
import { Fingerprint } from '@/components/duplicates/fingerprint'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { isSelectable } from '@/core/drive-cleanup/drive-cleanup-plan'
import type { DriveCleanupFile, DriveCleanupGroup } from '@/core/drive-cleanup/drive-cleanup-types'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 25

function FileDetails({ file, sizeBytes }: { file: DriveCleanupFile; sizeBytes: number }) {
  return (
    <span className="block min-w-0 text-sm">
      <span className="block font-medium break-words">{file.name}</span>
      <span className="mt-0.5 block break-words text-muted-foreground">{getLocation(file)}</span>
      <span className="mt-0.5 block text-muted-foreground">
        {formatBytes(sizeBytes)}, modified{' '}
        {file.modifiedAt ? formatDateTime(file.modifiedAt) : 'at an unknown time'}
      </span>
      <span className="mt-0.5 block break-all text-muted-foreground">File ID: {file.driveFileId}</span>
    </span>
  )
}

interface DriveCleanupGroupCardProps {
  group: DriveCleanupGroup
  selection: ReadonlyMap<string, string>
}

export function DriveCleanupGroupCard({ group, selection }: DriveCleanupGroupCardProps) {
  const [page, setPage] = useState(0)
  const { master, candidates, approvalKey, sizeBytes, fingerprint, recommendation } = group
  const isSelected = (file: DriveCleanupFile) => selection.get(file.id) === approvalKey
  const selectable = candidates.filter(isSelectable)
  const areAllSelected = selectable.length > 0 && selectable.every(isSelected)
  const start = Math.min(page, Math.floor((candidates.length - 1) / PAGE_SIZE)) * PAGE_SIZE

  return (
    <Card role="group" aria-label={`Copies of ${master.name}`}>
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-semibold break-words">{master.name}</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Up to {formatBytes(selectable.length * sizeBytes)} recoverable
            </p>
          </div>
          {selectable.length > 0 && (
            <Button
              variant="outline"
              onClick={() =>
                driveCleanup.select(
                  selectable.map(({ id }) => id),
                  !areAllSelected,
                )
              }
            >
              {areAllSelected
                ? 'Clear This Group'
                : `Select ${selectable.length === 1 ? 'File' : `All ${formatCount(selectable.length)} Files`}`}
            </Button>
          )}
        </div>
        <div className="mt-4">
          <Fingerprint {...fingerprint} isVerified />
        </div>
        {recommendation?.fileId && recommendation.fileId !== master.id && (
          <p className="mt-4 text-sm text-destructive">
            You are keeping a different file from the recommended one.
          </p>
        )}
      </div>

      <div className="flex items-start justify-between gap-3 border-t border-l-4 border-l-success bg-success/5 px-5 py-4">
        <div className="min-w-0">
          <p className="mb-1 text-sm font-medium text-success">Master copy, will be kept</p>
          <FileDetails file={master} sizeBytes={sizeBytes} />
          {master.ownedByMe === false && (
            <p className="mt-2 text-sm text-destructive">
              This file belongs to someone else, who can change it, delete it or stop sharing it.
              Consider keeping a file of your own instead.
            </p>
          )}
        </div>
        {master.webViewLink && <DriveLink name={master.name} href={master.webViewLink} />}
      </div>

      <ul className="divide-y border-t" aria-label="Files that can be moved to the trash">
        {candidates.slice(start, start + PAGE_SIZE).map((file) => {
          const checked = isSelected(file)
          const canSelect = isSelectable(file)
          return (
            <li
              key={file.id}
              className={cn(
                'flex items-start justify-between gap-3 border-l-4 border-l-transparent px-5 py-4 last:rounded-b-lg',
                checked && 'border-l-destructive bg-destructive/5',
              )}
            >
              <label className={cn('flex min-w-0 gap-3', canSelect && 'cursor-pointer')}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!canSelect}
                  onChange={() => driveCleanup.select([file.id], !checked)}
                  className="mt-0.5 size-4 shrink-0 accent-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                />
                <span className="min-w-0">
                  <span
                    className={cn(
                      'mb-1 block text-sm font-medium',
                      checked ? 'text-destructive' : 'text-muted-foreground',
                    )}
                  >
                    {!canSelect
                      ? "Belongs to someone else, so you can't move it to the trash"
                      : checked
                        ? 'Selected for the trash'
                        : 'Not selected'}
                  </span>
                  <FileDetails file={file} sizeBytes={sizeBytes} />
                </span>
              </label>
              {file.webViewLink && <DriveLink name={file.name} href={file.webViewLink} />}
            </li>
          )
        })}
      </ul>
      {candidates.length > PAGE_SIZE && (
        <TablePagination
          label={`Copies of ${master.name}`}
          page={start / PAGE_SIZE}
          pageSize={PAGE_SIZE}
          total={candidates.length}
          totalLabel={`${formatCount(candidates.length)} files`}
          onPageChange={setPage}
        />
      )}
    </Card>
  )
}
