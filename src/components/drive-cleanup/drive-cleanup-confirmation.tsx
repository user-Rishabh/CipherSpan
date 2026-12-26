import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { TechnicalDetails } from '@/components/ui/technical-details'
import type { DriveCleanupItem } from '@/core/drive-cleanup/drive-cleanup-plan'
import type {
  DriveCleanupFile,
  DriveCleanupGroup,
  DriveCleanupMaster,
} from '@/core/drive-cleanup/drive-cleanup-types'
import { driveCleanup } from '@/hooks/use-drive-cleanup'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatCount } from '@/lib/format'

interface DriveCleanupConfirmationProps {
  open: boolean
  items: readonly DriveCleanupItem[]
  totalBytes: number
  account: string
  rootName: string
  onClose: () => void
}

/** Files of one group together, so that the kept copy is shown once and apart from them. */
function groupItems(items: readonly DriveCleanupItem[]) {
  const groups = new Map<string, { group: DriveCleanupGroup; files: DriveCleanupFile[] }>()
  for (const { group, file } of items) {
    const entry = groups.get(group.id) ?? { group, files: [] }
    entry.files.push(file)
    groups.set(group.id, entry)
  }
  return [...groups.values()]
}

function describePlace(file: DriveCleanupFile | DriveCleanupMaster, rootName: string): string {
  const location = getLocation(file)
  return 'driveFileId' in file
    ? `In Google Drive, ${location}`
    : `On this computer, ${location ? `${rootName}/${location}` : rootName}`
}

/** The only place where a Drive cleanup can be approved. */
export function DriveCleanupConfirmation({
  open,
  items,
  totalBytes,
  account,
  rootName,
  onClose,
}: DriveCleanupConfirmationProps) {
  const [isUnderstood, setIsUnderstood] = useState(false)
  const [isNotSynced, setIsNotSynced] = useState(false)
  const keepsLocalCopy = items.some(({ group }) => group.master.kind === 'local')
  const files = `${formatCount(items.length)} ${items.length === 1 ? 'File' : 'Files'}`

  const keptCount = new Set(items.map(({ group }) => group.id)).size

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
            Move {files.toLowerCase()} to Google Drive Trash?
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed text-muted-foreground">
            This changes the Google Drive of {account}. You keep {formatCount(keptCount)}{' '}
            {keptCount === 1 ? 'copy' : 'copies'} of these files. The files that go use{' '}
            {formatBytes(totalBytes)}, which you get back when Trash is emptied. Until then, you can
            restore them in Google Drive. Google deletes files permanently after 30 days in Trash.
          </DialogDescription>
        </div>
        <ul
          className="mx-6 mt-4 max-h-72 min-h-24 divide-y overflow-y-auto rounded-md border text-sm"
          aria-label="Files to move to Trash, with the copy that is kept"
          // Lets the keyboard scroll a long list.
          tabIndex={0}
        >
          {groupItems(items).map(({ group, files }) => (
            <li key={group.id}>
              <div className="border-l-4 border-l-success bg-success/5 px-3 py-2">
                <p className="font-medium text-success">You keep this file</p>
                <p className="mt-0.5 break-all">{group.master.name}</p>
                <p className="break-all text-muted-foreground">
                  {describePlace(group.master, rootName)}
                </p>
              </div>
              <ul className="divide-y border-t">
                {files.map((file) => (
                  <li key={file.id} className="border-l-4 border-l-destructive px-3 py-2">
                    <p className="font-medium text-destructive">Goes to Trash</p>
                    <p className="mt-0.5 flex justify-between gap-4">
                      <span className="break-all">{file.name}</span>
                      <span className="shrink-0 tabular-nums">{formatBytes(group.sizeBytes)}</span>
                    </p>
                    <p className="break-all text-muted-foreground">
                      {describePlace(file, rootName)}
                    </p>
                    {/* Drive allows equal names in one folder, so only the ID is certain. */}
                    <TechnicalDetails className="mt-1">
                      <span className="break-all">File ID: {file.driveFileId}</span>
                    </TechnicalDetails>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <dl className="mx-6 mt-3 flex justify-between text-sm">
          <dt className="text-muted-foreground">Space you can free up</dt>
          <dd className="font-semibold tabular-nums">{formatBytes(totalBytes)}</dd>
        </dl>
        <label className="mx-6 mt-4 flex cursor-pointer gap-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            checked={isUnderstood}
            onChange={(event) => setIsUnderstood(event.target.checked)}
            className="mt-1 size-4 shrink-0 accent-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          />
          I have checked this list, and I want to move these files to Trash. People I share them
          with may lose access.
        </label>
        {keepsLocalCopy && (
          <label className="mx-6 mt-3 flex cursor-pointer gap-3 text-sm leading-relaxed">
            <input
              type="checkbox"
              checked={isNotSynced}
              onChange={(event) => setIsNotSynced(event.target.checked)}
              className="mt-1 size-4 shrink-0 accent-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
            />
            The folder "{rootName}" isn't synced with Google Drive. If it were, moving the Drive
            copy to Trash would also remove the copy I keep on this computer.
          </label>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3 rounded-b-lg border-t bg-muted/60 px-6 py-4">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={!isUnderstood || (keepsLocalCopy && !isNotSynced)}
            onClick={confirm}
          >
            Move {files} to Trash
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
