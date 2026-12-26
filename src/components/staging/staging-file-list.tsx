import { useMemo, useState } from 'react'

import { TablePagination } from '@/components/scanner/table-pagination'
import { StagingFileRow, type FileRole } from '@/components/staging/staging-file-row'
import { Card } from '@/components/ui/card'
import { isRemovable, listSelectedFiles, type ReviewContext } from '@/core/staging/smart-review'
import { formatCount } from '@/lib/format'
import type { StagingDecision, StagingFile, StagingGroup } from '@/types'

const PAGE_SIZE = 25

interface StagingFileListProps {
  group: StagingGroup
  decision: StagingDecision | undefined
  context: ReviewContext
}

export function StagingFileList({ group, decision, context }: StagingFileListProps) {
  const [page, setPage] = useState(0)
  const start = page * PAGE_SIZE
  const suggestedId = group.recommendation?.fileId
  const removedIds = useMemo(
    () => new Set(listSelectedFiles(group, decision, context).map(({ id }) => id)),
    [group, decision, context],
  )
  const isDecided = removedIds.size > 0 || decision?.intent === 'excluded'
  const keptCount =
    group.files.filter(({ id }) => !context.removedIds.has(id)).length - removedIds.size
  // The suggested copy first. The user's choices don't move rows while they work.
  const files = useMemo(
    () =>
      group.files.toSorted((a, b) => Number(b.id === suggestedId) - Number(a.id === suggestedId)),
    [group, suggestedId],
  )

  function getRole(file: StagingFile): FileRole {
    if (context.removedIds.has(file.id)) return 'gone'
    if (removedIds.has(file.id)) return 'removed'
    if (!isRemovable(file, context.source)) return 'fixed'
    return isDecided ? 'kept' : 'open'
  }

  return (
    <Card className="overflow-hidden">
      <ul className="divide-y" aria-label="Copies of this file">
        {files.slice(start, start + PAGE_SIZE).map((file) => {
          const role = getRole(file)
          return (
            <StagingFileRow
              key={file.id}
              groupId={group.id}
              file={file}
              role={role}
              isLastKept={role !== 'removed' && keptCount === 1}
              isSuggested={file.id === suggestedId}
              canDecide={group.verification === 'verified'}
              context={context}
            />
          )
        })}
      </ul>
      {files.length > PAGE_SIZE && (
        <TablePagination
          label="Copies of this file"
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
