import { ExternalLink } from 'lucide-react'
import { useState } from 'react'

import { FilePreviewButton } from '@/components/review/file-preview'
import { FileThumbnail } from '@/components/review/file-thumbnail'
import { FileAssessment } from '@/components/staging/file-assessment'
import { RetentionSelector } from '@/components/staging/retention-selector'
import { Button } from '@/components/ui/button'
import type { ReviewContext } from '@/core/staging/smart-review'
import { useStagingContext } from '@/hooks/use-staging'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CandidateAssessment, FileSourceKind, StagingFile } from '@/types'

export type FileRole =
  | 'undecided'
  | 'retained'
  | 'selected'
  | 'unselected'
  /** Can't be removed in this review, whatever the user decides. */
  | 'fixed'
  /** Removed since the scan. */
  | 'gone'

const ROLES: Record<FileRole, { label: string; row: string; text: string }> = {
  undecided: { label: 'Not decided', row: 'border-l-transparent', text: 'text-muted-foreground' },
  retained: { label: 'You keep this', row: 'border-l-success bg-success/5', text: 'text-success' },
  selected: {
    label: 'Marked for removal',
    row: 'border-l-destructive bg-destructive/5',
    text: 'text-destructive',
  },
  unselected: { label: 'Not selected', row: 'border-l-input', text: 'text-muted-foreground' },
  fixed: { label: 'Stays', row: 'border-l-input', text: 'text-muted-foreground' },
  gone: { label: 'Already removed', row: 'border-l-transparent', text: 'text-muted-foreground' },
}

const SOURCE_LABELS: Record<FileSourceKind, string> = {
  local: 'On this computer',
  'google-drive': 'In Google Drive',
}

interface StagingFileRowProps {
  groupId: string
  file: StagingFile
  role: FileRole
  /** Whether the user chose this file as the one to keep. */
  isChosen: boolean
  canSelect: boolean
  isRecommended: boolean
  assessment: CandidateAssessment | undefined
  isKeepingAll: boolean
  isVerified: boolean
  context: ReviewContext
}

export function StagingFileRow({
  groupId,
  file,
  role,
  isChosen,
  canSelect,
  isRecommended,
  assessment,
  isKeepingAll,
  isVerified,
  context,
}: StagingFileRowProps) {
  const { staging } = useStagingContext()
  const [wasRefused, setWasRefused] = useState(false)
  const { label, row, text } = ROLES[role]
  const location = getLocation(file) || context.rootName
  const isSelected = role === 'selected'
  const isForeign = file.drive?.ownedByMe === false

  function select() {
    setWasRefused(!staging.setFileStaged(groupId, file.id, !isSelected, context))
  }

  return (
    <li className={cn('border-l-4 p-4', row, role === 'gone' && 'opacity-60')}>
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <div className="flex min-w-0 flex-1 gap-4">
          <FileThumbnail file={file} className="size-16" />
          <div className="min-w-0 text-sm">
            <p className={cn('font-medium', text)}>{label}</p>
            <p className="mt-0.5 font-medium break-words">
              {file.name}
              {isRecommended && (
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
            {isForeign && (
              <p className="mt-0.5 text-muted-foreground">
                Belongs to someone else, so you can't remove it
              </p>
            )}
            {!isVerified && <p className="mt-0.5 text-destructive">Match not confirmed</p>}
            {assessment && <FileAssessment assessment={assessment} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 md:shrink-0 lg:flex-nowrap md:justify-end">
          {role !== 'gone' && (
            <>
              <RetentionSelector
                groupId={groupId}
                file={file}
                checked={isChosen}
                disabled={isKeepingAll}
              />
              {role !== 'fixed' && !isChosen && (
                <label className="flex min-h-9 items-center gap-2 text-sm font-medium whitespace-nowrap has-enabled:cursor-pointer has-disabled:text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={!isSelected && !canSelect}
                    onChange={select}
                    className="size-4 accent-destructive outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  />
                  Remove
                  <span className="sr-only">{file.relativePath}</span>
                </label>
              )}
              <FilePreviewButton file={file} />
              {file.drive?.webViewLink && (
                <Button asChild variant="outline">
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
            </>
          )}
        </div>
      </div>
      {wasRefused && !isSelected && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          This file couldn't be selected. Another review may already use one of these files.
        </p>
      )}
    </li>
  )
}
