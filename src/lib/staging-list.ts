import type { PlanSource } from '@/core/staging/staging-types'
import { ROUTES } from '@/lib/routes'
import type { StagingSession } from '@/types'

/** How each kind of plan is called in the interface, and where it is reviewed. */
export const PLAN_LABELS: Record<PlanSource, string> = {
  local: 'My Computer',
  'google-drive': 'Google Drive',
  cross: 'Local & Drive',
}

export const PLAN_ROUTES: Record<PlanSource, string> = {
  local: ROUTES.smartReview,
  'google-drive': ROUTES.smartReview,
  cross: ROUTES.crossStaging,
}

/** Plans for both places store only the name of the local folder. */
export function getPlanName(source: PlanSource, { rootName }: StagingSession): string {
  return source === 'cross' ? `${rootName} and Google Drive` : rootName
}
