import { cn } from '@/lib/utils'
import type { SourceConnection } from '@/types'

type ConnectionStatus = SourceConnection['status']

const CONNECTION: Record<ConnectionStatus, { label: string; dot: string }> = {
  disconnected: { label: 'Not connected', dot: 'border border-muted-foreground' },
  connecting: { label: 'Connecting', dot: 'animate-pulse bg-primary' },
  connected: { label: 'Connected', dot: 'bg-success' },
  expired: { label: 'Sign-in expired', dot: 'bg-destructive' },
  error: { label: 'Connection failed', dot: 'bg-destructive' },
}

export function ConnectionLabel({ status }: { status: ConnectionStatus }) {
  const { label, dot } = CONNECTION[status]
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <span className={cn('size-2 rounded-full', dot)} aria-hidden />
      {label}
    </span>
  )
}
