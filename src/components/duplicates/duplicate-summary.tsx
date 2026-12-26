import { CircleCheck } from 'lucide-react'
import { Link } from 'react-router'

import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import type { DuplicateTotals } from '@/types'

interface DuplicateSummaryProps {
  totals: DuplicateTotals
  /** Files of this result that have been deleted since. */
  deletedCount: number
}

export function DuplicateSummary({ totals, deletedCount }: DuplicateSummaryProps) {
  const copies = totals.duplicateFiles - totals.groupCount
  return (
    <Card className="p-5">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
        <h2 role="status" className="flex items-center gap-2.5 font-semibold">
          <CircleCheck className="size-5 text-success" aria-hidden />
          {copies === 0
            ? 'No duplicate files found'
            : `${formatCount(copies)} duplicate ${copies === 1 ? 'file' : 'files'} found`}
        </h2>
        {totals.groupCount > 0 && (
          <Button asChild>
            <Link to={ROUTES.smartReview}>Review Files</Link>
          </Button>
        )}
      </div>
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Space you could free up', value: formatBytes(totals.recoverableBytes) },
            { label: 'Files compared', value: formatCount(totals.filesAnalyzed) },
          ]}
        />
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        That is the space the extra copies use, if you keep one of each file. Nothing has been
        removed.
      </p>
      {deletedCount > 0 && (
        <p className="mt-2 text-sm leading-relaxed">
          You have deleted {formatCount(deletedCount)} of these files since then. Scan the folder
          again to update this list.
        </p>
      )}
      {totals.filesExcluded > 0 && (
        <p className="mt-2 text-sm leading-relaxed">
          {formatCount(totals.filesExcluded)}{' '}
          {totals.filesExcluded === 1 ? "file wasn't" : "files weren't"} compared, because the
          contents weren't checked.{' '}
          <Link
            to={ROUTES.scan}
            className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            Open My Computer
          </Link>
        </p>
      )}
      <TechnicalDetails label="Scan details" className="mt-4">
        <DetailList
          items={[
            ['Groups of identical files', formatCount(totals.groupCount)],
            ['Files in these groups', formatCount(totals.duplicateFiles)],
            ['Files without a duplicate', formatCount(totals.uniqueFiles)],
            ['Files not compared', formatCount(totals.filesExcluded)],
          ]}
        />
      </TechnicalDetails>
    </Card>
  )
}
