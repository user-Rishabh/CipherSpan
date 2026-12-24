import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import type { DriveCleanupItem } from '@/core/drive-cleanup/drive-cleanup-plan'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { formatBytes, formatCount } from '@/lib/format'

interface DriveCleanupConfirmationProps {
  open: boolean
  items: readonly DriveCleanupItem[]
  totalBytes: number
  account: string
  onClose: () => void
}

/** The only place where a Drive cleanup can be approved. */
export function DriveCleanupConfirmation({
  open,
  items,
  totalBytes,
  account,
  onClose,
}: DriveCleanupConfirmationProps) {
  const [isUnderstood, setIsUnderstood] = useState(false)
  const files = `${formatCount(items.length)} ${items.length === 1 ? 'File' : 'Files'}`

  function confirm() {
    const approval = driveCleanup.prepareApproval()
    onClose()
    if (approval) void driveCleanup.start({ ...approval, approvedAt: new Date().toISOString() })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <div className="p-6 pb-0">
          <DialogTitle className="text-lg font-semibold">
            Move {files.toLowerCase()} to the Google Drive trash?
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed text-muted-foreground">
            This changes the Google Drive of {account}. The files use {formatBytes(totalBytes)}, which
            you get back once the trash is emptied. You can restore them in Google Drive until then.
            Google deletes files permanently after 30 days in the trash.
          </DialogDescription>
        </div>
        <ul
          className="mx-6 mt-4 max-h-64 min-h-16 divide-y overflow-y-auto rounded-md border text-sm"
          aria-label="Files to move to the trash"
          // Lets the keyboard scroll a long list.
          tabIndex={0}
        >
          {items.map(({ group, file }) => (
            <li key={file.id} className="px-3 py-2">
              <span className="block break-all">{file.relativePath}</span>
              <span className="block break-all text-muted-foreground">
                {formatBytes(group.sizeBytes)}, keeping {group.master.relativePath}
              </span>
              {/* Drive allows equal names in one folder, so only the IDs tell these apart. */}
              {file.relativePath === group.master.relativePath && (
                <span className="block break-all text-muted-foreground">
                  File ID: {file.driveFileId}, keeping {group.master.driveFileId}
                </span>
              )}
            </li>
          ))}
        </ul>
        <label className="mx-6 mt-4 flex cursor-pointer gap-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            checked={isUnderstood}
            onChange={(event) => setIsUnderstood(event.target.checked)}
            className="mt-1 size-4 shrink-0 accent-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          />
          I have checked this list, and I want to move these files to the trash. People I share them
          with may lose access.
        </label>
        <div className="mt-6 flex flex-wrap justify-end gap-3 rounded-b-lg border-t bg-muted/60 px-6 py-4">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant="destructive" disabled={!isUnderstood} onClick={confirm}>
            Move {files} to Trash
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
