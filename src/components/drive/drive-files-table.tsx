import { useMemo, useState } from 'react'

import { CLASS_OPTIONS, describeSupport, UNVERIFIED_REASONS } from '@/components/drive/drive-labels'
import { DriveLink } from '@/components/drive/drive-link'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { Select } from '@/components/ui/select'
import { MY_DRIVE } from '@/core/drive/drive-index'
import type { DriveCoverage } from '@/lib/drive-coverage'
import { cn } from '@/lib/utils'
import type { UnverifiedReason } from '@/core/drive/drive-duplicates'
import type { DriveSupport, FileNode } from '@/types'

type ClassFilter = 'all' | DriveSupport

const FILTERS: readonly { value: ClassFilter; label: string }[] = [
  { value: 'all', label: 'All files' },
  ...CLASS_OPTIONS,
]

function isOfClass({ origin }: FileNode, value: DriveSupport): boolean {
  return origin.kind === 'google-drive' && origin.support === value
}

interface SupportCellProps {
  file: FileNode
  /** Why the comparison came to no answer for this file, if it didn't. */
  problem: UnverifiedReason | undefined
}

function SupportCell({ file: { name, origin }, problem }: SupportCellProps) {
  if (origin.kind !== 'google-drive') return <td />
  const { support, webViewLink } = origin
  const hasFailed = support === 'comparable' && problem !== undefined
  const { label, detail } = hasFailed
    ? { label: 'No, too few details', detail: UNVERIFIED_REASONS[problem] }
    : describeSupport(origin)
  return (
    <td className="px-4 py-2.5">
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'truncate',
            (support !== 'comparable' || hasFailed) && 'text-muted-foreground',
          )}
          title={detail}
        >
          {label}
        </span>
        {webViewLink && <DriveLink name={name} href={webViewLink} />}
      </span>
    </td>
  )
}

interface DriveFilesTableProps {
  files: readonly FileNode[]
  unresolved?: DriveCoverage['unresolved']
}

export function DriveFilesTable({ files, unresolved }: DriveFilesTableProps) {
  const [filter, setFilter] = useState<ClassFilter>('all')
  const visible = useMemo(
    () => (filter === 'all' ? files : files.filter((file) => isOfClass(file, filter))),
    [files, filter],
  )
  const column = useMemo(
    () => ({
      label: 'Can it be compared?',
      render: (file: FileNode) => <SupportCell file={file} problem={unresolved?.get(file.id)} />,
    }),
    [unresolved],
  )
  const select = (
    <Select
      value={filter}
      options={FILTERS}
      label="Filter by kind of file"
      className="sm:w-60"
      onChange={setFilter}
    />
  )

  return (
    <ScannedFilesTable
      // A shorter list must not stay on a page that no longer exists.
      key={filter}
      files={visible}
      rootName={MY_DRIVE}
      title="All files"
      emptyDescription={
        filter === 'all'
          ? 'Your Google Drive has no files outside its Trash.'
          : 'No files match this filter.'
      }
      extraColumn={column}
    >
      {select}
    </ScannedFilesTable>
  )
}
