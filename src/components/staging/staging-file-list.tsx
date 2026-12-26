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
  const { recommendation } = group
  const isKeepingAll = decision?.intent === 'excluded'
  const retainedId = isKeepingAll ? null : (decision?.retainedFileId ?? null)
  const selectedIds = useMemo(
    () => new Set(listSelectedFiles(group, decision, context).map(({ id }) => id)),
    [group, decision, context],
  )
  const assessments = useMemo(
    () => new Map(recommendation?.candidates.map((candidate) => [candidate.fileId, candidate])),
    [recommendation],
  )
  // The suggested copy first. The user's choices don't move rows while they work.
  const files = useMemo(
    () =>
      group.files.toSorted(
        (a, b) => Number(b.id === recommendation?.fileId) - Number(a.id === recommendation?.fileId),
      ),
    [group, recommendation],
  )

  function getRole(file: StagingFile): FileRole {
    if (context.removedIds.has(file.id)) return 'gone'
    if (isKeepingAll || file.id === retainedId) return 'retained'
    if (selectedIds.has(file.id)) return 'selected'
    if (!isRemovable(file, context.source)) return 'fixed'
    return retainedId === null ? 'undecided' : 'unselected'
  }

  return (
    <Card className="mt-4 overflow-hidden">
      <ul className="divide-y" aria-label="Files in this group">
        {files.slice(start, start + PAGE_SIZE).map((file) => (
          <StagingFileRow
            key={file.id}
            groupId={group.id}
            file={file}
            role={getRole(file)}
            isChosen={file.id === retainedId}
            canSelect={
              group.verification === 'verified' &&
              (retainedId ?? recommendation?.fileId ?? file.id) !== file.id
            }
            isRecommended={file.id === recommendation?.fileId}
            assessment={assessments.get(file.id)}
            isKeepingAll={isKeepingAll}
            isVerified={group.verification === 'verified'}
            context={context}
          />
        ))}
      </ul>
      {files.length > PAGE_SIZE && (
        <TablePagination
          label="Files in this group"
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
