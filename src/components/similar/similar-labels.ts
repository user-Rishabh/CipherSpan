import type { ImageProblem } from '@/core/similarity/image-types'
import type { PairDecision } from '@/core/similarity/similarity-types'

/** Similar images are only looked for on this computer so far. */
export const PLACE_LABEL = 'On this computer'

export const DECISION_LABELS: Record<PairDecision, string> = {
  'keep-both': 'You keep both',
  'not-similar': 'You said they are not similar',
}

export const PROBLEM_LABELS: Record<ImageProblem, string> = {
  'unsupported-format': "This kind of picture can't be compared yet",
  'too-large': 'Too large to compare safely (over 100 MB or 64 megapixels)',
  damaged: 'Damaged, or not really a JPG, PNG or WebP picture',
  animated: 'A moving picture',
  'too-plain': 'Almost one colour, so there is nothing to compare',
  changed: 'Changed since the scan. Scan again to include it.',
  'permission-denied': "Your computer didn't allow access",
  'not-found': 'Moved or deleted since the scan',
  unreadable: "Couldn't be read",
  failed: 'It took too long to open',
}
