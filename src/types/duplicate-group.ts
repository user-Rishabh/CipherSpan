import type { FileNode } from './file-node'
import type { ContentHashes } from './hashing'

/** Why a copy is suggested as the master. Shown to the user next to the suggestion. */
export interface RecommendationReason {
  code: string
  description: string
}

export interface MasterRecommendation {
  fileId: string
  reasons: readonly RecommendationReason[]
}

export interface DuplicateGroup {
  id: string
  hashes: ContentHashes
  /** Size of a single copy. */
  sizeBytes: number
  /** A group always holds at least two files. */
  files: readonly [FileNode, FileNode, ...FileNode[]]
  recommendation: MasterRecommendation | null
  /** The copy the user chose to keep. Never filled in from the recommendation alone. */
  selectedMasterId: string | null
}
