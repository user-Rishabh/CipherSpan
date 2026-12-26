import type { RecommendationConfidence } from '@/types'

export const CONFIDENCE_LABELS: Record<RecommendationConfidence, string> = {
  high: 'Strong suggestion: several signs agree',
  medium: 'Good suggestion: but have a look at the files',
  low: 'Weak suggestion: check the files yourself',
  none: 'No suggestion',
}
