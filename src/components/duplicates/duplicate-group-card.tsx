import { ChevronRight, CircleAlert } from 'lucide-react'
import { useId, useState } from 'react'

import { DuplicateFileTable } from '@/components/duplicates/duplicate-file-table'
import { MatchBadge } from '@/components/duplicates/match-badge'
import { MatchDetails } from '@/components/duplicates/match-details'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DuplicateGroup } from '@/types'

interface DuplicateGroupCardProps {
  group: DuplicateGroup
  rootName: string
}

export function DuplicateGroupCard({ group, rootName }: DuplicateGroupCardProps) {
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()
  const [first] = group.files
  const hasOtherNames = group.files.some((file) => file.name !== first.name)
  const isVerified = group.verification === 'verified'

  return (
    <article>
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => setExpanded(!expanded)}
          className="flex w-full items-center gap-3 px-5 py-4 text-left outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset"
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
              {hasOtherNames && ', different names'}
            </span>
          </span>
          <span className="max-sm:hidden">
            <MatchBadge isVerified={isVerified} />
          </span>
          <span className="shrink-0 text-right text-sm sm:w-28">
            <span className="block font-medium tabular-nums">
              {formatBytes(group.recoverableBytes)}
            </span>
            <span className="block text-muted-foreground">can be freed</span>
          </span>
        </button>
      </h3>

      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40 px-5 py-4">
        {expanded && (
          <>
            {!isVerified && (
              <p role="alert" className="mb-4 flex gap-2.5 text-sm text-destructive">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                CipherSpan isn't sure that these files are the same, so they can't be removed. On My
                Computer, open “Technical details” and select “Check All Files Again”.
              </p>
            )}
            <DuplicateFileTable files={group.files} rootName={rootName} />
            <MatchDetails
              fingerprint={{ algorithm: 'sha256', value: group.sha256 }}
              isVerified={isVerified}
              sizeBytes={group.sizeBytes}
              groupId={group.id}
            />
          </>
        )}
      </div>
    </article>
  )
}
