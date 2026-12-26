import { Link } from 'react-router'

import { Card } from '@/components/ui/card'
import { Tip } from '@/components/ui/tip'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { sumKnown, type SourceFacts } from '@/lib/overview'
import { ROUTES } from '@/lib/routes'
import type { CleanupReport, DriveCleanupReport, FileSourceKind } from '@/types'

const PLACES: Record<FileSourceKind, { label: string; to: string }> = {
  local: { label: 'My Computer', to: ROUTES.duplicates },
  'google-drive': { label: 'Google Drive', to: ROUTES.duplicates },
}

function PlaceBar({ facts, widest }: { facts: SourceFacts; widest: number }) {
  const { label, to } = PLACES[facts.kind]
  const { redundantBytes, stagedBytes, extraCopies, savedPlanDate } = facts
  if (redundantBytes === null || extraCopies === null) return null

  const marked = Math.min(stagedBytes ?? 0, redundantBytes)
  const share = (bytes: number) => (widest > 0 ? (bytes / widest) * 100 : 0)
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <Link
          // Results of an earlier visit are only in the saved choices.
          to={savedPlanDate ? ROUTES.smartReview : to}
          className="rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {label}
        </Link>
        <span className="text-muted-foreground tabular-nums">
          {formatCount(extraCopies)} {extraCopies === 1 ? 'duplicate' : 'duplicates'},{' '}
          {formatBytes(redundantBytes)}
          {marked > 0 && ` (${formatBytes(marked)} selected)`}
        </span>
      </div>
      <div className="mt-2 flex h-2 gap-0.5" aria-hidden>
        {marked > 0 && (
          <span
            className="min-w-1 rounded-l-[2px] rounded-r-sm bg-primary-strong"
            style={{ width: `${share(marked)}%` }}
          />
        )}
        {redundantBytes > marked && (
          <span
            className="min-w-1 rounded-l-[2px] rounded-r-sm bg-primary/35"
            style={{ width: `${share(redundantBytes - marked)}%` }}
          />
        )}
      </div>
      {savedPlanDate && (
        <p className="mt-1.5 text-sm text-muted-foreground">
          From your scan of {formatDateTime(savedPlanDate)}
        </p>
      )}
    </li>
  )
}

interface ResultsCardProps {
  sources: readonly SourceFacts[]
  localReports: readonly CleanupReport[]
  driveReports: readonly DriveCleanupReport[]
}

/** How many duplicates there are, and what they use. Shown only when that is known. */
export function ResultsCard({ sources, localReports, driveReports }: ResultsCardProps) {
  const bytes = sumKnown(sources.map(({ redundantBytes }) => redundantBytes))
  const copies = sumKnown(sources.map(({ extraCopies }) => extraCopies))
  const deletedBytes = localReports.reduce((sum, { totals }) => sum + totals.recoveredBytes, 0)
  const trashedBytes = driveReports.reduce((sum, { totals }) => sum + totals.trashedBytes, 0)
  const removed = [
    deletedBytes > 0 && `${formatBytes(deletedBytes)} deleted from this computer`,
    trashedBytes > 0 && `${formatBytes(trashedBytes)} moved to Google Drive Trash`,
  ].filter(Boolean)
  if (bytes === null && removed.length === 0) return null
  const widest = Math.max(...sources.map(({ redundantBytes }) => redundantBytes ?? 0))

  return (
    <Card className="p-6 sm:p-8">
      <h2 className="font-semibold">Your results</h2>
      {bytes !== null && copies !== null && (
        <>
          <dl className="mt-5 flex flex-wrap gap-x-14 gap-y-5">
            <div>
              <dt className="text-sm text-muted-foreground">Duplicate files found</dt>
              <dd className="mt-1 text-[2.25rem] leading-tight font-semibold tracking-[-0.03em]">
                {formatCount(copies)}
              </dd>
            </div>
            <div>
              <dt className="flex h-5 items-center gap-1 text-sm text-muted-foreground">
                Space you could free up
                <Tip label="About this number">
                  This is the space used by extra copies, if you keep one of each file. Nothing has
                  been removed yet.
                </Tip>
              </dt>
              <dd className="mt-1 text-[2.25rem] leading-tight font-semibold tracking-[-0.03em]">
                {formatBytes(bytes)}
              </dd>
            </div>
          </dl>
          {bytes > 0 && (
            <ul className="mt-6 space-y-5">
              {sources.map((facts) => (
                <PlaceBar key={facts.kind} facts={facts} widest={widest} />
              ))}
            </ul>
          )}
        </>
      )}
      {removed.length > 0 && (
        <p className="mt-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t pt-4 text-sm">
          <span>
            <span className="text-muted-foreground">Removed so far: </span>
            {removed.join(', ')}
          </span>
          <Link
            to={ROUTES.cleanupHistory}
            className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            See Activity
          </Link>
        </p>
      )}
    </Card>
  )
}
