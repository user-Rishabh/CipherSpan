import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount, formatDuration } from '@/lib/format'
import type { ScanProgress as Progress } from '@/types'

interface ScanProgressProps {
  progress: Progress
  rootName: string
  onCancel: () => void
}

export function ScanProgress({ progress, rootName, onCancel }: ScanProgressProps) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <h2 role="status" className="min-w-0 font-semibold break-words">
          Looking through {rootName}
        </h2>
        <Button variant="outline" onClick={onCancel}>
          Stop
        </Button>
      </div>

      {/* No value: the total is unknown until every folder has been listed. */}
      <div
        role="progressbar"
        aria-label="Scan in progress"
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <div className="h-full w-1/3 animate-indeterminate rounded-full bg-primary" />
      </div>

      <p className="mt-3 truncate text-sm text-muted-foreground" title={progress.currentPath ?? ''}>
        {progress.currentPath}
      </p>

      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Files found', value: formatCount(progress.filesDiscovered) },
            { label: 'Size so far', value: formatBytes(progress.bytesDiscovered) },
            { label: 'Time so far', value: formatDuration(progress.elapsedMs) },
          ]}
        />
      </div>
    </Card>
  )
}
