import { Link } from 'react-router'

import { StagingStatusLabel } from '@/components/staging/staging-status-label'
import { Button } from '@/components/ui/button'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatCount } from '@/lib/format'
import type { Advice, AdviceOutcome } from '@/lib/intelligence'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { RecommendationConfidence } from '@/types'

const LEVELS: Record<RecommendationConfidence, { label: string; bars: number }> = {
  high: { label: 'High confidence', bars: 3 },
  medium: { label: 'Medium confidence', bars: 2 },
  low: { label: 'Low confidence', bars: 1 },
  none: { label: 'No copy stands out', bars: 0 },
}

const OUTCOMES: Record<AdviceOutcome, string | null> = {
  open: null,
  followed: 'You are keeping the recommended copy.',
  overruled: 'You are keeping a different copy.',
}

export function ConfidenceMark({ level }: { level: RecommendationConfidence }) {
  const { label, bars } = LEVELS[level]
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium">
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={cn('w-1 rounded-[1px]', bar <= bars ? 'bg-primary-strong' : 'bg-input')}
            style={{ height: `${4 + bar * 3}px` }}
          />
        ))}
      </span>
      {label}
    </span>
  )
}

export function AdviceRow({ advice }: { advice: Advice }) {
  const { group, source, recommendation, recommended, outcome, status } = advice
  const shown = recommended ?? group.files[0]
  if (!shown) return null

  return (
    <li className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <ConfidenceMark level={recommendation.confidence} />
          <span className="text-sm text-muted-foreground">
            {source === 'local' ? 'Local Files' : 'Google Drive'},{' '}
            {formatCount(group.files.length)} copies, {formatBytes(group.sizeBytes)} each
          </span>
        </div>
        <h3 className="mt-2.5 font-semibold break-words">
          {recommended ? `Keep ${shown.name}` : shown.name}
        </h3>
        {recommended && (
          <p className="mt-0.5 text-sm break-words text-muted-foreground">
            {getLocation(recommended) || 'In the scanned folder itself'}
          </p>
        )}
        <ul className="mt-3 list-disc space-y-1 pl-4 text-sm">
          {recommendation.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
          {recommendation.cautions.map((caution) => (
            <li key={caution} className="text-destructive">
              {caution}
            </li>
          ))}
        </ul>
        {OUTCOMES[outcome] && (
          <p className="mt-3 text-sm text-muted-foreground">{OUTCOMES[outcome]}</p>
        )}
      </div>
      <div className="flex items-center gap-4 lg:flex-col lg:items-end">
        <StagingStatusLabel status={status} />
        <Button asChild variant="outline">
          <Link
            to={source === 'local' ? ROUTES.staging : ROUTES.driveStaging}
            state={{ query: shown.name }}
          >
            Review Group
          </Link>
        </Button>
      </div>
    </li>
  )
}
