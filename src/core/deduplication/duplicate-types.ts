import type { ContentHashes, DuplicateGroup, DuplicateTotals, FileNode } from '@/types'

/** A file whose complete contents have been hashed. The only input the matcher accepts. */
export type HashedFile = FileNode & {
  hashStatus: 'hashed'
  hashes: ContentHashes
  sizeBytes: number
}

/** Two or more distinct files with the same size and SHA-256. */
export type MatchedFiles = readonly [HashedFile, HashedFile, ...HashedFile[]]

export interface DetectionResult {
  scanId: string
  /** The exact list that was compared. A different list means the result is out of date. */
  source: readonly FileNode[]
  groups: readonly DuplicateGroup[]
  totals: DuplicateTotals
}

export type DetectionState =
  | { status: 'idle' }
  | { status: 'detecting'; scanId: string }
  | { status: 'completed'; result: DetectionResult }
  | { status: 'failed'; scanId: string }
