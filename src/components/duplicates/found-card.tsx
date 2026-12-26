import { ChevronDown } from 'lucide-react'
import { useId, type ReactNode } from 'react'

import { FileThumbnail } from '@/components/review/file-thumbnail'
import type { MatchType } from '@/lib/found-list'
import { cn } from '@/lib/utils'
import type { FileNode } from '@/types'

const BADGES: Record<MatchType, { label: string; className: string }> = {
  exact: { label: 'Exact copy', className: 'bg-primary/15 text-primary-strong' },
  similar: { label: 'Similar', className: 'bg-secondary text-foreground' },
  possible: { label: 'Maybe similar', className: 'border border-input text-muted-foreground' },
}

interface FoundCardProps {
  file: FileNode
  type: MatchType
  /** Where the files are, and how many. */
  summary: string
  /** Why they are listed. */
  reason: string
  expanded: boolean
  onToggle: () => void
  /** Rendered only while the card is open. */
  children: ReactNode
}

/** One line of the list of everything that was found. It opens to show the files. */
export function FoundCard({
  file,
  type,
  summary,
  reason,
  expanded,
  onToggle,
  children,
}: FoundCardProps) {
  const detailsId = useId()
  const badge = BADGES[type]
  return (
    <article>
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggle}
          className="flex w-full cursor-pointer items-center gap-4 px-4 py-4 text-left outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset sm:px-5"
        >
          <FileThumbnail file={file} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium" title={file.name}>
              {file.name}
            </span>
            <span className="block text-sm text-muted-foreground">{summary}</span>
            <span className="block text-sm break-words text-muted-foreground">{reason}</span>
          </span>
          <span
            className={cn(
              'shrink-0 rounded-sm px-2 py-1 text-[0.8125rem] leading-none font-medium',
              badge.className,
            )}
          >
            {badge.label}
          </span>
          <ChevronDown
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              expanded && 'rotate-180',
            )}
            aria-hidden
          />
        </button>
      </h3>
      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40">
        {expanded && children}
      </div>
    </article>
  )
}
