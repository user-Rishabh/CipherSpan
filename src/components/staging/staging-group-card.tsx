import { ChevronRight, CircleAlert } from 'lucide-react'
import { useId } from 'react'

import { MatchDetails } from '@/components/duplicates/match-details'
import { FileThumbnail } from '@/components/review/file-thumbnail'
import { RecommendationPanel } from '@/components/staging/recommendation-panel'
import { StagingConflicts } from '@/components/staging/staging-conflicts'
import { StagingActions } from '@/components/staging/staging-actions'
import { StagingFileList } from '@/components/staging/staging-file-list'
import { ISSUE_MESSAGES } from '@/components/staging/staging-labels'
import { StagingStatusLabel } from '@/components/staging/staging-status-label'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import {
  getRecoverableBytes,
  listSelectedFiles,
  type ReviewContext,
} from '@/core/staging/smart-review'
import { getStagingStatus, validateForStaging } from '@/core/staging/staging-validator'
import { useStagingConflicts } from '@/hooks/use-staging'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { StagingDecision, StagingGroup } from '@/types'

/** What is kept and what goes, in one line, so that most groups need not be opened. */
function describeOutcome(
  group: StagingGroup,
  decision: StagingDecision | undefined,
  selectedCount: number,
): string {
  if (decision?.intent === 'excluded') return 'All copies stay'
  const chosen = group.files.find(({ id }) => id === decision?.retainedFileId)
  if (chosen) {
    return selectedCount === 0
      ? `You keep ${chosen.relativePath}. Nothing selected yet`
      : `You keep ${chosen.relativePath} and remove ${formatCount(selectedCount)} ${selectedCount === 1 ? 'copy' : 'copies'}`
  }
  const best = group.files.find(({ id }) => id === group.recommendation?.fileId)
  return best ? `Best copy: ${best.relativePath}` : 'No clear best copy. Please choose'
}

interface StagingGroupCardProps {
  group: StagingGroup
  decision: StagingDecision | undefined
  context: ReviewContext
  placeLabel: string
  expanded: boolean
  onToggle: () => void
}

export function StagingGroupCard({
  group,
  decision,
  context,
  placeLabel,
  expanded,
  onToggle,
}: StagingGroupCardProps) {
  const detailsId = useId()
  const findConflicts = useStagingConflicts()
  const status = getStagingStatus(group, decision)
  const issues = status === 'excluded' ? [] : validateForStaging(group, decision)
  const conflicts = status === 'staged' ? [] : findConflicts(group, decision)
  const selected = listSelectedFiles(group, decision, context)
  const removedCount = group.files.filter(({ id }) => context.removedIds.has(id)).length
  const shown =
    group.files.find(
      ({ id }) => id === (decision?.retainedFileId ?? group.recommendation?.fileId),
    ) ?? group.files[0]

  return (
    <article>
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onToggle}
          className="flex w-full flex-wrap items-center gap-x-3 gap-y-3 px-5 py-4 text-left outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:ring-inset sm:flex-nowrap"
        >
          <ChevronRight
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              expanded && 'rotate-90',
            )}
            aria-hidden
          />
          {shown && <FileThumbnail file={shown} />}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium" title={shown?.name}>
              {shown?.name}
            </span>
            <span className="block text-sm text-muted-foreground">
              {placeLabel}, {formatCount(group.files.length)} copies, {formatBytes(group.sizeBytes)}{' '}
              each
            </span>
            <span className="block truncate text-sm text-muted-foreground">
              {describeOutcome(group, decision, selected.length)}
            </span>
          </span>
          <span className="flex items-center gap-4 max-sm:basis-full max-sm:justify-between max-sm:pl-7">
            <StagingStatusLabel status={status} />
            <span className="text-right text-sm sm:w-28">
              <span className="block font-medium tabular-nums">
                {formatBytes(
                  selected.length > 0
                    ? selected.length * group.sizeBytes
                    : getRecoverableBytes(group, decision, context),
                )}
              </span>
              <span className="block text-muted-foreground">
                {selected.length > 0 ? 'selected' : 'can be freed'}
              </span>
            </span>
          </span>
        </button>
      </h3>

      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40 px-5 py-4">
        {expanded && (
          <>
            <RecommendationPanel group={group} decision={decision} rootName={context.rootName} />
            {removedCount > 0 && (
              <p className="mt-4 text-sm">
                {formatCount(removedCount)} {removedCount === 1 ? 'copy has' : 'copies have'} been
                removed already. Scan again to update this group.
              </p>
            )}
            <StagingFileList group={group} decision={decision} context={context} />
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
