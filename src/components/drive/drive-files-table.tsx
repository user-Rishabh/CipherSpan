import { ExternalLink } from 'lucide-react'
import { useMemo, useState } from 'react'

import { SUPPORT_DETAILS, SUPPORT_LABELS } from '@/components/drive/drive-labels'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { Select } from '@/components/ui/select'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { cn } from '@/lib/utils'
import type { FileNode } from '@/types'

type SupportFilter = 'all' | 'supported' | 'unsupported'

const FILTERS: readonly { value: SupportFilter; label: string }[] = [
  { value: 'all', label: 'All files' },
  { value: 'supported', label: 'Supported' },
  { value: 'unsupported', label: 'Unsupported' },
]

const COMPARISON_COLUMN = {
  label: 'Comparison',
  render: (file: FileNode) => <SupportCell file={file} />,
}

function isSupported({ origin }: FileNode): boolean {
  return origin.kind === 'google-drive' && origin.support === 'comparable'
}

function SupportCell({ file: { name, origin } }: { file: FileNode }) {
  if (origin.kind !== 'google-drive') return <td />
  const { support, webViewLink } = origin
  return (
    <td className="px-4 py-2.5">
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn('truncate', support !== 'comparable' && 'text-muted-foreground')}
          title={SUPPORT_DETAILS[support]}
        >
          {SUPPORT_LABELS[support]}
        </span>
        {webViewLink && (
          <a
            href={webViewLink}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${name} in Google Drive`}
            title="Open in Google Drive"
            className="shrink-0 rounded-sm p-1 text-muted-foreground outline-none hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </span>
    </td>
  )
}

export function DriveFilesTable({ files }: { files: readonly FileNode[] }) {
  const [filter, setFilter] = useState<SupportFilter>('all')
  const visible = useMemo(
    () =>
      filter === 'all'
        ? files
        : files.filter((file) => isSupported(file) === (filter === 'supported')),
    [files, filter],
  )
  const select = (
    <Select
      value={filter}
      options={FILTERS}
      label="Filter by comparison support"
      className="sm:w-40"
      onChange={setFilter}
    />
  )

  return (
    <ScannedFilesTable
      // A shorter list must not stay on a page that no longer exists.
      key={filter}
      files={visible}
      rootName={MY_DRIVE}
      title="Drive files"
      emptyDescription={
        filter === 'all'
          ? 'Your Google Drive has no files outside the trash.'
          : 'No files match this filter.'
      }
      extraColumn={COMPARISON_COLUMN}
    >
      {select}
    </ScannedFilesTable>
  )
}
