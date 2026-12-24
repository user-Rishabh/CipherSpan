import { useState } from 'react'

import { Fingerprint } from '@/components/duplicates/fingerprint'
import { TablePagination } from '@/components/scanner/table-pagination'
import { CONFIDENCE_LABELS } from '@/components/staging/recommendation-labels'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { CleanupGroup } from '@/core/cleanup/cleanup-types'
import { cleanup } from '@/hooks/use-cleanup'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { FileNode } from '@/types'

const PAGE_SIZE = 25

function FileDetails({ file, rootName }: { file: FileNode; rootName: string }) {
  return (
    <span className="block min-w-0 text-sm">
      <span className="block font-medium break-words">{file.name}</span>
      <span className="mt-0.5 block break-words text-muted-foreground">
        {rootName}/{file.relativePath}
      </span>
      <span className="mt-0.5 block text-muted-foreground">
        {formatBytes(file.sizeBytes ?? 0)}
        {file.modifiedAt && `, modified ${formatDateTime(file.modifiedAt)}`}
      </span>
    </span>
  )
}

function Recommendation({ group }: { group: CleanupGroup }) {
  const { recommendation, retained } = group
  if (!recommendation?.fileId) return null
  const isFollowed = recommendation.fileId === retained.id
  return (
    <div className="mt-4 text-sm">
      <p className={cn(!isFollowed && 'text-destructive')}>
        {isFollowed
          ? 'You are keeping the recommended copy.'
          : 'You are keeping a different copy from the recommended one.'}{' '}
        <span className="text-muted-foreground">
          {CONFIDENCE_LABELS[recommendation.confidence]}
        </span>
      </p>
      <ul className="mt-1 list-disc pl-5 text-muted-foreground">
        {[...recommendation.reasons, ...recommendation.cautions].map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </div>
  )
}

interface CleanupGroupCardProps {
  group: CleanupGroup
  selection: ReadonlyMap<string, string>
  rootName: string
}

export function CleanupGroupCard({ group, selection, rootName }: CleanupGroupCardProps) {
  const [page, setPage] = useState(0)
  const { retained, candidates, approvalKey, sizeBytes } = group
  const isSelected = (file: FileNode) => selection.get(file.id) === approvalKey
  const areAllSelected = candidates.every(isSelected)
  const start = Math.min(page, Math.floor((candidates.length - 1) / PAGE_SIZE)) * PAGE_SIZE

  return (
    <Card role="group" aria-label={`Copies of ${retained.name}`}>
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-semibold break-words">{retained.name}</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Up to {formatBytes(candidates.length * sizeBytes)} recoverable
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() =>
              cleanup.select(
                candidates.map(({ id }) => id),
                !areAllSelected,
              )
            }
          >
            {areAllSelected
              ? 'Clear This Group'
              : `Select ${candidates.length === 1 ? 'File' : `All ${formatCount(candidates.length)} Files`}`}
          </Button>
        </div>
        <div className="mt-4">
          <Fingerprint sha256={group.sha256} isVerified />
        </div>
        <Recommendation group={group} />
      </div>

      <div className="border-t border-l-4 border-l-success bg-success/5 px-5 py-4">
        <p className="mb-1 text-sm font-medium text-success">Will be kept</p>
        <FileDetails file={retained} rootName={rootName} />
      </div>
      <ul className="divide-y border-t" aria-label="Files that can be deleted">
        {candidates.slice(start, start + PAGE_SIZE).map((file) => {
          const checked = isSelected(file)
          return (
            <li
              key={file.id}
              className={cn(
                'border-l-4 border-l-transparent last:rounded-b-lg',
                checked && 'border-l-destructive bg-destructive/5',
              )}
            >
              <label className="flex cursor-pointer gap-3 px-5 py-4">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => cleanup.select([file.id], !checked)}
                  className="mt-0.5 size-4 shrink-0 accent-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                />
                <span className="min-w-0">
                  <span
                    className={cn(
                      'mb-1 block text-sm font-medium',
                      checked ? 'text-destructive' : 'text-muted-foreground',
                    )}
                  >
                    {checked ? 'Selected for deletion' : 'Not selected'}
                  </span>
                  <FileDetails file={file} rootName={rootName} />
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      {candidates.length > PAGE_SIZE && (
        <TablePagination
          label={`Copies of ${retained.name}`}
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
