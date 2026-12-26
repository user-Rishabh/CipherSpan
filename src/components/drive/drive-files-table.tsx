import { useMemo, useState } from 'react'

import { CLASS_OPTIONS, describeSupport } from '@/components/drive/drive-labels'
import { DriveLink } from '@/components/drive/drive-link'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { Select } from '@/components/ui/select'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { cn } from '@/lib/utils'
import type { DriveSupport, FileNode } from '@/types'

type ClassFilter = 'all' | DriveSupport

const FILTERS: readonly { value: ClassFilter; label: string }[] = [
  { value: 'all', label: 'All files' },
  ...CLASS_OPTIONS,
]

const COMPARISON_COLUMN = {
  label: 'Can it be compared?',
  render: (file: FileNode) => <SupportCell file={file} />,
}

function isOfClass({ origin }: FileNode, value: DriveSupport): boolean {
  return origin.kind === 'google-drive' && origin.support === value
}

function SupportCell({ file: { name, origin } }: { file: FileNode }) {
  if (origin.kind !== 'google-drive') return <td />
  const { support, webViewLink } = origin
  const { label, detail } = describeSupport(origin)
  return (
    <td className="px-4 py-2.5">
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn('truncate', support !== 'comparable' && 'text-muted-foreground')}
          title={detail}
        >
          {label}
        </span>
        {webViewLink && <DriveLink name={name} href={webViewLink} />}
      </span>
    </td>
  )
}

export function DriveFilesTable({ files }: { files: readonly FileNode[] }) {
  const [filter, setFilter] = useState<ClassFilter>('all')
  const visible = useMemo(
    () => (filter === 'all' ? files : files.filter((file) => isOfClass(file, filter))),
    [files, filter],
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
      extraColumn={COMPARISON_COLUMN}
    >
      {select}
    </ScannedFilesTable>
  )
}
