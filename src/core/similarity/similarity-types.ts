import type { ImageComparison, ImageFingerprint, ImageProblem } from '@/core/similarity/image-types'
import type { FileNode, IsoDateString } from '@/types'

/** One picture. Exact copies of it count as one, because the exact comparison lists them. */
export interface ImageItem {
  /** Identifies the content, not the file, so choices survive a rename or another scan. */
  sha256: string
  files: readonly [FileNode, ...FileNode[]]
  fingerprint: ImageFingerprint
}

export interface ImageMatch {
  item: ImageItem
  comparison: ImageComparison
}

/**
 * Pictures that look like the main one. Each was compared with the main one itself, so there are
 * no chains in which the first and the last have nothing in common.
 */
export interface SimilarSet {
  main: ImageItem
  matches: readonly ImageMatch[]
}

/** Two pictures that have something in common, but too little to call them similar. */
export interface UnverifiedPair extends ImageMatch {
  main: ImageItem
}

export interface SkippedImage {
  file: FileNode
  problem: ImageProblem
}

export interface SimilarImagesResult {
  scanId: string
  /** The list of files that was looked at. A result says nothing about any other list. */
  source: readonly FileNode[]
  finishedAt: IsoDateString
  imagesCompared: number
  sets: readonly SimilarSet[]
  unverified: readonly UnverifiedPair[]
  skipped: readonly SkippedImage[]
}

/** What the user says about two pictures. Neither ever leads to a removal. */
export type PairDecision = 'keep-both' | 'not-similar'

export type PairDecisions = ReadonlyMap<string, PairDecision>

export function getPairKey(first: ImageItem, second: ImageItem): string {
  return [first.sha256, second.sha256].sort().join(':')
}

export type SimilarityStep = 'reading' | 'matching' | 'comparing'

export interface SimilarityProgress {
  step: SimilarityStep
  done: number
  total: number
}

export interface SimilarityState {
  status: 'idle' | 'running' | 'completed' | 'cancelled' | 'failed'
  /** Names the latest run. */
  runId: string | null
  progress: SimilarityProgress
  result: SimilarImagesResult | null
  decisions: PairDecisions
  /** False if choices could not be read or saved. */
  isPersistent: boolean
}

/** Saves numbers and choices only: no file names, no pictures, no contents. */
export interface SimilarityStore {
  loadFingerprints(ids: readonly string[]): Promise<ReadonlyMap<string, ImageFingerprint>>
  saveFingerprints(entries: readonly (readonly [string, ImageFingerprint])[]): Promise<void>
  loadDecisions(): Promise<PairDecisions>
  /** Null forgets the choice. */
  saveDecision(pairKey: string, decision: PairDecision | null): Promise<void>
  clear(): Promise<void>
}
