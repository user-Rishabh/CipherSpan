import { ChevronRight } from 'lucide-react'
import { useId, useState } from 'react'

import { DuplicateFileTable } from '@/components/duplicates/duplicate-file-table'
import { MatchBadge } from '@/components/duplicates/match-badge'
import { MatchDetails } from '@/components/duplicates/match-details'
import { listDriveIds } from '@/lib/file-list'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DuplicateGroup } from '@/types'

export function DriveGroupCard({ group }: { group: DuplicateGroup }) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()
  const [first] = group.files
  const foreignCount = group.files.filter(
    ({ origin }) => origin.kind === 'google-drive' && origin.ownedByMe === false,
  ).length

  return (
    <article>
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded(!expanded)}
          className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4 text-left outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset sm:flex-nowrap"
        >
          <ChevronRight
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              expanded && 'rotate-90',
            )}
            aria-hidden
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium" title={first.name}>
              {first.name}
            </span>
            <span className="block text-sm text-muted-foreground">
              {formatCount(group.fileCount)} copies, {formatBytes(group.sizeBytes)} each
            </span>
          </span>
          <span className="flex items-center gap-6 text-sm max-sm:basis-full max-sm:justify-between max-sm:pl-7">
            <MatchBadge isVerified />
            <span className="text-right sm:w-28">
              <span className="block font-medium tabular-nums">
                {formatBytes(group.recoverableBytes)}
              </span>
              <span className="block text-muted-foreground">can be freed</span>
            </span>
          </span>
        </button>
      </h3>

      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40 px-5 py-4">
        {expanded && (
          <>
            {foreignCount > 0 && (
              <p className="mb-4 text-sm text-muted-foreground">
                {formatCount(foreignCount)} of these files{' '}
                {foreignCount === 1 ? 'belongs' : 'belong'} to someone else and{' '}
                {foreignCount === 1 ? "doesn't" : "don't"} use your storage, so you may free up less
                than this.
              </p>
            )}
            <DuplicateFileTable files={group.files} rootName={MY_DRIVE} />
            <MatchDetails
              fingerprint={getFingerprint(group)}
              isVerified
              sizeBytes={group.sizeBytes}
              groupId={group.id}
              driveFiles={listDriveIds(group.files)}
            />
          </>
        )}
      </div>
    </article>
  )
}
