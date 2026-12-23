import { CircleAlert, History } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import type { LoadState, ScanSummary } from '@/types'

const STATUS_LABELS: Record<ScanSummary['status'], string> = {
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Failed',
}

function LoadingRows() {
  return (
    <div role="status" className="space-y-4 p-5">
      <span className="sr-only">Loading recent scans</span>
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
    </div>
  )
}

function ScanRow({ scan }: { scan: ScanSummary }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-4">
      <div>
        <p className="font-medium">{formatDateTime(scan.finishedAt)}</p>
        <p className="text-sm text-muted-foreground">{STATUS_LABELS[scan.status]}</p>
      </div>
      <p className="text-sm text-muted-foreground tabular-nums">
        {formatCount(scan.filesScanned)} files, {formatBytes(scan.recoverableBytes)} recoverable
      </p>
    </li>
  )
}

function RecentScansBody({ history }: RecentScansProps) {
  switch (history.status) {
    case 'loading':
      return <LoadingRows />
    case 'error':
      return (
        <div role="alert">
          <EmptyState
            icon={CircleAlert}
            title="Scan history couldn't be loaded"
            description={history.message}
          />
        </div>
      )
    case 'ready':
      if (history.data.length === 0) {
        return (
          <EmptyState
            icon={History}
            title="No scans yet"
            description="You haven't scanned any files. After your first scan, its date, file count and recoverable space will be listed here."
          />
        )
      }
      return (
        <ul className="divide-y">
          {history.data.map((scan) => (
            <ScanRow key={scan.id} scan={scan} />
          ))}
        </ul>
      )
  }
}

interface RecentScansProps {
  history: LoadState<readonly ScanSummary[]>
}

export function RecentScans({ history }: RecentScansProps) {
  return (
    <section aria-labelledby="recent-heading">
      <h2 id="recent-heading" className="font-semibold">
        Recent Scan
      </h2>
      <Card className="mt-3">
        <RecentScansBody history={history} />
      </Card>
    </section>
  )
}
