import { STATUS_LABELS } from '@/components/staging/staging-labels'
import { cn } from '@/lib/utils'
import type { StagingStatus } from '@/types'

const STYLES: Record<StagingStatus, string> = {
  unreviewed: 'bg-secondary text-muted-foreground',
  'under-review': 'bg-secondary text-foreground',
  ready: 'bg-accent text-accent-foreground',
  staged: 'bg-primary-strong text-primary-foreground',
  excluded: 'border border-input text-muted-foreground',
  'needs-attention': 'bg-destructive/10 text-destructive',
}

export function StagingStatusLabel({ status }: { status: StagingStatus }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-sm px-2 text-[0.8125rem] font-medium whitespace-nowrap',
        STYLES[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  )
}
