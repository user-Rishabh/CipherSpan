import { FolderSearch } from 'lucide-react'

import { LoadingScreen } from '@/components/scanner/loading-screen'
import { Progress } from '@/components/ui/progress'
import { TechnicalDetails } from '@/components/ui/technical-details'
import { formatBytes, formatCount, formatDuration } from '@/lib/format'
import type { SimilarityProgress } from '@/core/similarity/similarity-types'
import type { ActiveHashJob, HashingProgress, ScanProgress } from '@/types'

const STEPS = ['Finding your files', 'Looking inside them', 'Comparing them'] as const
const STEP_INDEX = { listing: 0, reading: 1, comparing: 2, pictures: 2 } as const

export type CheckStep = keyof typeof STEP_INDEX

/** Rounds down, so 100% never shows before the work is finished. */
function toPercent(fraction: number): number {
  return Math.floor(fraction * 100)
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
  pictures: SimilarityProgress
  /** Null when there is nothing left to stop. */
  onStop: (() => void) | null
}

/** The screen between choosing a folder and the answer. */
export function CheckProgress({
  step,
  rootName,
  scan,
  reading,
  pictures,
  onStop,
}: CheckProgressProps) {
  const isReading = step === 'reading'
  const checked = reading.filesHashed + reading.filesFailed

  function getDetail(): string {
    if (isReading) {
      const skipped = Math.max(0, scan.filesDiscovered - reading.totalFiles)
      const skippedNote = skipped > 0 ? ` (${formatCount(skipped)} skipped by unique size)` : ''
      return `${formatCount(checked)} of ${formatCount(reading.totalFiles)} files checked${skippedNote}, ${formatDuration(reading.elapsedMs)} so far`
    }
    if (step === 'pictures' && pictures.total > 0) {
      return pictures.step === 'reading'
        ? `Exact copies are found. Now looking at your pictures, ${formatCount(pictures.done)} of ${formatCount(pictures.total)}`
        : 'Exact copies are found. Now comparing the pictures that look alike'
    }
    return `${formatCount(scan.filesDiscovered)} ${scan.filesDiscovered === 1 ? 'file' : 'files'} found, ${formatBytes(scan.bytesDiscovered)}, ${formatDuration(scan.elapsedMs)} so far`
  }

  function getPercent(): number | null {
    if (isReading) return toPercent(reading.fraction)
    const hasTotal = step === 'pictures' && pictures.step === 'reading' && pictures.total > 0
    return hasTotal ? toPercent(pictures.done / pictures.total) : null
  }

  return (
    <LoadingScreen
      icon={FolderSearch}
      title={`Checking ${rootName} for duplicates`}
      detail={getDetail()}
      percent={getPercent()}
      steps={STEPS}
      currentIndex={STEP_INDEX[step]}
      note="This happens on your device, and nothing is uploaded. You can use other pages meanwhile."
      onStop={onStop}
    >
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
    </LoadingScreen>
  )
}
