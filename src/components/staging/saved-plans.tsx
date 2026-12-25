import { ConfirmButton } from '@/components/ui/confirm-button'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { countDecisions, findReusableDecisions } from '@/core/staging/staging-session'
import { useStagingContext } from '@/hooks/use-staging'
import { formatCount, formatDateTime } from '@/lib/format'
import { getPlanName } from '@/lib/staging-list'
import type { StagingSession } from '@/types'

interface SavedPlansProps {
  plans: readonly StagingSession[]
  current: StagingSession | null
}

function SavedPlan({ plan, current }: { plan: StagingSession; current: StagingSession | null }) {
  const { staging, source } = useStagingContext()
  const decisionCount = countDecisions(plan)
  const reusableCount = current ? findReusableDecisions(current, plan).length : 0

  return (
    <li className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <h3 className="font-medium break-words">{getPlanName(source, plan)}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Compared {formatDateTime(plan.detectedAt)}, {formatCount(decisionCount)}{' '}
          {decisionCount === 1 ? 'decision' : 'decisions'}
        </p>
        {reusableCount > 0 && (
          <p className="mt-1 text-sm">
            {formatCount(reusableCount)} {reusableCount === 1 ? 'decision fits' : 'decisions fit'}{' '}
            the plan above. Reused groups still have to be staged.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        {reusableCount > 0 && (
          <Button onClick={() => staging.reuseDecisions(plan.scanId)}>Reuse Decisions</Button>
        )}
        <Button variant="outline" onClick={() => staging.openSession(plan.scanId)}>
          Open
        </Button>
        <ConfirmButton
          label="Delete Plan"
          confirmLabel="Confirm Delete Plan"
          onConfirm={() => staging.deleteSession(plan.scanId)}
        />
      </div>
    </li>
  )
}

export function SavedPlans({ plans, current }: SavedPlansProps) {
  return (
    <section aria-labelledby="saved-plans-heading">
      <h2 id="saved-plans-heading" className="font-semibold">
        Other saved plans
      </h2>
      <Card className="mt-3">
        <ul className="divide-y">
          {plans.map((plan) => (
            <SavedPlan key={plan.scanId} plan={plan} current={current} />
          ))}
        </ul>
      </Card>
    </section>
  )
}
