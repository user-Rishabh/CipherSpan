import { ManifestExport } from '@/components/staging/manifest-export'
import { ConfirmButton } from '@/components/ui/confirm-button'
import type { ReviewPlan } from '@/hooks/use-review-plans'
import { calculateStagingTotals } from '@/core/staging/staging-calculator'

/** What is seldom needed: a copy of the choices as a file, and forgetting them. */
export function PlanTools({ plan: { source, staging, session, isCurrent } }: { plan: ReviewPlan }) {
  return (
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
  )
}
