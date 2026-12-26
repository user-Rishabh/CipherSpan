import { ExternalLink } from 'lucide-react'
import { useState } from 'react'

import { FilePreviewButton } from '@/components/review/file-preview'
import { FileThumbnail } from '@/components/review/file-thumbnail'
import { Button } from '@/components/ui/button'
import type { ReviewContext } from '@/core/staging/smart-review'
import { useStagingContext } from '@/hooks/use-staging'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { FileSourceKind, StagingFile } from '@/types'

export type FileRole =
  /** The user has not said anything about this group yet. */
  | 'open'
  | 'kept'
  | 'removed'
  /** Always stays, whatever the user decides. */
  | 'fixed'
  /** Removed since the scan. */
  | 'gone'

const ROWS: Record<FileRole, string> = {
  open: 'border-l-transparent',
  kept: 'border-l-success',
  removed: 'border-l-destructive bg-destructive/5',
  fixed: 'border-l-success',
  gone: 'border-l-transparent opacity-60',
}

const SOURCE_LABELS: Record<FileSourceKind, string> = {
  local: 'On this computer',
  'google-drive': 'In Google Drive',
}

interface KeepOrRemoveProps {
  role: 'open' | 'kept' | 'removed'
  fileName: string
  /** Set for the last copy that stays. */
  isLastKept: boolean
  onChange: (remove: boolean) => void
}

/** The one decision about a file. Nothing is chosen in advance. */
function KeepOrRemove({ role, fileName, isLastKept, onChange }: KeepOrRemoveProps) {
  const option =
    'h-9 px-3.5 text-sm font-medium outline-none first:rounded-l-md last:rounded-r-md focus-visible:ring-[3px] focus-visible:ring-ring/40 enabled:cursor-pointer disabled:cursor-not-allowed'
  return (
    <div role="group" aria-label={`Keep or remove ${fileName}`} className="inline-flex shrink-0">
      <button
        type="button"
        aria-pressed={role === 'kept'}
        onClick={() => role !== 'kept' && onChange(false)}
        className={cn(
          option,
          'border border-r-0 border-input',
          role === 'kept'
            ? 'bg-accent text-accent-foreground'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        Keep
      </button>
      <button
        type="button"
        aria-pressed={role === 'removed'}
        disabled={isLastKept}
        title={isLastKept ? 'One copy always stays. Keep another copy first.' : undefined}
        onClick={() => role !== 'removed' && onChange(true)}
        className={cn(
          option,
          'border border-input',
          role === 'removed'
            ? 'bg-destructive text-destructive-foreground'
            : 'text-muted-foreground hover:text-foreground disabled:text-subtle/50',
        )}
      >
        Remove
      </button>
    </div>
  )
}

interface StagingFileRowProps {
  groupId: string
  file: StagingFile
  role: FileRole
  isLastKept: boolean
  isSuggested: boolean
  /** False if CipherSpan isn't sure that the copies are the same. */
  canDecide: boolean
  context: ReviewContext
}

export function StagingFileRow({
  groupId,
  file,
  role,
  isLastKept,
  isSuggested,
  canDecide,
  context,
}: StagingFileRowProps) {
  const { staging } = useStagingContext()
  const [wasRefused, setWasRefused] = useState(false)
  const location = getLocation(file) || context.rootName

  return (
    <li className={cn('border-l-4 p-4', ROWS[role])}>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <FileThumbnail file={file} />
          <div className="min-w-0 text-sm">
            <p className="font-medium break-words">
              {file.name}
              {isSuggested && (
                <span className="ml-2 inline-block rounded-sm bg-accent px-1.5 py-0.5 text-[0.8125rem] leading-none text-accent-foreground">
                  Best copy
                </span>
              )}
            </p>
            <p className="mt-0.5 break-words text-muted-foreground">
              {SOURCE_LABELS[file.sourceKind]}, in {location}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {formatBytes(file.sizeBytes)}, modified{' '}
              {file.modifiedAt ? formatDateTime(file.modifiedAt) : 'at an unknown time'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 md:shrink-0 md:justify-end">
          {role === 'gone' && <p className="text-sm text-muted-foreground">Already removed</p>}
          {role === 'fixed' && (
            <p className="text-sm text-muted-foreground">
              {file.drive?.ownedByMe === false
                ? "Stays, it's someone else's file"
                : 'Stays on this computer'}
            </p>
          )}
          {role !== 'gone' && <FilePreviewButton file={file} />}
          {role !== 'gone' && file.drive?.webViewLink && (
            <Button asChild variant="ghost">
              <a
                href={file.drive.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${file.name} in Google Drive`}
              >
                <ExternalLink aria-hidden />
                Open
              </a>
            </Button>
          )}
          {role !== 'gone' && role !== 'fixed' && canDecide && (
            <KeepOrRemove
              role={role}
              fileName={file.relativePath}
              isLastKept={isLastKept}
              onChange={(remove) =>
                setWasRefused(!staging.setFileStaged(groupId, file.id, remove, context))
              }
            />
          )}
        </div>
      </div>
      {wasRefused && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          That didn't work. One of these files may already be used in another review.
        </p>
      )}
    </li>
  )
}
