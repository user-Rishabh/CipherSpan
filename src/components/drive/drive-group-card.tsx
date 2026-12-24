import { ChevronRight } from 'lucide-react'
import { useId, useState } from 'react'

import { DuplicateFileTable } from '@/components/duplicates/duplicate-file-table'
import { Fingerprint } from '@/components/duplicates/fingerprint'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DuplicateGroup } from '@/types'

export function DriveGroupCard({ group }: { group: DuplicateGroup }) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()
  const [first] = group.files
  const { algorithm, value } = getFingerprint(group)
  const redundantCopies = group.fileCount - 1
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
              {formatCount(group.fileCount)} identical files, {formatBytes(group.sizeBytes)} each
            </span>
          </span>
          <span className="flex items-center gap-6 text-sm max-sm:basis-full max-sm:justify-between max-sm:pl-7">
            <span className="text-success">
              Verified by {algorithm === 'md5' ? 'MD5' : 'SHA-256'}
            </span>
            <span className="text-right sm:w-24">
              <span className="block font-medium tabular-nums">
                {formatBytes(group.recoverableBytes)}
              </span>
              <span className="block text-muted-foreground">redundant</span>
            </span>
          </span>
        </button>
      </h3>

      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40 px-5 py-4">
        {expanded && (
          <>
            <Fingerprint algorithm={algorithm} value={value} isVerified />
            <p className="mt-3 text-sm break-all text-muted-foreground">Group ID: {group.id}</p>
            <p className="mt-3 text-sm">
              {formatCount(redundantCopies)} duplicate {redundantCopies === 1 ? 'copy' : 'copies'} ×{' '}
              {formatBytes(group.sizeBytes)} = {formatBytes(group.recoverableBytes)} of potential
              redundant storage, if one file is kept.
            </p>
            {algorithm === 'md5' && (
              <p className="mt-2 text-sm text-muted-foreground">
                Google gave no SHA-256 for at least one of these files, so they were matched by MD5.
                Accidental matches are practically impossible, but a file can be made on purpose to
                share the MD5 of another.
              </p>
            )}
            {foreignCount > 0 && (
              <p className="mt-2 text-sm text-muted-foreground">
                {formatCount(foreignCount)} of these files{' '}
                {foreignCount === 1 ? 'belongs' : 'belong'} to someone else and{' '}
                {foreignCount === 1 ? "doesn't" : "don't"} use your storage, so you could recover
                less than this.
              </p>
            )}
            <DuplicateFileTable files={group.files} rootName={MY_DRIVE} />
          </>
        )}
      </div>
    </article>
  )
}
