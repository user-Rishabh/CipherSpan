import { FileSearch, FolderOpen, Search } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'

import { HashCell } from '@/components/scanner/hash-cell'
import { SortableHeader } from '@/components/scanner/sortable-header'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { filterFiles, getLocation, sortFiles, type FileSort, type FileSortKey } from '@/lib/file-list'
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

interface FileRowProps {
  file: FileNode
  rootName: string
  showHash: boolean
}

function FileRow({ file, rootName, showHash }: FileRowProps) {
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
        {file.extension?.toUpperCase() ?? 'File'}
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums">
        {file.sizeBytes === null ? 'Unknown' : formatBytes(file.sizeBytes)}
      </td>
      <td className="truncate py-2.5 pr-5 pl-4 text-muted-foreground tabular-nums">
        {file.modifiedAt ? formatDateTime(file.modifiedAt) : 'Unknown'}
      </td>
      {showHash && <HashCell file={file} />}
    </tr>
  )
}

interface ScannedFilesTableProps {
  files: readonly FileNode[]
  rootName: string
}

export function ScannedFilesTable({ files, rootName }: ScannedFilesTableProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<FileSort>({ key: 'size', direction: 'descending' })
  const [page, setPage] = useState(0)

  // Typing and header clicks stay responsive while a long list is recalculated.
  const deferredQuery = useDeferredValue(query)
  const deferredSort = useDeferredValue(sort)
  const sorted = useMemo(() => sortFiles(files, deferredSort), [files, deferredSort])
  const matches = useMemo(() => filterFiles(sorted, deferredQuery), [sorted, deferredQuery])
  const showHashes = useMemo(() => files.some((file) => file.hashStatus !== 'pending'), [files])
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
      <Card>
        <EmptyState
          icon={FolderOpen}
          title="No files found"
          description={`No readable files were found in "${rootName}". Select another folder to scan.`}
        />
      </Card>
    )
  }

  const start = page * PAGE_SIZE

  return (
    <section aria-labelledby="files-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="files-heading" className="font-semibold">
          Scanned files
        </h2>
        <div className="relative sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
            aria-label="Search by name or location"
            placeholder="Search by name or location"
            className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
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
                <col className="w-24" />
                <col className="w-28" />
                <col className="w-52" />
                {showHashes && <col className="w-44" />}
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
                  {showHashes && (
                    <th scope="col" className="px-4 font-medium">
                      SHA-256
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {matches.slice(start, start + PAGE_SIZE).map((file) => (
                  <FileRow key={file.id} file={file} rootName={rootName} showHash={showHashes} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <TablePagination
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
    </section>
  )
}
