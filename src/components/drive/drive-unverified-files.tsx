import { useMemo, useState } from 'react'

import { UNVERIFIED_REASONS } from '@/components/drive/drive-labels'
import { DriveLink } from '@/components/drive/drive-link'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { Select } from '@/components/ui/select'
import type { UnverifiedFile } from '@/core/drive/drive-duplicates'
import { MY_DRIVE } from '@/core/drive/drive-index'
import type { FileNode } from '@/types'

type KindFilter = 'all' | 'workspace' | 'other'

const FILTERS: readonly { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'All files' },
  { value: 'workspace', label: 'Google Docs, Sheets, Slides' },
  { value: 'other', label: 'Other files' },
]

/** Files that are neither called duplicates nor cleared, each with the reason. */
export function DriveUnverifiedFiles({ unverified }: { unverified: readonly UnverifiedFile[] }) {
  const [filter, setFilter] = useState<KindFilter>('all')
  const files = useMemo(
    () =>
      unverified
        .filter(
          ({ reason }) =>
            filter === 'all' || (reason === 'google-workspace') === (filter === 'workspace'),
        )
        .map(({ file }) => file),
    [unverified, filter],
  )
  const reasonColumn = useMemo(() => {
    const reasons = new Map(unverified.map(({ file, reason }) => [file.id, reason]))
    return {
      label: 'Reason',
      render: (file: FileNode) => {
        const reason = reasons.get(file.id)
        const text = reason ? UNVERIFIED_REASONS[reason] : ''
        const link = file.origin.kind === 'google-drive' ? file.origin.webViewLink : null
        return (
          <td className="px-4 py-2.5">
            <span className="flex items-center justify-between gap-2 text-muted-foreground">
              <span>{text}</span>
              {link && <DriveLink name={file.name} href={link} />}
            </span>
          </td>
        )
      },
    }
  }, [unverified])

  if (unverified.length === 0) return null
  return (
    <ScannedFilesTable
      key={filter}
      files={files}
      rootName={MY_DRIVE}
      title="Match not confirmed"
      emptyDescription="No files match this filter."
      extraColumn={reasonColumn}
    >
      <Select
        value={filter}
        options={FILTERS}
        label="Filter by kind of file"
        className="sm:w-60"
        onChange={setFilter}
      />
    </ScannedFilesTable>
  )
}
