import { CircleCheck } from 'lucide-react'
import { Link } from 'react-router'

import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import type { DuplicateTotals } from '@/types'

export function DuplicateSummary({ totals }: { totals: DuplicateTotals }) {
  return (
    <Card className="p-5">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
        <h2 role="status" className="flex items-center gap-2.5 font-semibold">
          <CircleCheck className="size-5 text-success" aria-hidden />
          Comparison completed
        </h2>
        {totals.groupCount > 0 && (
          <Button asChild>
            <Link to={ROUTES.staging}>Review in Staging</Link>
          </Button>
        )}
      </div>
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Files analyzed', value: formatCount(totals.filesAnalyzed) },
            { label: 'Duplicate groups', value: formatCount(totals.groupCount) },
            { label: 'Files in groups', value: formatCount(totals.duplicateFiles) },
            { label: 'Files with no duplicates', value: formatCount(totals.uniqueFiles) },
            { label: 'Potential recovery', value: formatBytes(totals.recoverableBytes) },
          ]}
        />
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        Potential recovery is the space the extra copies use, if one copy in each group is kept.
        Finding duplicates doesn't remove anything.
      </p>
      {totals.filesExcluded > 0 && (
        <p className="mt-2 text-sm leading-relaxed">
          {formatCount(totals.filesExcluded)}{' '}
          {totals.filesExcluded === 1 ? "file wasn't" : "files weren't"} compared because hashing
          didn't finish.{' '}
          <Link
            to={ROUTES.scan}
            className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            Review in Local Files
          </Link>
        </p>
      )}
    </Card>
  )
}
