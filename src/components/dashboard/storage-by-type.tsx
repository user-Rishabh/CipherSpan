import { ChartNoAxesColumn } from 'lucide-react'
import { useMemo } from 'react'

import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { formatBytes, formatCount } from '@/lib/format'
import { getStorageByType } from '@/lib/overview'
import type { FileNode } from '@/types'

interface StorageByTypeProps {
  localFiles: readonly FileNode[]
  driveFiles: readonly FileNode[]
}

/** Sizes of the files listed on this visit. The labels carry every value, so no axis is needed. */
export function StorageByType({ localFiles, driveFiles }: StorageByTypeProps) {
  const shares = useMemo(
    () => getStorageByType([...localFiles, ...driveFiles]),
    [localFiles, driveFiles],
  )
  const widest = Math.max(0, ...shares.map(({ bytes }) => bytes))
  const scope =
    localFiles.length > 0 && driveFiles.length > 0
      ? 'My Computer and Google Drive together'
      : localFiles.length > 0
        ? 'My Computer'
        : 'Google Drive'

  return (
    <Card className="flex flex-col">
      <div className="px-5 pt-5">
        <h2 className="font-semibold">What uses your space</h2>
        {shares.length > 0 && <p className="mt-0.5 text-sm text-muted-foreground">{scope}</p>}
      </div>
      {shares.length === 0 ? (
        <EmptyState
          icon={ChartNoAxesColumn}
          title="Nothing to show yet"
          description="After a scan, you can see here which kinds of files use the most space."
        />
      ) : (
        <ul className="space-y-4 p-5">
          {shares.map(({ label, files, bytes }) => (
            <li key={label} title={`${formatCount(files)} files, ${formatBytes(bytes)}`}>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="font-medium">{label}</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatCount(files)} {files === 1 ? 'file' : 'files'},{' '}
                  <span className="text-foreground">{formatBytes(bytes)}</span>
                </span>
              </div>
              <div className="mt-1.5 h-2" aria-hidden>
                <div
                  className="h-full min-w-1 rounded-l-[2px] rounded-r-sm bg-primary"
                  style={{ width: `${widest > 0 ? (bytes / widest) * 100 : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
