import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import type { CleanupItem } from '@/core/cleanup/cleanup-plan'
import { cleanup } from '@/hooks/use-cleanup'
import { formatBytes, formatCount } from '@/lib/format'

interface CleanupConfirmationProps {
  open: boolean
  items: readonly CleanupItem[]
  totalBytes: number
  rootName: string
  onClose: () => void
}

/** The only place where a deletion can be approved. */
export function CleanupConfirmation({
  open,
  items,
  totalBytes,
  rootName,
  onClose,
}: CleanupConfirmationProps) {
  const [isUnderstood, setIsUnderstood] = useState(false)
  const files = `${formatCount(items.length)} ${items.length === 1 ? 'File' : 'Files'}`

  const keptCount = new Set(items.map(({ group }) => group.id)).size

  function confirm() {
    const approval = cleanup.prepareApproval()
    onClose()
    // Must run within this click, because the browser may ask for permission.
    if (approval) void cleanup.start({ ...approval, approvedAt: new Date().toISOString() })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <div className="p-6 pb-0">
          <DialogTitle className="text-lg font-semibold">
            Delete {files.toLowerCase()} from {rootName}?
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed text-muted-foreground">
            This frees up {formatBytes(totalBytes)}. You keep {formatCount(keptCount)}{' '}
            {keptCount === 1 ? 'copy' : 'copies'} of these files. The deleted files may not go to
            the Recycle Bin, and CipherSpan can't bring them back.
          </DialogDescription>
        </div>
        <ul
          className="mx-6 mt-4 max-h-64 min-h-16 divide-y overflow-y-auto rounded-md border text-sm"
          aria-label="Files to delete"
          // Lets the keyboard scroll a long list.
          tabIndex={0}
        >
          {items.map(({ group, file }) => (
            <li key={file.id} className="px-3 py-2">
              <span className="block break-all">
                {rootName}/{file.relativePath}
              </span>
              <span className="block break-all text-muted-foreground">
                {formatBytes(group.sizeBytes)}, keeping {group.retained.relativePath}
              </span>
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
          I have checked this list, and I understand that these files may be deleted permanently.
        </label>
        <div className="mt-6 flex flex-wrap justify-end gap-3 rounded-b-lg border-t bg-muted/60 px-6 py-4">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant="destructive" disabled={!isUnderstood} onClick={confirm}>
            Delete {files}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
