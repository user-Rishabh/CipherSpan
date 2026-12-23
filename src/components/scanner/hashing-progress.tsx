import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { formatBytes, formatCount, formatDuration } from '@/lib/format'
import type { ActiveHashJob, HashingProgress as HashingProgressData } from '@/types'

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

interface HashingProgressProps {
  progress: HashingProgressData
  onCancel: () => void
}

export function HashingProgress({ progress, onCancel }: HashingProgressProps) {
  const percent = toPercent(progress.fraction)

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <h2 role="status" className="font-semibold">
          {progress.status === 'preparing' ? 'Checking file access' : 'Calculating file hashes'}
        </h2>
        <Button variant="outline" onClick={onCancel}>
          Cancel Hashing
        </Button>
      </div>

      <div className="mt-4 flex items-center gap-4">
        <Progress value={percent} aria-label="Overall progress" className="flex-1" />
        <span className="w-10 text-right text-sm font-medium tabular-nums">{percent}%</span>
      </div>

      <div className="mt-5">
        <StatList
          stats={[
            {
              label: 'Files completed',
              value: formatCount(progress.filesHashed + progress.filesFailed),
            },
            { label: 'Files remaining', value: formatCount(progress.filesRemaining) },
            { label: 'Data processed', value: formatBytes(progress.bytesProcessed) },
            { label: 'Elapsed time', value: formatDuration(progress.elapsedMs) },
          ]}
        />
      </div>

      {progress.activeJobs.length > 0 && (
        <div className="mt-6 border-t pt-4">
          <h3 className="text-sm font-medium">Now processing</h3>
          <ul className="mt-3 space-y-3">
            {progress.activeJobs.map((job) => (
              <ActiveFile key={job.fileId} job={job} />
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
