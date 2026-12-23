import { CircleAlert, CircleCheck, CircleSlash, RotateCw, type LucideIcon } from 'lucide-react'

import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import { IssueList } from '@/components/scanner/issue-list'
import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { HashFailure, HashingProgress } from '@/types'

interface Outcome {
  title: string
  icon: LucideIcon
  tone: string
}

function getOutcome({ status, filesFailed }: HashingProgress): Outcome {
  if (status === 'cancelled') {
    return { title: 'Hashing cancelled', icon: CircleSlash, tone: 'text-muted-foreground' }
  }
  if (status === 'failed') {
    return { title: 'Hashing stopped early', icon: CircleAlert, tone: 'text-destructive' }
  }
  return filesFailed > 0
    ? { title: 'Hashing finished with errors', icon: CircleAlert, tone: 'text-destructive' }
    : { title: 'Hashing completed', icon: CircleCheck, tone: 'text-success' }
}

interface HashingSummaryProps {
  progress: HashingProgress
  failures: readonly HashFailure[]
  failureMessage: string | null
  /** Files of this scan that still have no hashes. */
  unhashedCount: number
  onHashRemaining: () => void
  onHashAllAgain: () => void
}

export function HashingSummary({
  progress,
  failures,
  failureMessage,
  unhashedCount,
  onHashRemaining,
  onHashAllAgain,
}: HashingSummaryProps) {
  const { title, icon: Icon, tone } = getOutcome(progress)
  const stats = [
    { label: 'Hashed files', value: formatCount(progress.filesHashed) },
    { label: 'Failed files', value: formatCount(progress.filesFailed) },
    { label: 'Cancelled files', value: formatCount(progress.filesCancelled) },
    { label: 'Data processed', value: formatBytes(progress.bytesProcessed) },
  ]
  if (progress.filesRemaining > 0) {
    stats.push({ label: 'Not processed', value: formatCount(progress.filesRemaining) })
  }

  return (
    <Card>
      <div className="p-5">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
          <h2 role="status" className="flex items-center gap-2.5 font-semibold">
            <Icon className={cn('size-5', tone)} aria-hidden />
            {title}
          </h2>
          {unhashedCount > 0 ? (
            <Button variant="outline" onClick={onHashRemaining}>
              Hash Remaining Files
            </Button>
          ) : (
            <Button variant="outline" onClick={onHashAllAgain}>
              <RotateCw aria-hidden />
              Hash All Again
            </Button>
          )}
        </div>
        {failureMessage && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {failureMessage}
          </p>
        )}
        <div className="mt-5">
          <StatList stats={stats} />
        </div>
      </div>
      {failures.length > 0 && (
        <IssueList
          title="Show failed files"
          total={progress.filesFailed}
          issues={failures.map(({ path, reason }) => ({
            key: path,
            path,
            reason: HASH_FAILURE_LABELS[reason],
          }))}
        />
      )}
    </Card>
  )
}
