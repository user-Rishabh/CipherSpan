import { useState } from 'react'

import { DriveLink } from '@/components/drive/drive-link'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Card } from '@/components/ui/card'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import type { FileNode } from '@/types'

/** Some groups, such as empty files, can hold thousands of copies. */
const PAGE_SIZE = 25

function FileRow({ file, rootName }: { file: FileNode; rootName: string }) {
  const webViewLink = file.origin.kind === 'google-drive' ? file.origin.webViewLink : null
  const location = getLocation(file) || rootName
  return (
    <tr>
      <td className="py-2.5 pr-4 pl-4 font-medium">
        <span className="flex items-center gap-1">
          <span className="truncate" title={file.name}>
            {file.name}
          </span>
          {webViewLink && <DriveLink name={file.name} href={webViewLink} />}
        </span>
      </td>
      <td className="truncate px-4 py-2.5 text-muted-foreground" title={location}>
        {location}
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums">
        {file.sizeBytes === null ? 'Unknown' : formatBytes(file.sizeBytes)}
      </td>
      <td className="truncate px-4 py-2.5 text-muted-foreground tabular-nums">
        {file.modifiedAt ? formatDateTime(file.modifiedAt) : 'Unknown'}
      </td>
    </tr>
  )
}

interface DuplicateFileTableProps {
  files: readonly FileNode[]
  rootName: string
}

export function DuplicateFileTable({ files, rootName }: DuplicateFileTableProps) {
  const [page, setPage] = useState(0)
  const start = page * PAGE_SIZE

  return (
    <Card className="mt-4 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] table-fixed text-left text-sm">
          <colgroup>
            <col />
            <col />
            <col className="w-28" />
            <col className="w-52" />
          </colgroup>
          <thead className="border-b bg-muted/60">
            <tr className="[&_th]:px-4 [&_th]:py-2.5 [&_th]:font-medium">
              <th scope="col">File name</th>
              <th scope="col">Location</th>
              <th scope="col" className="text-right">
                Size
              </th>
              <th scope="col">Last modified</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {files.slice(start, start + PAGE_SIZE).map((file) => (
              <FileRow key={file.id} file={file} rootName={rootName} />
            ))}
          </tbody>
        </table>
      </div>
      {files.length > PAGE_SIZE && (
        <TablePagination
          label="Copies in this group"
          page={page}
          pageSize={PAGE_SIZE}
          total={files.length}
          totalLabel={`${formatCount(files.length)} copies`}
          onPageChange={setPage}
        />
      )}
    </Card>
  )
}
