import { isEligible } from '@/core/deduplication/duplicate-matcher'
import { calculateRecoverableBytes } from '@/core/deduplication/storage-calculator'
import {
  clusterByChecksum,
  type Comparable,
  type UnverifiedReason,
} from '@/core/drive/drive-duplicates'
import type {
  ChecksumAlgorithm,
  DuplicateGroup,
  FileNode,
  FileSourceKind,
  IsoDateString,
} from '@/types'

/** Where the copies of a group are. */
export type GroupPlacement = 'both' | 'local-only' | 'drive-only'

export type CrossGroup = DuplicateGroup & Required<Pick<DuplicateGroup, 'fingerprint'>>

export type CrossUnverifiedReason =
  | Extract<UnverifiedReason, 'no-checksum' | 'no-common-checksum' | 'contradictory'>
  /** The local file has not been hashed yet, or hashing was cancelled. */
  | 'not-hashed'
  /** The local file could not be hashed, for example because access was withdrawn. */
  | 'hash-failed'

/** A file that might have a copy on the other side, which could not be checked. */
export interface CrossUnverifiedFile {
  file: FileNode
  reason: CrossUnverifiedReason
  /** Files of exactly this size on the other side. Never proof of a copy. */
  sameSizeCount: number
}

export interface CrossTotals {
  /** Groups with copies on both sides. */
  groupCount: number
  localCopies: number
  driveCopies: number
  /** Sum of (N - 1) x S over the groups in both places. Nothing has been freed. */
  recoverableBytes: number
  /** Local files that no listed Drive file is a copy of. */
  localWithoutDriveCopy: number
  driveWithoutLocalCopy: number
  /** Workspace files, shortcuts and files without a size, which have nothing to compare. */
  unsupportedFiles: number
}

export interface CrossMatchInput {
  localScanId: string
  localFiles: readonly FileNode[]
  driveScanId: string
  driveFiles: readonly FileNode[]
}

export interface CrossMatchResult {
  /** The same for the same two scans, so that repeating a comparison updates its plan. */
  scanId: string
  detectedAt: IsoDateString
  groups: Readonly<Record<GroupPlacement, readonly CrossGroup[]>>
  unverified: readonly CrossUnverifiedFile[]
  totals: CrossTotals
}

export function getCrossScanId({
  localScanId,
  driveScanId,
}: Pick<CrossMatchInput, 'localScanId' | 'driveScanId'>): string {
  return `${localScanId}+${driveScanId}`
}

/** Everything of one size. Files of different sizes are never looked at together. */
interface SizeBucket {
  comparable: Comparable[]
  /** Local files without hashes. */
  localUnchecked: { file: FileNode; reason: CrossUnverifiedReason }[]
  /** Drive files without checksums. */
  driveUnchecked: FileNode[]
}

/**
 * Finds files that exist both on this computer and in Google Drive. Files match only if
 * their size and a checksum of their complete content agree: SHA-256 with SHA-256, or MD5
 * with MD5 for Drive files that have no SHA-256. Names, types, folders and dates play no
 * part. Pure: it works on two lists of details, and reads, sends and changes nothing.
 */
export function matchAcrossEnvironments(
  input: CrossMatchInput,
  detectedAt: IsoDateString,
): CrossMatchResult {
  const scanId = getCrossScanId(input)
  const { buckets, unsupportedFiles } = sortIntoBuckets(input)
  const groups: Record<GroupPlacement, CrossGroup[]> = {
    both: [],
    'local-only': [],
    'drive-only': [],
  }
  const unverified: CrossUnverifiedFile[] = []
  let localWithoutDriveCopy = 0
  let driveWithoutLocalCopy = 0

  for (const [sizeBytes, { comparable, localUnchecked, driveUnchecked }] of buckets) {
    const localCount = countLocal(comparable.map(({ file }) => file)) + localUnchecked.length
    const driveCount =
      comparable.length + localUnchecked.length + driveUnchecked.length - localCount
    const { clusters, rejected } = clusterByChecksum(comparable)

    // A size that only one side has rules out a match without any checksum.
    if (localCount > 0 && driveCount > 0) {
      for (const { file, reason } of localUnchecked) {
        unverified.push({ file, reason, sameSizeCount: driveCount })
      }
      for (const file of driveUnchecked) {
        unverified.push({ file, reason: 'no-checksum', sameSizeCount: localCount })
      }
      for (const { file, reason } of rejected) {
        unverified.push({
          file,
          reason: reason === 'contradictory' ? reason : 'no-common-checksum',
          sameSizeCount: isLocal(file) ? driveCount : localCount,
        })
      }
    } else {
      const singleSided = rejected.length + localUnchecked.length + driveUnchecked.length
      if (localCount > 0) localWithoutDriveCopy += singleSided
      else driveWithoutLocalCopy += singleSided
    }

    for (const { files: matched, algorithm, value } of clusters) {
      const files = sortCopies(matched.map(({ file }) => file))
      const localCopies = countLocal(files)
      const placement = getPlacement(localCopies, files.length)
      // An unchecked file of the same size on the other side leaves the question open.
      if (placement === 'local-only' && driveUnchecked.length === 0) {
        localWithoutDriveCopy += files.length
      }
      if (placement === 'drive-only' && localUnchecked.length === 0) {
        driveWithoutLocalCopy += files.length
      }

      const [first, second, ...rest] = files
      if (!first || !second) continue
      groups[placement].push({
        id: `${scanId}:${sizeBytes}:${algorithm}:${value}`,
        sha256: algorithm === 'sha256' ? value : '',
        fingerprint: { algorithm, value },
        sizeBytes,
        files: [first, second, ...rest],
        fileCount: files.length,
        totalBytes: files.length * sizeBytes,
        recoverableBytes: calculateRecoverableBytes(files.length, sizeBytes),
        verification: 'verified',
        detectedAt,
      })
    }
  }

  const { both } = groups
  const copies = both.reduce((total, { fileCount }) => total + fileCount, 0)
  const localCopies = both.reduce((total, { files }) => total + countLocal(files), 0)
  return {
    scanId,
    detectedAt,
    groups,
    unverified,
    totals: {
      groupCount: both.length,
      localCopies,
      driveCopies: copies - localCopies,
      recoverableBytes: both.reduce((total, group) => total + group.recoverableBytes, 0),
      localWithoutDriveCopy,
      driveWithoutLocalCopy,
      unsupportedFiles,
    },
  }
}

/**
 * The checksums that link the two sides of a group. Usually SHA-256. MD5 is listed when a
 * Drive file has no SHA-256, so that it could be matched only by MD5.
 */
export function getMatchAlgorithms(files: readonly FileNode[]): readonly ChecksumAlgorithm[] {
  const drive = files.flatMap(({ origin }) =>
    origin.kind === 'google-drive' ? [origin.checksums.sha256] : [],
  )
  const algorithms: ChecksumAlgorithm[] = []
  if (drive.length === 0 || drive.some((sha256) => sha256 !== null)) algorithms.push('sha256')
  if (drive.includes(null)) algorithms.push('md5')
  return algorithms
}

export function splitCopies(files: readonly FileNode[]): Record<FileSourceKind, FileNode[]> {
  return {
    local: files.filter(isLocal),
    'google-drive': files.filter((file) => !isLocal(file)),
  }
}

function sortIntoBuckets({ localFiles, driveFiles }: CrossMatchInput) {
  const buckets = new Map<number, SizeBucket>()
  let unsupportedFiles = 0
  const getBucket = (size: number): SizeBucket => {
    const known = buckets.get(size)
    if (known) return known
    const created: SizeBucket = { comparable: [], localUnchecked: [], driveUnchecked: [] }
    buckets.set(size, created)
    return created
  }

  // Each file once, so that a repeated entry cannot match itself.
  for (const file of new Map(localFiles.map((item) => [item.id, item])).values()) {
    if (file.origin.kind !== 'local') continue
    if (isEligible(file)) {
      const { sizeBytes, hashes } = file
      getBucket(sizeBytes).comparable.push({ file, sizeBytes, checksums: hashes })
    } else if (file.sizeBytes === null || !Number.isSafeInteger(file.sizeBytes)) {
      unsupportedFiles += 1
    } else {
      const reason = file.hashStatus === 'failed' ? 'hash-failed' : 'not-hashed'
      getBucket(file.sizeBytes).localUnchecked.push({ file, reason })
    }
  }

  const byDriveId = new Map<string, FileNode>()
  for (const file of driveFiles) {
    if (file.origin.kind === 'google-drive') byDriveId.set(file.origin.driveFileId, file)
  }
  for (const file of byDriveId.values()) {
    const { origin, sizeBytes } = file
    if (origin.kind !== 'google-drive') continue
    const { support, checksums } = origin
    if (sizeBytes === null || support === 'google-workspace' || support === 'unsupported-type') {
      unsupportedFiles += 1
    } else if (support === 'no-checksum') {
      getBucket(sizeBytes).driveUnchecked.push(file)
    } else {
      getBucket(sizeBytes).comparable.push({ file, sizeBytes, checksums })
    }
  }
  return { buckets, unsupportedFiles }
}

function getPlacement(localCopies: number, copies: number): GroupPlacement {
  if (localCopies === 0) return 'drive-only'
  return localCopies === copies ? 'local-only' : 'both'
}

function isLocal(file: FileNode): boolean {
  return file.origin.kind === 'local'
}

function countLocal(files: readonly FileNode[]): number {
  return files.filter(isLocal).length
}

/** Copies on this computer first, then by path. The order says nothing about importance. */
function sortCopies(files: readonly FileNode[]): readonly FileNode[] {
  return files.toSorted(
    (a, b) =>
      Number(isLocal(b)) - Number(isLocal(a)) ||
      compareText(a.relativePath, b.relativePath) ||
      compareText(a.id, b.id),
  )
}

function compareText(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}
