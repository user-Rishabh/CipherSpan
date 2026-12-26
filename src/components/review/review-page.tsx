import { Inbox } from 'lucide-react'
import type { ReactNode } from 'react'

import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { EarlierPlans, PlanTools } from '@/components/review/plan-tools'
import { ReviewDashboard } from '@/components/review/review-dashboard'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import type { ReviewPlan } from '@/hooks/use-review-plans'
import { crossStaging, useStaging } from '@/hooks/use-staging'

interface ReviewPageProps {
  documentTitle?: string
  plans: readonly ReviewPlan[]
  /** The places that are reviewed here, also while they have no plan. */
  sources: readonly Pick<ReviewPlan, 'source' | 'staging'>[]
  isLoaded: boolean
  isPersistent: boolean
  empty: { description: string; action: ReactNode }
  /** Shown above the list. */
  children?: ReactNode
}

/** Step one of two: choosing. Used for each place on its own and for files in both. */
export function ReviewPage({
  documentTitle,
  plans,
  sources,
  isLoaded,
  isPersistent,
  empty,
  children,
}: ReviewPageProps) {
  const hasCrossPlan = useStaging(crossStaging).session !== null

  return (
    <>
      <PageHeader
        title="Review Files"
        documentTitle={documentTitle}
        description="Tick the files whose extra copies you want to remove. Nothing is deleted on this page."
      />
      {hasCrossPlan && <SectionTabs section="review" />}
      <div className="mt-8 space-y-6">
        {!isPersistent && (
          <p role="alert" className="text-sm text-destructive">
            This browser didn't save your latest choices. They will be lost when you close or reload
            the page.
          </p>
        )}
        {!isLoaded && (
          <Card role="status" className="space-y-4 p-5">
            <span className="sr-only">Loading your saved choices</span>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-8 w-2/3" />
          </Card>
        )}
        {isLoaded && plans.length > 0 && (
          <>
            {children}
            <ReviewDashboard
              key={plans.map(({ session }) => session.scanId).join()}
              plans={plans}
            />
            <PlanTools plans={plans} />
          </>
        )}
        {isLoaded && plans.length === 0 && (
          <Card>
            <EmptyState icon={Inbox} title="Nothing to review yet" {...empty} />
          </Card>
        )}
        {isLoaded &&
          sources
            .filter(({ source }) => !plans.some((plan) => plan.source === source))
            .map((place) => <EarlierPlans key={place.source} plan={place} />)}
      </div>
    </>
  )
}
