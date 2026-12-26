import { Check, LoaderCircle } from 'lucide-react'

import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { TechnicalDetails } from '@/components/ui/technical-details'
import { formatBytes, formatCount, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ActiveHashJob, HashingProgress, ScanProgress } from '@/types'

const STEPS = [
  { id: 'listing', label: 'Finding your files' },
  { id: 'reading', label: 'Looking inside them' },
  { id: 'comparing', label: 'Comparing them' },
] as const

export type CheckStep = (typeof STEPS)[number]['id']

/** Rounds down, so 100% never shows before the work is finished. */
function toPercent(fraction: number): number {
  return Math.floor(fraction * 100)
}

function StepList({ current }: { current: CheckStep }) {
  const currentIndex = STEPS.findIndex(({ id }) => id === current)
  return (
    <ol className="mt-5 flex flex-col gap-3 text-sm sm:flex-row sm:gap-8">
      {STEPS.map(({ id, label }, index) => (
        <li
          key={id}
          aria-current={index === currentIndex ? 'step' : undefined}
          className={cn(
            'flex items-center gap-2.5',
            index === currentIndex ? 'font-medium' : 'text-muted-foreground',
          )}
        >
          <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden>
            {index < currentIndex ? (
              <Check className="size-4 text-success" />
            ) : index === currentIndex ? (
              <LoaderCircle className="size-4 animate-spin text-primary" />
            ) : (
              <span className="size-2 rounded-full bg-input" />
            )}
          </span>
          {label}
          {index < currentIndex && <span className="sr-only">, done</span>}
        </li>
      ))}
    </ol>
  )
}

function ActiveFile({ job }: { job: ActiveHashJob }) {
  const percent = toPercent(job.sizeBytes > 0 ? job.bytesProcessed / job.sizeBytes : 0)
  return (
    <li className="text-sm">
      <div className="flex justify-between gap-4">
        <span className="truncate" title={job.path}>
          {job.path}
        </span>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {percent}% of {formatBytes(job.sizeBytes)}
        </span>
      </div>
      <Progress value={percent} aria-label={`Progress of ${job.path}`} className="mt-1.5 h-1" />
    </li>
  )
}

interface CheckProgressProps {
  step: CheckStep
  rootName: string
  scan: ScanProgress
  reading: HashingProgress
  /** Null when there is nothing left to stop. */
  onStop: (() => void) | null
}

/** Everything between choosing a folder and the answer, shown as one piece of work. */
export function CheckProgress({ step, rootName, scan, reading, onStop }: CheckProgressProps) {
  const percent = toPercent(reading.fraction)

  return (
    <Card className="p-5">
      <div className="flex min-h-9 items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold break-words">Checking {rootName} for duplicates</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This happens on your device. You can use other pages meanwhile.
          </p>
        </div>
        {onStop && (
          <Button variant="outline" onClick={onStop}>
            Stop
          </Button>
        )}
      </div>

      <p role="status" className="sr-only">
        {STEPS.find(({ id }) => id === step)?.label}
      </p>
      <StepList current={step} />

      {step === 'reading' ? (
        <div className="mt-5 flex items-center gap-4">
          <Progress value={percent} aria-label="Files looked at" className="flex-1" />
          <span className="w-10 text-right text-sm font-medium tabular-nums">{percent}%</span>
        </div>
      ) : (
        // No value: the total is unknown until every folder has been listed.
        <div
          role="progressbar"
          aria-label="Check in progress"
          className="mt-5 h-1.5 overflow-hidden rounded-full bg-secondary"
        >
          <div className="h-full w-1/3 animate-indeterminate rounded-full bg-primary" />
        </div>
      )}

      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Files found', value: formatCount(scan.filesDiscovered) },
            ...(step === 'reading'
              ? [
                  {
                    label: 'Files checked',
                    value: formatCount(reading.filesHashed + reading.filesFailed),
                  },
                  { label: 'Time so far', value: formatDuration(reading.elapsedMs) },
                ]
              : [{ label: 'Total size', value: formatBytes(scan.bytesDiscovered) }]),
          ]}
        />
      </div>

      {step === 'listing' && (
        <p className="mt-4 truncate text-sm text-muted-foreground" title={scan.currentPath ?? ''}>
          {scan.currentPath}
        </p>
      )}
      {step === 'reading' && reading.activeJobs.length > 0 && (
        <TechnicalDetails label="Show files being checked" className="mt-5">
          <p className="text-muted-foreground">{formatBytes(reading.bytesProcessed)} read so far</p>
          <ul className="mt-3 space-y-3">
            {reading.activeJobs.map((job) => (
              <ActiveFile key={job.fileId} job={job} />
            ))}
          </ul>
        </TechnicalDetails>
      )}
    </Card>
  )
}
