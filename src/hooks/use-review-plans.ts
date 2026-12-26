import { useMemo } from 'react'

import {
  calculateReviewTotals,
  type ReviewContext,
  type ReviewTotals,
} from '@/core/staging/smart-review'
import type { StagingManager } from '@/core/staging/staging-manager'
import type { PlanSource } from '@/core/staging/staging-types'
import { useDeletedIds } from '@/hooks/use-cleanup'
import { useCrossMatches } from '@/hooks/use-cross-matches'
import { useTrashedIds } from '@/hooks/use-drive-cleanup'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { crossStaging, driveStaging, staging, useStaging } from '@/hooks/use-staging'
import type { StagingSession } from '@/types'

/** One plan with everything that is needed to review it. */
export interface ReviewPlan {
  source: PlanSource
  staging: StagingManager
  session: StagingSession
  context: ReviewContext
  totals: ReviewTotals
  /** False when the files were not scanned and compared since this page was opened. */
  isCurrent: boolean
}

function usePlan(
  source: PlanSource,
  manager: StagingManager,
  currentScanId: string | null,
  removedIds: ReadonlySet<string>,
): ReviewPlan | null {
  const { session } = useStaging(manager)
  return useMemo(() => {
    if (!session) return null
    const context: ReviewContext = { source, rootName: session.rootName, removedIds }
    return {
      source,
      staging: manager,
      session,
      context,
      totals: calculateReviewTotals(session, context),
      isCurrent: session.scanId === currentScanId,
    }
  }, [source, manager, session, currentScanId, removedIds])
}

/** The plans that are open for this computer, Google Drive and both together. */
export function useReviewPlans(): Record<PlanSource, ReviewPlan | null> {
  const { view } = useDuplicateDetection()
  const { detection } = useDriveDuplicates()
  const { state: cross } = useCrossMatches()
  const deletedIds = useDeletedIds()
  const trashedIds = useTrashedIds()
  const removedIds = useMemo(
    () => new Set([...deletedIds, ...trashedIds]),
    [deletedIds, trashedIds],
  )

  return {
    local: usePlan(
      'local',
      staging,
      view.status === 'completed' ? view.result.scanId : null,
      deletedIds,
    ),
    'google-drive': usePlan(
      'google-drive',
      driveStaging,
      detection.status === 'completed' ? detection.result.scanId : null,
      trashedIds,
    ),
    cross: usePlan(
      'cross',
      crossStaging,
      cross.status === 'completed' ? cross.result.scanId : null,
      removedIds,
    ),
  }
}
