import { CircleAlert, Lightbulb } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { staging } from '@/hooks/use-staging'
import { getLocation } from '@/lib/file-list'
import type {
  RecommendationConfidence,
  StagingDecision,
  StagingFile,
  StagingGroup,
} from '@/types'

const CONFIDENCE: Record<RecommendationConfidence, string> = {
  high: 'High confidence: several signs agree',
  medium: 'Medium confidence: the signs lean this way, but check the files',
  low: 'Low confidence: only a slight lead, so check the files yourself',
  none: 'No recommendation',
}

const NO_CHOICE = {
  recommended:
    "This is only a suggestion, based on names, folders and dates. It can't tell which file is the original.",
  tied: 'Choose the copy you want to keep below.',
}

/** Where the user's own choice stands compared with the recommendation. */
function describeChoice(
  decision: StagingDecision | undefined,
  recommended: StagingFile,
): string | null {
  if (!decision || decision.retainedFileId === null) return null
  if (decision.retainedFileId !== recommended.id) {
    return 'You chose a different copy. Your choice stays as it is unless you change it.'
  }
  return decision.acceptedRecommendation
    ? 'You accepted this recommendation.'
    : 'You chose this copy yourself.'
}

interface RecommendationPanelProps {
  group: StagingGroup
  decision: StagingDecision | undefined
  rootName: string
}

export function RecommendationPanel({ group, decision, rootName }: RecommendationPanelProps) {
  const { recommendation, files } = group
  if (!recommendation) return null

  const recommended = files.find((file) => file.id === recommendation.fileId)
  const choice = recommended ? describeChoice(decision, recommended) : null
  const isChosen = recommended !== undefined && decision?.retainedFileId === recommended.id

  return (
    <Card role="group" aria-label="Recommendation" className="mt-4 p-4 text-sm">
      <div className="flex flex-col gap-4 md:flex-row md:justify-between">
        <div className="flex min-w-0 gap-3">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            {recommended ? (
              <>
                <h4 className="font-semibold break-words">
                  Recommended copy to keep: {recommended.name}
                </h4>
                <p className="mt-0.5 break-words text-muted-foreground">
                  In {getLocation(recommended) || rootName}
                </p>
              </>
            ) : (
              <h4 className="font-semibold">No copy stands out</h4>
            )}
            {recommended && (
              <p className="mt-2 font-medium">{CONFIDENCE[recommendation.confidence]}</p>
            )}
            <ul className="mt-2 list-disc space-y-1 pl-4">
              {recommendation.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        </div>
        {recommended && !isChosen && (
          <Button
            variant="outline"
            disabled={decision?.intent === 'excluded'}
            onClick={() => staging.acceptRecommendation(group.id)}
          >
            Accept Recommendation
          </Button>
        )}
      </div>

      {recommendation.cautions.length > 0 && (
        <div className="mt-4 flex gap-3 border-t pt-4">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <div>
            <h5 className="font-medium">Check before you decide</h5>
            <ul className="mt-1 space-y-1">
              {recommendation.cautions.map((caution) => (
                <li key={caution}>{caution}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <p className="mt-4 border-t pt-3 text-muted-foreground">
        {choice ?? NO_CHOICE[recommended ? 'recommended' : 'tied']}
        {recommended && !isChosen && " Accepting it selects the copy. It doesn't stage the group."}
      </p>
    </Card>
  )
}
