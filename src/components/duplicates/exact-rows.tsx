import { useMemo } from 'react'

import { DuplicateFileTable } from '@/components/duplicates/duplicate-file-table'
import { FoundCard } from '@/components/duplicates/found-card'
import { MatchDetails } from '@/components/duplicates/match-details'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import { calculateRecoverableBytes } from '@/core/deduplication/storage-calculator'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { useDeletedIds } from '@/hooks/use-cleanup'
import { useTrashedIds } from '@/hooks/use-drive-cleanup'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { useScannerState } from '@/hooks/use-local-scanner'
import { listDriveIds } from '@/lib/file-list'
import { formatBytes, formatCount } from '@/lib/format'
import type { FoundRow } from '@/lib/found-list'
import type { DuplicateGroup, FileNode } from '@/types'

interface ExactCopies {
  group: DuplicateGroup
  /** Files that are still there. At least two. */
  files: readonly FileNode[]
  first: FileNode
  isDrive: boolean
  bytes: number
}

interface ExactCardProps extends ExactCopies {
  rootName: string
  expanded: boolean
  onToggle: () => void
}

function ExactCard({
  group,
  files,
  first,
  isDrive,
  bytes,
  rootName,
  expanded,
  onToggle,
}: ExactCardProps) {
  const isVerified = group.verification === 'verified'
  return (
    <FoundCard
      file={first}
      type="exact"
      summary={`${isDrive ? 'Google Drive' : 'My Computer'}, ${formatCount(files.length)} copies, ${formatBytes(group.sizeBytes)} each`}
      reason={
        isVerified
          ? `Everything inside is the same. You could free up ${formatBytes(bytes)}.`
          : "Match not confirmed, so these files can't be removed."
      }
      expanded={expanded}
      onToggle={onToggle}
    >
      <div className="px-5 py-4">
        <DuplicateFileTable files={files} rootName={rootName} />
        <MatchDetails
          fingerprint={getFingerprint(group)}
          isVerified={isVerified}
          sizeBytes={group.sizeBytes}
          groupId={group.id}
          driveFiles={isDrive ? listDriveIds(files) : undefined}
        />
      </div>
    </FoundCard>
  )
}

function listCopies(
  groups: readonly DuplicateGroup[],
  removedIds: ReadonlySet<string>,
  isDrive: boolean,
): ExactCopies[] {
  return groups.flatMap((group) => {
    const files = group.files.filter(({ id }) => !removedIds.has(id))
    const [first] = files
    if (!first || files.length < 2) return []
    const bytes =
      group.verification === 'verified'
        ? calculateRecoverableBytes(files.length, group.sizeBytes)
        : 0
    return [{ group, files, first, isDrive, bytes }]
  })
}

export interface ExactRows {
  rows: readonly FoundRow[]
  extraCopies: number
  bytes: number
}

/** Exact copies on this computer and in Google Drive, most space first. */
export function useExactRows(): ExactRows {
  const { view } = useDuplicateDetection()
  const { detection } = useDriveDuplicates()
  const rootName = useScannerState(({ root }) => root?.name ?? '')
  const deletedIds = useDeletedIds()
  const trashedIds = useTrashedIds()
  const localGroups = view.status === 'completed' ? view.result.groups : null
  const driveGroups = detection.status === 'completed' ? detection.result.groups : null

  return useMemo(() => {
    const all = [
      ...listCopies(localGroups ?? [], deletedIds, false),
      ...listCopies(driveGroups ?? [], trashedIds, true),
    ].sort((a, b) => b.bytes - a.bytes)
    return {
      rows: all.map((copies) => ({
        key: `${copies.isDrive ? 'drive' : 'local'}:${copies.group.id}`,
        source: copies.isDrive ? 'google-drive' : 'local',
        type: 'exact',
        files: copies.files,
        render: (expanded, onToggle) => (
          <ExactCard
            {...copies}
            rootName={copies.isDrive ? MY_DRIVE : rootName}
            expanded={expanded}
            onToggle={onToggle}
          />
        ),
      })),
      extraCopies: all.reduce((sum, { files }) => sum + files.length - 1, 0),
      bytes: all.reduce((sum, { bytes }) => sum + bytes, 0),
    }
  }, [localGroups, driveGroups, deletedIds, trashedIds, rootName])
}
