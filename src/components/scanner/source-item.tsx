import { Cloud, Monitor, type LucideIcon } from 'lucide-react'

import { ConnectionLabel } from '@/components/scanner/connection-label'
import { cn } from '@/lib/utils'
import type { FileSource, FileSourceKind } from '@/types'

const SOURCE_ICONS: Record<FileSourceKind, LucideIcon> = {
  local: Monitor,
  'google-drive': Cloud,
}

function describeSource(source: FileSource): string {
  if (source.connection.status === 'error') return source.connection.message
  if (source.connection.status === 'expired') return 'Connect again to continue.'
  switch (source.kind) {
    case 'local':
      return source.rootName
        ? `Folder: ${source.rootName}`
        : 'A folder you choose on this computer.'
    case 'google-drive':
      return source.accountEmail ?? 'Files stored in your Google account.'
  }
}

export function SourceItem({ source, className }: { source: FileSource; className?: string }) {
  const Icon = SOURCE_ICONS[source.kind]
  return (
    <div className={cn('flex min-w-0 items-start gap-3.5', className)}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-warm text-foreground">
        <Icon className="size-[1.125rem]" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 className="font-semibold tracking-[-0.01em]">{source.label}</h3>
          {source.kind === 'local' ? (
            source.rootName === null && (
              <span className="inline-flex items-center rounded-full border border-border bg-surface-warm px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                No folder chosen
              </span>
            )
          ) : (
            <ConnectionLabel status={source.connection.status} />
          )}
        </div>
        <p className="mt-1 text-sm break-words text-muted-foreground">{describeSource(source)}</p>
      </div>
    </div>
  )
}
