import { useMemo, useState } from 'react'

import { TablePagination } from '@/components/scanner/table-pagination'
import { StagingFileRow, type FileRole } from '@/components/staging/staging-file-row'
import { Card } from '@/components/ui/card'
import { formatCount } from '@/lib/format'
import type { StagingDecision, StagingGroup } from '@/types'

const PAGE_SIZE = 25

interface StagingFileListProps {
  group: StagingGroup
  decision: StagingDecision | undefined
  /** Whether the whole group is left out of the plan. */
  isExcluded: boolean
  rootName: string
}

export function StagingFileList({ group, decision, isExcluded, rootName }: StagingFileListProps) {
  const [page, setPage] = useState(0)
  const start = page * PAGE_SIZE
  const retainedId = decision?.retainedFileId ?? null
  const excludedIds = useMemo(() => new Set(decision?.excludedFileIds), [decision])
  const recommendation = group.recommendation
  const assessments = useMemo(
    () => new Map(recommendation?.candidates.map((candidate) => [candidate.fileId, candidate])),
    [recommendation],
  )

  function getRole(fileId: string): FileRole {
    if (isExcluded || excludedIds.has(fileId)) return 'excluded'
    if (retainedId === null) return 'undecided'
    return fileId === retainedId ? 'retained' : 'candidate'
  }

  return (
    <Card className="mt-4 overflow-hidden">
      <ul className="divide-y" aria-label="Files in this group">
        {group.files.slice(start, start + PAGE_SIZE).map((file) => (
          <StagingFileRow
            key={file.id}
            groupId={group.id}
            file={file}
            role={getRole(file.id)}
            isRetained={file.id === retainedId}
            isRecommended={file.id === recommendation?.fileId}
            assessment={assessments.get(file.id)}
            isGroupExcluded={isExcluded}
            isVerified={group.verification === 'verified'}
            rootName={rootName}
          />
        ))}
      </ul>
      {group.files.length > PAGE_SIZE && (
        <TablePagination
          label="Files in this group"
          page={page}
          pageSize={PAGE_SIZE}
          total={group.files.length}
          totalLabel={`${formatCount(group.files.length)} copies`}
          onPageChange={setPage}
        />
      )}
    </Card>
  )
}
