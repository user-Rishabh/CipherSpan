import { ChevronRight, CircleAlert } from 'lucide-react'
import { useId } from 'react'

import { MatchDetails } from '@/components/duplicates/match-details'
import { RecommendationPanel } from '@/components/staging/recommendation-panel'
import { StagingConflicts } from '@/components/staging/staging-conflicts'
import { StagingActions } from '@/components/staging/staging-actions'
import { StagingFileList } from '@/components/staging/staging-file-list'
import { ISSUE_MESSAGES } from '@/components/staging/staging-labels'
import { StagingStatusLabel } from '@/components/staging/staging-status-label'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import { calculatePotentialBytes } from '@/core/staging/staging-calculator'
import { getStagingStatus, validateForStaging } from '@/core/staging/staging-validator'
import { useStagingConflicts } from '@/hooks/use-staging'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { StagingDecision, StagingGroup } from '@/types'

interface StagingGroupCardProps {
  group: StagingGroup
  decision: StagingDecision | undefined
  rootName: string
  expanded: boolean
  onToggle: () => void
}

export function StagingGroupCard({
  group,
  decision,
  rootName,
  expanded,
  onToggle,
}: StagingGroupCardProps) {
  const detailsId = useId()
  const findConflicts = useStagingConflicts()
  const status = getStagingStatus(group, decision)
  const issues = status === 'excluded' ? [] : validateForStaging(group, decision)
  const conflicts = status === 'staged' ? [] : findConflicts(group, decision)
  const name = group.files[0]?.name

  return (
    <article>
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggle}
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
            <span className="block truncate font-medium" title={name}>
              {name}
            </span>
            <span className="block text-sm text-muted-foreground">
              {formatCount(group.files.length)} copies, {formatBytes(group.sizeBytes)} each
            </span>
          </span>
          <span className="flex items-center gap-4 max-sm:basis-full max-sm:justify-between max-sm:pl-7">
            <StagingStatusLabel status={status} />
            <span className="text-right text-sm sm:w-28">
              <span className="block font-medium tabular-nums">
                {formatBytes(calculatePotentialBytes(group, decision))}
              </span>
              <span className="block text-muted-foreground">can be freed</span>
            </span>
          </span>
        </button>
      </h3>

      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40 px-5 py-4">
        {expanded && (
          <>
            <RecommendationPanel group={group} decision={decision} rootName={rootName} />
            <StagingFileList
              group={group}
              decision={decision}
              isExcluded={status === 'excluded'}
              rootName={rootName}
            />
            {issues.map((issue) => (
              <p
                key={issue}
                role="status"
                className={cn(
                  'mt-4 flex gap-2.5 text-sm',
                  status === 'needs-attention' && 'text-destructive',
                )}
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {ISSUE_MESSAGES[issue]}
              </p>
            ))}
            <StagingConflicts conflicts={conflicts} />
            <StagingActions groupId={group.id} status={status} isBlocked={conflicts.length > 0} />
            <MatchDetails
              fingerprint={getFingerprint(group)}
              isVerified={group.verification === 'verified'}
              sizeBytes={group.sizeBytes}
              groupId={group.id}
              driveFiles={group.files.flatMap(({ name, drive }) =>
                drive ? [{ name, id: drive.fileId }] : [],
              )}
            />
          </>
        )}
      </div>
    </article>
  )
}
