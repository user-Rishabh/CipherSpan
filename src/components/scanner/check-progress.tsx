import { Check, FolderSearch, LoaderCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { TechnicalDetails } from '@/components/ui/technical-details'
import { useFocusOnShow } from '@/hooks/use-focus-on-show'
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
    <ol className="space-y-3.5 text-left">
      {STEPS.map(({ id, label }, index) => (
        <li
          key={id}
          aria-current={index === currentIndex ? 'step' : undefined}
          className={cn(
            'flex items-center gap-3',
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

const RING_RADIUS = 58
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/** Without a value, the ring turns: the total is unknown until every folder has been listed. */
function Ring({ percent }: { percent: number | null }) {
  const filled = percent === null ? 0.25 : percent / 100
  return (
    <div
      role="progressbar"
      aria-label="Check in progress"
      aria-valuenow={percent ?? undefined}
      className="relative size-36"
    >
      <svg
        viewBox="0 0 128 128"
        className={cn('size-full -rotate-90', percent === null && 'animate-spin')}
        aria-hidden
      >
        <circle cx="64" cy="64" r={RING_RADIUS} className="fill-none stroke-secondary stroke-6" />
        <circle
          cx="64"
          cy="64"
          r={RING_RADIUS}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - filled)}
          className={cn('fill-none stroke-primary stroke-6', percent === 0 && 'opacity-0')}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">
        {percent === null ? (
          <FolderSearch className="size-9 text-primary" strokeWidth={1.5} aria-hidden />
        ) : (
          <span className="text-3xl font-semibold tracking-tight tabular-nums">{percent}%</span>
        )}
      </span>
    </div>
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

/** The screen between choosing a folder and the answer. */
export function CheckProgress({ step, rootName, scan, reading, onStop }: CheckProgressProps) {
  const headingRef = useFocusOnShow<HTMLHeadingElement>()
  const isReading = step === 'reading'
  const checked = reading.filesHashed + reading.filesFailed

  return (
    <section className="flex min-h-[70svh] flex-col items-center justify-center text-center">
      <title>Checking your files | CipherSpan</title>
      <Ring percent={isReading ? toPercent(reading.fraction) : null} />
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-8 max-w-xl text-[1.625rem] leading-tight font-semibold tracking-[-0.02em] break-words outline-none sm:text-[1.875rem]"
      >
        Checking {rootName} for duplicates
      </h1>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground tabular-nums">
        {isReading
          ? `${formatCount(checked)} of ${formatCount(reading.totalFiles)} files checked, ${formatDuration(reading.elapsedMs)} so far`
          : `${formatCount(scan.filesDiscovered)} ${scan.filesDiscovered === 1 ? 'file' : 'files'} found, ${formatBytes(scan.bytesDiscovered)}`}
      </p>
      <p role="status" className="sr-only">
        {STEPS.find(({ id }) => id === step)?.label}
      </p>

      <div className="mt-8">
        <StepList current={step} />
      </div>

      {/* Keeps its height, so that nothing jumps when the button goes. */}
      <div className="mt-8 h-10">
        {onStop && (
          <Button variant="outline" onClick={onStop}>
            Stop
          </Button>
        )}
      </div>
      <p className="mt-6 max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
        This happens on your device, and nothing is uploaded. You can use other pages meanwhile.
      </p>

      {isReading && reading.activeJobs.length > 0 && (
        <TechnicalDetails
          label="Show files being checked"
          className="mt-4 w-full max-w-lg text-left"
        >
          <p className="text-muted-foreground">{formatBytes(reading.bytesProcessed)} read so far</p>
          <ul className="mt-3 space-y-3">
            {reading.activeJobs.map((job) => (
              <ActiveFile key={job.fileId} job={job} />
            ))}
          </ul>
        </TechnicalDetails>
      )}
    </section>
  )
}
