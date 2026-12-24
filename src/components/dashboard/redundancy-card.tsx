import { Copy } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { sumKnown, type SourceFacts } from '@/lib/overview'
import { ROUTES } from '@/lib/routes'
import type { FileSourceKind } from '@/types'

const SOURCES: Record<FileSourceKind, { label: string; duplicates: string; staging: string }> = {
  local: { label: 'Local Files', duplicates: ROUTES.duplicates, staging: ROUTES.staging },
  'google-drive': {
    label: 'Google Drive',
    duplicates: ROUTES.driveDuplicates,
    staging: ROUTES.driveStaging,
  },
}

function SourceBar({ facts, widest }: { facts: SourceFacts; widest: number }) {
  const { label, staging } = SOURCES[facts.kind]
  const { redundantBytes, stagedBytes, duplicateGroups, reviewedGroups, savedPlanDate } = facts
  if (redundantBytes === null || duplicateGroups === null) {
    return (
      <li className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">Not compared yet</span>
      </li>
    )
  }

  const staged = Math.min(stagedBytes ?? 0, redundantBytes)
  const share = (bytes: number) => (widest > 0 ? (bytes / widest) * 100 : 0)
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <Link
          to={staging}
          className="rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {label}
        </Link>
        <span className="text-muted-foreground tabular-nums">
          <span className="font-semibold text-foreground">{formatBytes(redundantBytes)}</span>
          {staged > 0 && `, ${formatBytes(staged)} staged`}
        </span>
      </div>
      <div
        className="mt-2 flex h-2.5 gap-0.5"
        title={`${formatBytes(staged)} staged, ${formatBytes(redundantBytes - staged)} not staged`}
        aria-hidden
      >
        {staged > 0 && (
          <span
            className="min-w-1 rounded-l-[2px] rounded-r-sm bg-primary-strong"
            style={{ width: `${share(staged)}%` }}
          />
        )}
        {redundantBytes > staged && (
          <span
            className="min-w-1 rounded-l-[2px] rounded-r-sm bg-primary/35"
            style={{ width: `${share(redundantBytes - staged)}%` }}
          />
        )}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {formatCount(duplicateGroups)} {duplicateGroups === 1 ? 'group' : 'groups'}
        {reviewedGroups !== null && `, ${formatCount(reviewedGroups)} reviewed`}
        {savedPlanDate && `. From your saved plan of ${formatDateTime(savedPlanDate)}`}
      </p>
    </li>
  )
}

/** The one figure that matters most: how much space extra copies use. */
export function RedundancyCard({ sources }: { sources: readonly SourceFacts[] }) {
  const total = sumKnown(sources.map(({ redundantBytes }) => redundantBytes))
  const widest = Math.max(...sources.map(({ redundantBytes }) => redundantBytes ?? 0))

  if (total === null) {
    const isListed = sources.some(({ filesListed }) => (filesListed ?? 0) > 0)
    return (
      <Card className="flex flex-col justify-between gap-10 p-6 sm:p-8">
        <div>
          <span className="flex size-11 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Copy className="size-5" strokeWidth={1.75} aria-hidden />
          </span>
          <h2 className="mt-6 text-xl font-semibold tracking-[-0.015em]">
            {isListed ? 'Your files are listed. Compare them next.' : 'No files compared yet'}
          </h2>
          <p className="mt-2 max-w-md leading-relaxed text-pretty text-muted-foreground">
            {isListed
              ? 'Find duplicates to see how much space the extra copies use.'
              : 'Scan a folder or your Google Drive. The space used by extra copies will be shown here.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to={isListed ? ROUTES.duplicates : ROUTES.scan}>
              {isListed ? 'Go to Duplicate Groups' : 'Scan a Folder'}
            </Link>
          </Button>
          {!isListed && (
            <Button asChild variant="outline">
              <Link to={ROUTES.drive}>Scan Google Drive</Link>
            </Button>
          )}
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-6 sm:p-8">
      <h2 className="text-sm font-medium text-muted-foreground">Space used by extra copies</h2>
      <p className="mt-1 text-[2.75rem] leading-tight font-semibold tracking-[-0.035em]">
        {formatBytes(total)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Potential savings if one file in each group is kept. Nothing has been removed by finding
        them.
      </p>
      <ul className="mt-8 space-y-6">
        {sources.map((facts) => (
          <SourceBar key={facts.kind} facts={facts} widest={widest} />
        ))}
      </ul>
      <p className="mt-6 flex flex-wrap gap-x-5 gap-y-1 border-t pt-4 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-[3px] bg-primary-strong" aria-hidden />
          Staged for removal
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-[3px] bg-primary/35" aria-hidden />
          Not staged
        </span>
      </p>
    </Card>
  )
}
