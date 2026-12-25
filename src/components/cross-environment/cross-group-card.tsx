import { ChevronRight } from 'lucide-react'
import { useId, useState } from 'react'

import { ALGORITHM_LABELS } from '@/components/cross-environment/cross-labels'
import { DuplicateFileTable } from '@/components/duplicates/duplicate-file-table'
import { Fingerprint } from '@/components/duplicates/fingerprint'
import { getMatchAlgorithms, splitCopies } from '@/core/cross-environment/cross-matcher'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DuplicateGroup } from '@/types'

/** A group whose copies are listed separately for each place. */
export function CrossGroupCard({ group, rootName }: { group: DuplicateGroup; rootName: string }) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()
  const [first] = group.files
  const { local, 'google-drive': drive } = splitCopies(group.files)
  const algorithms = getMatchAlgorithms(group.files)
  const places = [
    local.length > 0 && `${formatCount(local.length)} on this computer`,
    drive.length > 0 && `${formatCount(drive.length)} in Google Drive`,
  ].filter(Boolean)
  const foreignCount = drive.filter(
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
              {places.join(', ')}, {formatBytes(group.sizeBytes)} each
            </span>
          </span>
          <span className="flex items-center gap-6 text-sm max-sm:basis-full max-sm:justify-between max-sm:pl-7">
            <span className="text-success">
              Matched by {algorithms.map((name) => ALGORITHM_LABELS[name]).join(' and ')}
            </span>
            <span className="text-right sm:w-24">
              <span className="block font-medium tabular-nums">
                {formatBytes(group.recoverableBytes)}
              </span>
              <span className="block text-muted-foreground">recoverable</span>
            </span>
          </span>
        </button>
      </h3>

      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40 px-5 py-4">
        {expanded && (
          <>
            <Fingerprint {...getFingerprint(group)} isVerified />
            <p className="mt-3 text-sm">
              {formatCount(group.fileCount)} matching copies. Keeping one would free up to{' '}
              {formatBytes(group.recoverableBytes)} across both places.
            </p>
            {algorithms.includes('md5') && (
              <p className="mt-2 text-sm text-muted-foreground">
                Google gave no SHA-256 for at least one of these files, so it was matched by MD5.
                Accidental matches are practically impossible, but a file can be made on purpose to
                share the MD5 of another.
              </p>
            )}
            {foreignCount > 0 && (
              <p className="mt-2 text-sm text-muted-foreground">
                {formatCount(foreignCount)} of the Drive files{' '}
                {foreignCount === 1 ? 'belongs' : 'belong'} to someone else and{' '}
                {foreignCount === 1 ? "doesn't" : "don't"} use your storage, so you could recover
                less than this.
              </p>
            )}
            {local.length > 0 && (
              <section aria-label="Copies on this computer" className="mt-5">
                <h4 className="text-sm font-semibold">
                  On this computer ({formatCount(local.length)})
                </h4>
                <DuplicateFileTable files={local} rootName={rootName} />
              </section>
            )}
            {drive.length > 0 && (
              <section aria-label="Copies in Google Drive" className="mt-5">
                <h4 className="text-sm font-semibold">
                  In Google Drive ({formatCount(drive.length)})
                </h4>
                <DuplicateFileTable files={drive} rootName={MY_DRIVE} />
              </section>
            )}
          </>
        )}
      </div>
    </article>
  )
}
