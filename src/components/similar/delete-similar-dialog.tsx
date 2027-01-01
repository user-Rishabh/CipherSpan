import { AlertTriangle, FileX, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatBytes } from '@/lib/format'
import type { FileNode } from '@/types'

export type DeleteSimilarOutcome =
  | { status: 'deleted'; fileId: string }
  | {
      status: 'rejected'
      reason:
        | 'same-file'
        | 'unsupported'
        | 'permission-denied'
        | 'outside-folder'
        | 'changed'
        | 'unreadable'
        | 'delete-failed'
    }

const REJECTION_MESSAGES: Record<
  Extract<DeleteSimilarOutcome, { status: 'rejected' }>['reason'],
  string
> = {
  'same-file': 'Both entries point to the same file, so nothing was deleted.',
  unsupported: 'This browser cannot delete local files safely.',
  'permission-denied': 'Permission to modify this folder was not granted.',
  'outside-folder': 'This file is no longer inside the scanned folder.',
  changed: 'This file changed since the scan, so it was not deleted.',
  unreadable: 'This file could not be read for verification.',
  'delete-failed': 'The file could not be deleted. It was left untouched.',
}

interface DeleteSimilarButtonProps {
  file: FileNode
  other: FileNode
  disabled?: boolean
  onDelete: (file: FileNode, other: FileNode) => Promise<DeleteSimilarOutcome>
}

export function DeleteSimilarButton({
  file,
  other,
  disabled = false,
  onDelete,
}: DeleteSimilarButtonProps) {
  const [open, setOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleConfirm() {
    setIsDeleting(true)
    setError(null)
    try {
      const outcome = await onDelete(file, other)
      if (outcome.status === 'deleted') {
        setOpen(false)
      } else {
        setError(REJECTION_MESSAGES[outcome.reason])
      }
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isDeleting) {
          setOpen(next)
          if (!next) setError(null)
        }
      }}
    >
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="mt-3 text-destructive hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
      >
        <FileX aria-hidden />
        Delete This Copy
      </Button>
      <DialogContent className="max-w-lg">
        <div className="flex items-start justify-between gap-4 border-b p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
              <AlertTriangle className="size-4" aria-hidden />
            </span>
            <div>
              <DialogTitle className="font-semibold">Delete this picture?</DialogTitle>
              <DialogDescription className="mt-0.5 text-sm text-muted-foreground">
                These pictures are similar, not identical. Deleting this file from your computer
                cannot be undone.
              </DialogDescription>
            </div>
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" disabled={isDeleting} aria-label="Close">
              <X aria-hidden />
            </Button>
          </DialogClose>
        </div>

        <div className="space-y-3 p-5 text-sm">
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="text-xs font-medium text-destructive uppercase">File to delete</p>
            <p className="mt-1 font-medium break-all text-foreground">{file.relativePath}</p>
            {file.sizeBytes !== null && (
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatBytes(file.sizeBytes)}
              </p>
            )}
          </div>
          <div className="rounded-lg border border-border bg-surface-warm p-3">
            <p className="text-xs font-medium text-muted-foreground uppercase">File kept</p>
            <p className="mt-1 font-medium break-all text-foreground">{other.relativePath}</p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2.5 border-t px-5 py-4">
          <Button variant="outline" disabled={isDeleting} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={isDeleting}
            onClick={() => void handleConfirm()}
          >
            {isDeleting ? 'Verifying & Deleting...' : 'Delete Permanently'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
