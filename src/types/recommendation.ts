export type EvidenceCategory = 'name' | 'location' | 'date'

/** One observation about a file, with the points it adds or takes away. */
export interface Evidence {
  category: EvidenceCategory
  points: number
  description: string
}

export interface CandidateAssessment {
  fileId: string
  /** Sum of the evidence. Only meaningful in comparison with the same group. */
  score: number
  evidence: readonly Evidence[]
}

/** `none` means that no copy stands out, so nothing is recommended. */
export type RecommendationConfidence = 'high' | 'medium' | 'low' | 'none'

/**
 * A suggestion for the copy to keep. It is never a decision: only the user's own
 * action selects a file or approves a group.
 */
export interface MasterRecommendation {
  /** Changes when the scoring rules change, so exported plans can be traced. */
  engineVersion: 1
  /** Null when the confidence is `none`. */
  fileId: string | null
  confidence: RecommendationConfidence
  reasons: readonly string[]
  /** Missing, weak or conflicting information the user should know about. */
  cautions: readonly string[]
  /** Every file of the group, best score first. */
  candidates: readonly CandidateAssessment[]
}
