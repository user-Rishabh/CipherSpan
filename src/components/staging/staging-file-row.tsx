import { DriveLink } from '@/components/drive/drive-link'
import { FileAssessment } from '@/components/staging/file-assessment'
import { RetentionSelector } from '@/components/staging/retention-selector'
import { Button } from '@/components/ui/button'
import { useStagingContext } from '@/hooks/use-staging'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CandidateAssessment, FileSourceKind, StagingFile } from '@/types'

export type FileRole = 'undecided' | 'retained' | 'candidate' | 'excluded'

const ROLES: Record<FileRole, { label: string; row: string; text: string }> = {
  undecided: { label: 'Not decided', row: 'border-l-transparent', text: 'text-muted-foreground' },
  retained: { label: 'Will be kept', row: 'border-l-success bg-success/5', text: 'text-success' },
  candidate: {
    label: 'Proposed for removal',
    row: 'border-l-destructive bg-destructive/5',
    text: 'text-destructive',
  },
  excluded: {
    label: 'Excluded from cleanup',
    row: 'border-l-input',
    text: 'text-muted-foreground',
  },
}

const SOURCE_LABELS: Record<FileSourceKind, string> = {
  local: 'Local Storage',
  'google-drive': 'Google Drive',
}

interface StagingFileRowProps {
  groupId: string
  file: StagingFile
  role: FileRole
  isRetained: boolean
  isRecommended: boolean
  assessment: CandidateAssessment | undefined
  isGroupExcluded: boolean
  isVerified: boolean
  rootName: string
}

export function StagingFileRow({
  groupId,
  file,
  role,
  isRetained,
  isRecommended,
  assessment,
  isGroupExcluded,
  isVerified,
  rootName,
}: StagingFileRowProps) {
  const { staging } = useStagingContext()
  const { label, row, text } = ROLES[role]
  const isFileExcluded = role === 'excluded' && !isGroupExcluded
  const location = getLocation(file) || rootName

  return (
    <li className={cn('flex flex-col gap-3 border-l-4 p-4 md:flex-row md:items-center', row)}>
      <RetentionSelector
        groupId={groupId}
        file={file}
        checked={isRetained && !isGroupExcluded}
        disabled={isGroupExcluded}
      />
      <div className="min-w-0 flex-1 text-sm md:pl-3">
        <p className="font-medium break-words">
          {file.name}
          {isRecommended && (
            <span className="ml-2 inline-block rounded-sm bg-accent px-1.5 py-0.5 text-[0.8125rem] leading-none text-accent-foreground">
              Recommended
            </span>
          )}
        </p>
        <p className="mt-0.5 break-words text-muted-foreground">{location}</p>
        <p className="mt-0.5 text-muted-foreground">
          {formatBytes(file.sizeBytes)}, modified{' '}
          {file.modifiedAt ? formatDateTime(file.modifiedAt) : 'at an unknown time'}
        </p>
        <p className="mt-0.5 text-muted-foreground">
          {SOURCE_LABELS[file.sourceKind]},{' '}
          {isVerified
            ? file.drive
              ? 'fingerprint from Google matches'
              : 'content verified when scanned'
            : 'content not verified'}
          {file.drive?.ownedByMe === false && ', owned by someone else'}
          {file.drive?.webViewLink && (
            <DriveLink name={file.name} href={file.drive.webViewLink} className="ml-1 align-middle" />
          )}
        </p>
        {assessment && <FileAssessment assessment={assessment} />}
      </div>
      <div className="flex items-center justify-between gap-4 md:justify-end">
        <span className={cn('text-sm font-medium', text)}>{label}</span>
        <Button
          variant="outline"
          className="w-24"
          disabled={isRetained || isGroupExcluded}
          aria-label={`${isFileExcluded ? 'Include' : 'Exclude'} ${file.relativePath}`}
          onClick={() => staging.setFileExcluded(groupId, file.id, !isFileExcluded)}
        >
          {isFileExcluded ? 'Include' : 'Exclude'}
        </Button>
      </div>
    </li>
  )
}
