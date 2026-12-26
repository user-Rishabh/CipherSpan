import { useMemo } from 'react'
import { Link } from 'react-router'

import { ReviewPage } from '@/components/review/review-page'
import { Button } from '@/components/ui/button'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { driveStaging, staging, useStaging } from '@/hooks/use-staging'
import { ROUTES } from '@/lib/routes'

const SOURCES = [
  { source: 'local', staging },
  { source: 'google-drive', staging: driveStaging },
] as const

/** Duplicates of this computer and of Google Drive in one list. Each keeps its own plan. */
export function SmartReviewPage() {
  const { local, 'google-drive': drive } = useReviewPlans()
  const plans = useMemo(() => [local, drive].filter((plan) => plan !== null), [local, drive])
  const localState = useStaging(staging)
  const driveState = useStaging(driveStaging)
  const { view, detect } = useDuplicateDetection()
  const { detection, detect: detectDrive } = useDriveDuplicates()
  // The results are still there if the user has deleted the choices made for them.
  const hasLocalResults = view.status === 'completed' && view.result.groups.length > 0
  const hasDriveResults = detection.status === 'completed' && detection.result.groups.length > 0

  return (
    <ReviewPage
      plans={plans}
      sources={SOURCES}
      isLoaded={localState.isLoaded && driveState.isLoaded}
      isPersistent={localState.isPersistent && driveState.isPersistent}
      empty={{
        description: 'Scan a folder or Google Drive first. The duplicates are then listed here.',
        action:
          hasLocalResults || hasDriveResults ? (
            <Button
              onClick={() => {
                if (hasLocalResults) detect()
                if (hasDriveResults) detectDrive()
              }}
            >
              Start Again
            </Button>
          ) : (
            <span className="flex flex-wrap justify-center gap-3">
              <Button asChild>
                <Link to={ROUTES.scan}>Open My Computer</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={ROUTES.drive}>Open Google Drive</Link>
              </Button>
            </span>
          ),
      }}
    />
  )
}
