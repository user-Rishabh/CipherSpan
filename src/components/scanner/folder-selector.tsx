import { CircleAlert, FolderOpen, RotateCw } from 'lucide-react'

import { SourceItem } from '@/components/scanner/source-item'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { FileSource, ScanStatus } from '@/types'

interface FolderSelectorProps {
  source: FileSource
  status: ScanStatus
  /** Set while other work depends on the current folder. */
  locked: boolean
  failureMessage: string | null
  onSelect: () => void
  onRescan: () => void
}

export function FolderSelector({
  source,
  status,
  locked,
  failureMessage,
  onSelect,
  onRescan,
}: FolderSelectorProps) {
  const busy = locked || status === 'requesting-permission' || status === 'scanning'
  const hasFolder = source.connection.status === 'connected'

  return (
    <Card>
      <SourceItem source={source} className="p-5" />
      {failureMessage && (
        <p role="alert" className="flex gap-2.5 px-5 pb-5 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {failureMessage}
        </p>
      )}
      <div className="flex flex-col gap-3 rounded-b-lg border-t bg-muted/60 p-5 sm:flex-row sm:items-center">
        <Button onClick={onSelect} disabled={busy}>
          <FolderOpen aria-hidden />
          Select Folder to Scan
        </Button>
        {hasFolder && (
          <Button variant="outline" onClick={onRescan} disabled={busy}>
            <RotateCw aria-hidden />
            Scan Again
          </Button>
        )}
        {status === 'requesting-permission' && (
          <p role="status" className="text-sm text-muted-foreground">
            Waiting for you to choose a folder and allow access.
          </p>
        )}
      </div>
    </Card>
  )
}
