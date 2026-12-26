import { Link } from 'react-router'

import { ManifestExport } from '@/components/staging/manifest-export'
import { SavedPlans } from '@/components/staging/saved-plans'
import { ConfirmButton } from '@/components/ui/confirm-button'
import { TechnicalDetails } from '@/components/ui/technical-details'
import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import type { ReviewPlan } from '@/hooks/use-review-plans'
import { StagingContext, useStaging } from '@/hooks/use-staging'
import { ROUTES } from '@/lib/routes'
import { getPlanName } from '@/lib/staging-list'

/** Choices from earlier scans of the same place, if there are any. */
export function EarlierPlans({ plan }: { plan: Pick<ReviewPlan, 'source' | 'staging'> }) {
  const { session, otherSessions } = useStaging(plan.staging)
  if (otherSessions.length === 0) return null
  return (
    <StagingContext value={plan}>
      <SavedPlans plans={otherSessions} current={session} />
    </StagingContext>
  )
}

function Tools({ plan }: { plan: ReviewPlan }) {
  const { source, staging, session, isCurrent } = plan
  return (
    <section className="space-y-4 not-first:border-t not-first:pt-5">
      <h3 className="font-medium break-words">{getPlanName(source, session)}</h3>
      <div className="flex flex-wrap items-start gap-3">
        {source === 'local' && (
          <ManifestExport
            session={session}
            stagedCount={calculateStagingTotals(session).stagedGroups}
            isCurrent={isCurrent}
          />
        )}
        <ConfirmButton
          label="Delete My Choices"
          confirmLabel="Confirm Delete My Choices"
          onConfirm={() => staging.deleteSession(session.scanId)}
        />
      </div>
      <EarlierPlans plan={plan} />
    </section>
  )
}

/** What is seldom needed. Closed, so that it doesn't get in the way. */
export function PlanTools({ plans }: { plans: readonly ReviewPlan[] }) {
  return (
    <TechnicalDetails label="More options">
      <div className="space-y-5">
        {plans.map((plan) => (
          <Tools key={plan.source} plan={plan} />
        ))}
        <p className="border-t pt-5">
          <Link
            to={ROUTES.intelligence}
            className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            See how the best copies are picked
          </Link>
        </p>
      </div>
    </TechnicalDetails>
  )
}
