import { getStagingStatus } from '@/core/staging/staging-validator'
import type {
  FileSourceKind,
  MasterRecommendation,
  RecommendationConfidence,
  StagingFile,
  StagingGroup,
  StagingSession,
  StagingStatus,
} from '@/types'

/** How the user's own choice relates to the advice. */
export type AdviceOutcome = 'open' | 'followed' | 'overruled'

export interface Advice {
  group: StagingGroup
  source: FileSourceKind
  recommendation: MasterRecommendation
  /** Null when no copy stands out. */
  recommended: StagingFile | null
  outcome: AdviceOutcome
  status: StagingStatus
}

const ORDER: Record<RecommendationConfidence, number> = { high: 0, medium: 1, low: 2, none: 3 }

/** All advice for the open plans, the most certain first. */
export function listAdvice(
  sessions: readonly { source: FileSourceKind; session: StagingSession | null }[],
): readonly Advice[] {
  return sessions
    .flatMap(({ source, session }) =>
      (session?.groups ?? []).flatMap((group): Advice[] => {
        const { recommendation } = group
        if (!recommendation) return []
        const decision = session?.decisions[group.id]
        const retained = decision?.retainedFileId ?? null
        return [
          {
            group,
            source,
            recommendation,
            recommended: group.files.find(({ id }) => id === recommendation.fileId) ?? null,
            outcome:
              retained === null || recommendation.fileId === null
                ? 'open'
                : retained === recommendation.fileId
                  ? 'followed'
                  : 'overruled',
            status: getStagingStatus(group, decision),
          },
        ]
      }),
    )
    .sort(
      (a, b) =>
        ORDER[a.recommendation.confidence] - ORDER[b.recommendation.confidence] ||
        b.group.sizeBytes - a.group.sizeBytes,
    )
}
