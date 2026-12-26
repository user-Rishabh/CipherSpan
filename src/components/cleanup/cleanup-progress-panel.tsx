import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { formatCount } from '@/lib/format'
import type { CleanupProgress } from '@/types'

const STEPS: Record<CleanupProgress['step'], string> = {
  preparing: 'Your browser asks if CipherSpan may change this folder. Allow it to continue.',
  verifying: 'Checking the file and the copy to keep',
  deleting: 'Deleting the file',
}

interface CleanupProgressPanelProps {
  progress: CleanupProgress
  onCancel: () => void
}

export function CleanupProgressPanel({ progress, onCancel }: CleanupProgressPanelProps) {
  const { total, verified, deleted, skipped, failed, step, isCancelling, currentPath } = progress
  const processed = deleted + skipped + failed

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <h2 role="status" className="font-semibold">
          {isCancelling ? 'Stopping after the current step' : 'Deleting the files you chose'}
        </h2>
        <Button
          variant="outline"
          onClick={onCancel}
          disabled={isCancelling || step === 'preparing'}
        >
          Stop
        </Button>
      </div>
      <Progress
        value={Math.floor((processed / total) * 100)}
        aria-label="Overall progress"
        className="mt-4"
      />
      <p className="mt-3 text-sm">{STEPS[step]}</p>
      <p className="mt-0.5 min-h-5 text-sm break-all text-muted-foreground">{currentPath}</p>
      <div className="mt-5">
        <StatList
          stats={[
            { label: 'Files to delete', value: formatCount(total) },
            { label: 'Checked', value: formatCount(verified) },
            { label: 'Deleted', value: formatCount(deleted) },
            { label: 'Skipped', value: formatCount(skipped) },
            { label: 'Not deleted', value: formatCount(failed) },
          ]}
        />
      </div>
      <p className="mt-5 text-sm text-muted-foreground">
        Keep this page open until this has finished.
      </p>
    </Card>
  )
}
