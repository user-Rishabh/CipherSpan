import { ChevronDown, CircleAlert } from 'lucide-react'
import { useId, useState } from 'react'

import { MatchDetails } from '@/components/duplicates/match-details'
import { FileThumbnail } from '@/components/review/file-thumbnail'
import { RecommendationPanel } from '@/components/staging/recommendation-panel'
import { StagingConflicts } from '@/components/staging/staging-conflicts'
import { StagingFileList } from '@/components/staging/staging-file-list'
import { ISSUE_MESSAGES } from '@/components/staging/staging-labels'
import { Button } from '@/components/ui/button'
import { getFingerprint } from '@/core/deduplication/fingerprint'
import {
  countExtraCopies,
  getRecoverableBytes,
  listSelectedFiles,
  markGroup,
  type ReviewContext,
} from '@/core/staging/smart-review'
import { getStagingStatus, validateForStaging } from '@/core/staging/staging-validator'
import { useStagingConflicts, useStagingContext } from '@/hooks/use-staging'
import { formatBytes, formatCount } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { StagingDecision, StagingGroup } from '@/types'

/** These only say that the user has not chosen yet, which the buttons show already. */
const UNDECIDED: ReadonlySet<string> = new Set(['no-retained-file', 'no-candidates'])

const copies = (count: number) => `${formatCount(count)} ${count === 1 ? 'copy' : 'copies'}`

interface StagingGroupCardProps {
  group: StagingGroup
  decision: StagingDecision | undefined
  context: ReviewContext
  placeLabel: string
  expanded: boolean
  onToggle: () => void
}

/** One file that exists several times. The tick is for its extra copies. */
export function StagingGroupCard({
  group,
  decision,
  context,
  placeLabel,
  expanded,
  onToggle,
}: StagingGroupCardProps) {
  const { staging } = useStagingContext()
  const detailsId = useId()
  const [wasRefused, setWasRefused] = useState(false)
  const findConflicts = useStagingConflicts()
  const status = getStagingStatus(group, decision)
  const issues = validateForStaging(group, decision).filter((issue) => !UNDECIDED.has(issue))
  const selected = listSelectedFiles(group, decision, context)
  const isSelected = selected.length > 0
  const planned = isSelected ? decision : markGroup(group, decision, context)
  const conflicts = isSelected ? [] : findConflicts(group, planned ?? decision)
  const kept = group.files.find(
    ({ id }) => id === (planned?.retainedFileId ?? group.recommendation?.fileId),
  )
  const shown = kept ?? group.files[0]
  const removedCount = group.files.filter(({ id }) => context.removedIds.has(id)).length
  const hasExtra = countExtraCopies(group, decision, context) > 0
  const needsChoice = hasExtra && !isSelected && status !== 'excluded' && planned === null
  const bytes = isSelected
    ? selected.length * group.sizeBytes
    : getRecoverableBytes(group, decision, context)
  const size = bytes > 0 ? formatBytes(bytes) : null

  function describe(): string {
    if (isSelected && kept) return `Removes ${copies(selected.length)}, keeps ${kept.relativePath}`
    if (status === 'excluded') return 'You keep all copies'
    if (needsChoice) return 'Choose which copy to keep'
    if (!hasExtra) return 'Nothing to remove here'
    return kept ? `Would keep ${kept.relativePath}` : ''
  }

  return (
    <article className={cn(isSelected && 'bg-accent/40')}>
      <div className="flex items-start gap-4 px-4 py-4 sm:items-center sm:px-5">
        <input
          type="checkbox"
          checked={isSelected}
          disabled={!isSelected && ((planned === null && !needsChoice) || conflicts.length > 0)}
          aria-label={`Remove the extra copies of ${shown?.name ?? 'this file'}`}
          onChange={() => {
            if (isSelected) staging.setGroupExcluded(group.id, true)
            // CipherSpan can't tell which copy to keep, so the tick shows them instead.
            else if (needsChoice) onToggle()
            else setWasRefused(!staging.stageGroup(group.id, context))
          }}
          className="mt-4 size-5 shrink-0 cursor-pointer accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-40 sm:mt-0"
        />
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={onToggle}
            className="flex w-full cursor-pointer items-center gap-4 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            {shown && <FileThumbnail file={shown} />}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium" title={shown?.name}>
                {shown?.name}
              </span>
              <span className="block text-sm text-muted-foreground">
                {placeLabel}, {copies(group.files.length - removedCount)}
                {size && <span className="sm:hidden">, {size}</span>}
              </span>
              <span
                className={cn(
                  'block text-sm break-words',
                  needsChoice ? 'text-primary-strong' : 'text-muted-foreground',
                )}
              >
                {describe()}
              </span>
            </span>
            <span className="shrink-0 text-right text-sm font-medium tabular-nums max-sm:hidden">
              {size}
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
      </div>
      {wasRefused && !isSelected && (
        <p role="alert" className="px-5 pb-4 text-sm text-destructive">
          That didn't work. One of these files may already be used in another review.
        </p>
      )}

      <div id={detailsId} hidden={!expanded} className="border-t bg-muted/40 px-4 py-4 sm:px-5">
        {expanded && (
          <>
            {removedCount > 0 && (
              <p className="mb-4 text-sm">
                {copies(removedCount)} of this file {removedCount === 1 ? 'has' : 'have'} been
                removed already.
              </p>
            )}
            <StagingFileList group={group} decision={decision} context={context} />
            {issues.map((issue) => (
              <p key={issue} role="status" className="mt-4 flex gap-2.5 text-sm text-destructive">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {ISSUE_MESSAGES[issue]}
              </p>
            ))}
            <StagingConflicts conflicts={conflicts} />
            <RecommendationPanel group={group} />
            <MatchDetails
              fingerprint={getFingerprint(group)}
              isVerified={group.verification === 'verified'}
              sizeBytes={group.sizeBytes}
              groupId={group.id}
              driveFiles={group.files.flatMap(({ name, drive }) =>
                drive ? [{ name, id: drive.fileId }] : [],
              )}
            />
            {hasExtra && status !== 'excluded' && (
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => staging.setGroupExcluded(group.id, true)}
              >
                Keep All Copies
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  )
}
