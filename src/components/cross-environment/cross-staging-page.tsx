import { useMemo } from 'react'
import { Link } from 'react-router'

import { SyncNotice } from '@/components/cross-environment/sync-notice'
import { ReviewPage } from '@/components/review/review-page'
import { Button } from '@/components/ui/button'
import { useCrossMatches } from '@/hooks/use-cross-matches'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { crossStaging, useStaging } from '@/hooks/use-staging'
import { ROUTES } from '@/lib/routes'

const SOURCES = [{ source: 'cross', staging: crossStaging }] as const

/** Files that are on this computer and in Google Drive. Only the Drive copies can go. */
export function CrossStagingPage() {
  const { isLoaded, isPersistent } = useStaging(crossStaging)
  const { state, match } = useCrossMatches()
  const plan = useReviewPlans().cross
  const plans = useMemo(() => (plan ? [plan] : []), [plan])

  return (
    <ReviewPage
      documentTitle="Review Files in Both Places"
      plans={plans}
      sources={SOURCES}
      isLoaded={isLoaded}
      isPersistent={isPersistent}
      empty={{
        description: 'Compare this computer with Google Drive first.',
        action:
          state.status === 'completed' && state.result.groups.both.length > 0 ? (
            <Button onClick={match}>Start Again</Button>
          ) : (
            <Button asChild variant="outline">
              <Link to={ROUTES.crossDuplicates}>Compare Local & Drive</Link>
            </Button>
          ),
      }}
    >
      <SyncNotice />
    </ReviewPage>
  )
}
