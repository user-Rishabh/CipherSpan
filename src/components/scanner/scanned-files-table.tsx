import { FileSearch, FolderOpen } from 'lucide-react'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'

import { HashCell, hasTechnicalInfo } from '@/components/scanner/hash-cell'
import { SortableHeader } from '@/components/scanner/sortable-header'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import {
  describeFileType,
  filterFiles,
  getLocation,
  sortFiles,
  type FileSort,
  type FileSortKey,
} from '@/lib/file-list'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { FileNode } from '@/types'

const PAGE_SIZE = 50

const COLUMNS: readonly { key: FileSortKey; label: string; numeric?: boolean }[] = [
  { key: 'name', label: 'File name' },
  { key: 'location', label: 'Location' },
  { key: 'type', label: 'Type' },
  { key: 'size', label: 'Size', numeric: true },
  { key: 'modified', label: 'Last modified' },
]

/** Sizes and dates are most useful largest or newest first. */
function firstDirection(key: FileSortKey): FileSort['direction'] {
  return key === 'size' || key === 'modified' ? 'descending' : 'ascending'
}

/** Last column of the table. Technical details replace it while the user asks for them. */
interface ExtraColumn {
  label: string
  /** Renders a complete table cell. */
  render: (file: FileNode) => ReactNode
}

const TECHNICAL_COLUMN: ExtraColumn = {
  label: 'Technical details',
  render: (file) => <HashCell file={file} />,
}

interface FileRowProps {
  file: FileNode
  rootName: string
  extraColumn: ExtraColumn | null
}

function FileRow({ file, rootName, extraColumn }: FileRowProps) {
  const location = getLocation(file) || rootName
  return (
    <tr className="hover:bg-muted/50">
      <td className="truncate py-2.5 pr-4 pl-5 font-medium" title={file.name}>
        {file.name}
      </td>
      <td className="truncate px-4 py-2.5 text-muted-foreground" title={location}>
        {location}
      </td>
      <td
        className="truncate px-4 py-2.5 text-muted-foreground"
        title={file.mimeType ?? 'Unknown type'}
      >
        {describeFileType(file)}
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums">
        {file.sizeBytes === null ? 'Unknown' : formatBytes(file.sizeBytes)}
      </td>
      <td className="truncate py-2.5 pr-5 pl-4 text-muted-foreground tabular-nums">
        {file.modifiedAt ? formatDateTime(file.modifiedAt) : 'Unknown'}
      </td>
      {extraColumn?.render(file)}
    </tr>
  )
}

interface ScannedFilesTableProps {
  files: readonly FileNode[]
  rootName: string
  title?: string
  emptyDescription?: string
  extraColumn?: ExtraColumn
  /** Controls shown next to the search field. */
  children?: ReactNode
}

export function ScannedFilesTable({
  files,
  rootName,
  title = 'All files',
  emptyDescription = `No readable files were found in "${rootName}". Choose another folder.`,
  extraColumn,
  children,
}: ScannedFilesTableProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<FileSort>({ key: 'size', direction: 'descending' })
  const [page, setPage] = useState(0)
  const [showsTechnical, setShowsTechnical] = useState(false)

  // Typing and header clicks stay responsive while a long list is recalculated.
  const deferredQuery = useDeferredValue(query)
  const deferredSort = useDeferredValue(sort)
  const sorted = useMemo(() => sortFiles(files, deferredSort), [files, deferredSort])
  const matches = useMemo(() => filterFiles(sorted, deferredQuery), [sorted, deferredQuery])
  const canShowTechnical = useMemo(() => files.some(hasTechnicalInfo), [files])
  const lastColumn = showsTechnical && canShowTechnical ? TECHNICAL_COLUMN : (extraColumn ?? null)
  const isUpdating = query !== deferredQuery || sort !== deferredSort

  function changeSort(key: FileSortKey) {
    setPage(0)
    setSort((current) => {
      if (current.key !== key) return { key, direction: firstDirection(key) }
      return { key, direction: current.direction === 'ascending' ? 'descending' : 'ascending' }
    })
  }

  if (files.length === 0) {
    return (
      <div className="space-y-3">
        {/* Kept in place, because a filter here may be the reason for the empty list. */}
        {children}
        <Card>
          <EmptyState icon={FolderOpen} title="No files found" description={emptyDescription} />
        </Card>
      </div>
    )
  }

  const start = page * PAGE_SIZE

  return (
    <section aria-labelledby="files-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="files-heading" className="font-semibold">
          {title}
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          {children}
          <SearchInput
            value={query}
            label="Search by name or location"
            className="sm:w-72"
            onChange={(value) => {
              setQuery(value)
              setPage(0)
            }}
          />
        </div>
      </div>

      <Card className="mt-3 overflow-hidden">
        {matches.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title="No matching files"
            description="Try a shorter word, or part of a folder name."
          />
        ) : (
          <div
            className={cn('overflow-x-auto transition-opacity', isUpdating && 'opacity-60')}
            aria-busy={isUpdating}
          >
            <table className="w-full min-w-[60rem] table-fixed text-left text-sm">
              <colgroup>
                <col />
                <col />
                <col className="w-32" />
                <col className="w-28" />
                <col className="w-52" />
                {lastColumn && <col className="w-52" />}
              </colgroup>
              <thead className="border-b bg-muted/60">
                <tr>
                  {COLUMNS.map(({ key, label, numeric }) => (
                    <SortableHeader
                      key={key}
                      label={label}
                      numeric={numeric}
                      direction={sort.key === key ? sort.direction : null}
                      onSort={() => changeSort(key)}
                    />
                  ))}
                  {lastColumn && (
                    <th scope="col" className="px-4 font-medium">
                      {lastColumn.label}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {matches.slice(start, start + PAGE_SIZE).map((file) => (
                  <FileRow key={file.id} file={file} rootName={rootName} extraColumn={lastColumn} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <TablePagination
          label="File list pages"
          page={page}
          pageSize={PAGE_SIZE}
          total={matches.length}
          totalLabel={
            deferredQuery.trim()
              ? `${formatCount(matches.length)} of ${formatCount(files.length)} files`
              : `${formatCount(files.length)} ${files.length === 1 ? 'file' : 'files'}`
          }
          onPageChange={setPage}
        />
      </Card>
      {canShowTechnical && (
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={showsTechnical}
            onChange={(event) => setShowsTechnical(event.target.checked)}
            className="size-4 accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          />
          Show technical details
        </label>
      )}
    </section>
  )
}
