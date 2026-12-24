import type { RecommendationConfidence } from '@/types'

export const CONFIDENCE_LABELS: Record<RecommendationConfidence, string> = {
  high: 'High confidence: several signs agree',
  medium: 'Medium confidence: the signs lean this way, but check the files',
  low: 'Low confidence: only a slight lead, so check the files yourself',
  none: 'No recommendation',
}
