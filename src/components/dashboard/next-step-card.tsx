import { Cloud, FolderOpen, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { HeroVisual } from '@/components/dashboard/hero-visual'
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
    <Card className="overflow-hidden">
      <div className="grid lg:grid-cols-[1.2fr_0.8fr]">
        <div className="flex flex-col justify-center p-6 sm:p-8">
          <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-border bg-surface-warm px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary-strong" aria-hidden />
            Client-side hashing · Zero file uploads
          </div>
          {activity ? (
            <>
              <h2 className="flex items-center gap-3 text-[1.375rem] leading-snug font-semibold tracking-[-0.025em] sm:text-[1.625rem]">
                <LoaderCircle className="size-5 shrink-0 animate-spin text-primary" aria-hidden />
                {activity.label}
              </h2>
              <p className="mt-2.5 max-w-xl text-[0.9375rem] leading-relaxed text-pretty text-muted-foreground">
                This may take a while. You can look at other pages, but keep this tab open.
              </p>
              <div className="mt-6">
                <StepButton to={activity.to}>See Progress</StepButton>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-[1.375rem] leading-snug font-semibold tracking-[-0.025em] sm:text-[1.625rem]">
                {title}
              </h2>
              <p className="mt-2.5 max-w-xl text-[0.9375rem] leading-relaxed text-pretty text-muted-foreground">
                {text}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">{action}</div>
            </>
          )}
        </div>
        <div className="hidden items-center justify-center border-t border-border bg-surface-warm/80 p-6 sm:flex lg:border-t-0 lg:border-l">
          <HeroVisual />
        </div>
      </div>
      <div className="border-t border-border bg-surface-warm px-6 py-5 sm:px-8">
        <JourneySteps current={next.step} isFinished={isFinished} />
      </div>
    </Card>
  )
}
