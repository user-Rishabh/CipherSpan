import { Cloud, FolderOpen, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { JourneySteps } from '@/components/dashboard/journey-steps'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { PlanSource } from '@/core/staging/staging-types'
import { useActivity } from '@/hooks/use-activity'
import { useCoverageGaps } from '@/hooks/use-coverage'
import { describeGaps, type CoverageGap } from '@/lib/coverage-gaps'
import type { NextStep } from '@/lib/journey'
import { ROUTES } from '@/lib/routes'
import { PLAN_ROUTES } from '@/lib/staging-list'

const PLACES: Record<PlanSource, { name: string; scan: string }> = {
  local: { name: 'on this computer', scan: ROUTES.scan },
  'google-drive': { name: 'in Google Drive', scan: ROUTES.drive },
  cross: { name: 'on this computer and in Google Drive', scan: ROUTES.crossDuplicates },
}

function StepButton({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Button asChild size="lg">
      <Link to={to}>{children}</Link>
    </Button>
  )
}

function ScanButtons({ isFirst }: { isFirst: boolean }) {
  return (
    <>
      <Button asChild size="lg" variant={isFirst ? 'default' : 'outline'}>
        <Link to={ROUTES.scan}>
          <FolderOpen aria-hidden />
          Scan a Folder
        </Link>
      </Button>
      <Button asChild size="lg" variant="outline">
        <Link to={ROUTES.drive}>
          <Cloud aria-hidden />
          Scan Google Drive
        </Link>
      </Button>
    </>
  )
}

function describe(
  next: NextStep,
  gaps: readonly CoverageGap[],
): { title: string; text: string; action: ReactNode } {
  switch (next.kind) {
    case 'connect':
      return {
        title: 'Where should we look for duplicates?',
        text: 'Pick a folder on this computer, or connect your Google Drive. Looking never changes your files.',
        action: <ScanButtons isFirst />,
      }
    case 'find':
      return {
        title: 'Your files are ready to be compared',
        text: `Next, let CipherSpan find the duplicate files ${PLACES[next.source].name}.`,
        action: <StepButton to={PLACES[next.source].scan}>Find Duplicate Files</StepButton>,
      }
    case 'scan-stopped':
      return {
        title: 'The scan stopped early',
        text: `CipherSpan had not seen all files ${PLACES[next.source].name} by then, so it can't say if there are duplicates. Scan again to check everything.`,
        action: <StepButton to={PLACES[next.source].scan}>Scan Again</StepButton>,
      }
    case 'scan-again':
      return {
        title: 'Continue where you left off',
        text: `Your earlier choices for files ${PLACES[next.source].name} are saved. Files may have changed since then, so scan again before you remove anything.`,
        action: (
          <>
            <StepButton to={PLACES[next.source].scan}>Scan Again</StepButton>
            <Button asChild size="lg" variant="outline">
              <Link to={PLAN_ROUTES[next.source]}>See My Choices</Link>
            </Button>
          </>
        ),
      }
    case 'review':
      return {
        title: 'Choose which copies to keep',
        text: `There are duplicate files ${PLACES[next.source].name}. CipherSpan suggests the best copy of each, and you decide.`,
        action: <StepButton to={PLAN_ROUTES[next.source]}>Review Files</StepButton>,
      }
    case 'remove':
      return {
        title: 'You can free up space now',
        text: 'You have selected copies to remove. Check them one last time, then confirm.',
        action: <StepButton to={ROUTES.cleanup}>Remove Duplicates</StepButton>,
      }
    case 'done':
      return {
        title: "You're all done here",
        text: 'You have gone through every duplicate that was found. You can scan another place.',
        action: <ScanButtons isFirst={false} />,
      }
    case 'incomplete':
      return {
        title: 'Not all files could be compared',
        text: `No duplicates were found so far. ${describeGaps(gaps)}`,
        action: <StepButton to={ROUTES.duplicates}>See Details</StepButton>,
      }
    case 'no-duplicates':
      return {
        title: 'No duplicate files found',
        text: 'Every file that was compared is different. You can scan another place.',
        action: <ScanButtons isFirst={false} />,
      }
  }
}

/** Says where the user is, and offers the one thing to do next. */
export function NextStepCard({ next }: { next: NextStep }) {
  const activity = useActivity()
  const { title, text, action } = describe(next, useCoverageGaps())
  const isFinished = next.kind === 'done' || next.kind === 'no-duplicates'

  return (
    <Card>
      <div className="p-6 sm:p-8">
        {activity ? (
          <>
            <h2 className="flex items-center gap-3 text-xl font-semibold tracking-[-0.015em]">
              <LoaderCircle className="size-5 shrink-0 animate-spin text-primary" aria-hidden />
              {activity.label}
            </h2>
            <p className="mt-2 max-w-xl leading-relaxed text-pretty text-muted-foreground">
              This may take a while. You can look at other pages, but keep this tab open.
            </p>
            <div className="mt-6">
              <StepButton to={activity.to}>See Progress</StepButton>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-xl font-semibold tracking-[-0.015em]">{title}</h2>
            <p className="mt-2 max-w-xl leading-relaxed text-pretty text-muted-foreground">
              {text}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">{action}</div>
          </>
        )}
      </div>
      <div className="rounded-b-lg border-t bg-muted/40 px-6 py-5 sm:px-8">
        <JourneySteps current={next.step} isFinished={isFinished} />
      </div>
    </Card>
  )
}
