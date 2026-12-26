import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import type { DriveCleanupProgress } from '@/core/drive-cleanup/drive-cleanup-types'
import { formatCount } from '@/lib/format'

interface DriveCleanupProgressPanelProps {
  progress: DriveCleanupProgress
  onCancel: () => void
}

export function DriveCleanupProgressPanel({ progress, onCancel }: DriveCleanupProgressPanelProps) {
  const { total, trashed, skipped, failed, current, isCancelling } = progress
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <h2 role="status" className="font-semibold">
          {isCancelling ? 'Stopping after the current files' : 'Moving files to Trash'}
        </h2>
        <Button variant="outline" onClick={onCancel} disabled={isCancelling}>
          Stop
        </Button>
      </div>
      <Progress
        value={Math.floor(((trashed + skipped + failed) / total) * 100)}
        aria-label="Overall progress"
        className="mt-4"
      />
      <p className="mt-3 text-sm">
        Checking each file, and the copy you keep, just before moving it
      </p>
      <ul className="mt-1 min-h-15 text-sm text-muted-foreground" aria-label="Current files">
        {current.map((path) => (
          <li key={path} className="truncate" title={path}>
            {path}
          </li>
        ))}
      </ul>
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Files to move', value: formatCount(total) },
            { label: 'Moved to Trash', value: formatCount(trashed) },
            { label: 'Needs attention', value: formatCount(skipped) },
            { label: 'Not moved', value: formatCount(failed) },
          ]}
        />
      </div>
      <p className="mt-5 text-sm text-muted-foreground">
        Keep this page open until this has finished.
      </p>
    </Card>
  )
}
