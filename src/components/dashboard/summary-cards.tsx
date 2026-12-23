import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBytes, formatCount } from '@/lib/format'
import type { LoadState, ScanSummary } from '@/types'

interface Metric {
  label: string
  description: string
  /** Null when this scan did not calculate the value. */
  format: (scan: ScanSummary) => string | null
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
    format: ({ duplicateGroups }) =>
      duplicateGroups === null ? null : formatCount(duplicateGroups),
  },
  {
    label: 'Potential Space Recovery',
    description: 'Used by extra copies',
    format: ({ recoverableBytes }) =>
      recoverableBytes === null ? null : formatBytes(recoverableBytes),
  },
]

function MetricValue({ metric, history }: { metric: Metric; history: SummaryCardsProps['history'] }) {
  if (history.status === 'loading') return <Skeleton className="h-8 w-20" />

  const latest = history.status === 'ready' ? history.data[0] : undefined
  const value = latest ? metric.format(latest) : null
  if (value !== null) return value

  return (
    <>
      <span aria-hidden className="text-muted-foreground">
        –
      </span>
      <span className="sr-only">{latest ? 'Not calculated yet' : 'No data yet'}</span>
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
