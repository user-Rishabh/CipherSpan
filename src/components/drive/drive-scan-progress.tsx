import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { DriveScanProgress } from '@/core/drive/drive-types'
import { formatCount, formatDuration } from '@/lib/format'

interface DriveScanProgressCardProps {
  progress: DriveScanProgress
  onCancel: () => void
}

export function DriveScanProgressCard({ progress, onCancel }: DriveScanProgressCardProps) {
  const { waitingMs } = progress
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <h2 role="status" className="font-semibold">
          Looking through Google Drive
        </h2>
        <Button variant="outline" onClick={onCancel}>
          Stop
        </Button>
      </div>
      {/* No value: Google does not say how many files there are. */}
      <div
        role="progressbar"
        aria-label="Scan in progress"
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <div className="h-full w-1/3 animate-indeterminate rounded-full bg-primary" />
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {waitingMs === null
          ? 'Reading file details from Google.'
          : `Google needs a moment. Trying again in about ${Math.ceil(waitingMs / 1000)} s.`}
      </p>
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Files found', value: formatCount(progress.filesDiscovered) },
            { label: 'Time so far', value: formatDuration(progress.elapsedMs) },
          ]}
        />
      </div>
    </Card>
  )
}
