import type { IsoDateString } from './common'
import type { FileNode } from './file-node'

/** Why a copy is suggested as the master. Shown to the user next to the suggestion. */
export interface RecommendationReason {
  code: string
  description: string
}

export interface MasterRecommendation {
  fileId: string
  reasons: readonly RecommendationReason[]
}

export type DuplicateVerification =
  /** Size, SHA-256 and MD5 of the complete contents agree for every file. */
  | 'verified'
  /** SHA-256 agrees but MD5 does not, so at least one recorded hash must be wrong. */
  | 'inconsistent'

export interface DuplicateGroup {
  /** Derived from the scan and the content, so repeating a detection gives the same ID. */
  id: string
  /** Fingerprint of the complete contents, shared by every file in the group. */
  sha256: string
  /** Size of a single copy. */
  sizeBytes: number
  /** A group always holds at least two files. Ordered by path, not by importance. */
  files: readonly [FileNode, FileNode, ...FileNode[]]
  fileCount: number
  /** Size of all copies together. */
  totalBytes: number
  /** Space freed if one copy is kept. Zero while the group is `inconsistent`. */
  recoverableBytes: number
  verification: DuplicateVerification
  detectedAt: IsoDateString
  recommendation: MasterRecommendation | null
  /** The copy the user chose to keep. Never filled in from the recommendation alone. */
  selectedMasterId: string | null
}

export interface DuplicateTotals {
  /** Files with a verified hash that were compared. */
  filesAnalyzed: number
  /** Files left out because they have no usable hash or size. */
  filesExcluded: number
  groupCount: number
  /** Files that belong to a group, including the copy that would be kept. */
  duplicateFiles: number
  uniqueFiles: number
  recoverableBytes: number
}
