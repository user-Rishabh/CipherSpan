import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBytes, formatCount } from '@/lib/format'
import type { LoadState, ScanSummary } from '@/types'

interface Metric {
  label: string
  description: string
  format: (scan: ScanSummary) => string
}

const METRICS: readonly Metric[] = [
  {
    label: 'Files Scanned',
    description: 'Checked in your latest scan',
    format: (scan) => formatCount(scan.filesScanned),
  },
  {
    label: 'Duplicate Groups',
    description: 'Sets of identical files',
    format: (scan) => formatCount(scan.duplicateGroups),
  },
  {
    label: 'Potential Space Recovery',
    description: 'Used by extra copies',
    format: (scan) => formatBytes(scan.recoverableBytes),
  },
]

function MetricValue({ metric, history }: { metric: Metric; history: SummaryCardsProps['history'] }) {
  if (history.status === 'loading') return <Skeleton className="h-8 w-20" />

  const latest = history.status === 'ready' ? history.data[0] : undefined
  if (latest) return metric.format(latest)

  return (
    <>
      <span aria-hidden className="text-muted-foreground">
        –
      </span>
      <span className="sr-only">No data yet</span>
    </>
  )
}

interface SummaryCardsProps {
  history: LoadState<readonly ScanSummary[]>
}

export function SummaryCards({ history }: SummaryCardsProps) {
  return (
    <section aria-labelledby="summary-heading">
      <h2 id="summary-heading" className="font-semibold">
        Latest results
      </h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3 sm:gap-4">
        {METRICS.map((metric) => (
          <Card key={metric.label} className="flex flex-col p-5">
            <dt className="text-sm font-medium">{metric.label}</dt>
            <dd className="mt-3 flex h-8 items-center text-2xl font-semibold tabular-nums">
              <MetricValue metric={metric} history={history} />
            </dd>
            <dd className="mt-2 text-sm text-muted-foreground">{metric.description}</dd>
          </Card>
        ))}
      </dl>
    </section>
  )
}
