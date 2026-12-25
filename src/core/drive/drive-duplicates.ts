import { calculateRecoverableBytes } from '@/core/deduplication/storage-calculator'
import { DRIVE_SOURCE_ID } from '@/core/drive/drive-index'
import type {
  ChecksumAlgorithm,
  DriveChecksums,
  DuplicateGroup,
  FileNode,
  IsoDateString,
} from '@/types'

/** Why a file could not be judged. */
export type UnverifiedReason =
  | 'google-workspace'
  | 'unsupported-type'
  | 'no-size'
  | 'no-checksum'
  /** A file of the same size has no checksum of the same algorithm. */
  | 'no-common-checksum'
  /** The two algorithms disagree about which files are identical. */
  | 'contradictory'

export interface UnverifiedFile {
  file: FileNode
  reason: UnverifiedReason
}

/** Always matched by a fingerprint from Google, which is therefore never missing. */
export type DriveDuplicateGroup = DuplicateGroup & Required<Pick<DuplicateGroup, 'fingerprint'>>

export interface DriveDuplicateTotals {
  groupCount: number
  /** Files with a verified fingerprint match, including the copy that would be kept. */
  matchedFiles: number
  /** The matched files without one per group. */
  redundantCopies: number
  /** Sum of (N - 1) x S over all groups. Nothing has been freed. */
  redundantBytes: number
  /** Files that differ from every other file. */
  notDuplicates: number
  workspaceFiles: number
  /** All other files that could not be judged. */
  unverifiedFiles: number
}

export interface DriveDuplicateResult {
  scanId: string
  /** The exact list that was compared. A different list means the result is out of date. */
  source: readonly FileNode[]
  groups: readonly DriveDuplicateGroup[]
  unverified: readonly UnverifiedFile[]
  totals: DriveDuplicateTotals
}

/** A file with a size and at least one checksum of its complete content. */
export interface Comparable {
  file: FileNode
  sizeBytes: number
  checksums: DriveChecksums
}

/**
 * Finds identical files within Google Drive from the metadata of a scan. Files are
 * grouped by size and then by checksum, always MD5 with MD5 and SHA-256 with
 * SHA-256. Names, folders, types and dates play no part. Pure: changes nothing.
 */
export function detectDriveDuplicates(
  scanId: string,
  files: readonly FileNode[],
  detectedAt: IsoDateString,
): DriveDuplicateResult {
  const groups: DriveDuplicateGroup[] = []
  const unverified: UnverifiedFile[] = []
  const bySize = new Map<number, Comparable[]>()
  /** Sizes with a file that has no checksum, so it might be a copy of any of the others. */
  const uncheckedSizes = new Map<number, UnverifiedFile[]>()
  let notDuplicates = 0

  for (const file of selectDriveFiles(files)) {
    const { origin, sizeBytes } = file
    if (origin.kind !== 'google-drive') continue
    if (origin.support === 'google-workspace' || origin.support === 'unsupported-type') {
      unverified.push({ file, reason: origin.support })
    } else if (sizeBytes === null) {
      unverified.push({ file, reason: 'no-size' })
    } else if (origin.support === 'no-checksum') {
      append(uncheckedSizes, sizeBytes, { file, reason: 'no-checksum' })
    } else {
      append(bySize, sizeBytes, { file, sizeBytes, checksums: origin.checksums })
    }
  }

  for (const [sizeBytes, unchecked] of uncheckedSizes) {
    // A size that no other file has settles the question without a checksum.
    if (unchecked.length === 1 && !bySize.has(sizeBytes)) notDuplicates += 1
    else unverified.push(...unchecked)
  }

  for (const [sizeBytes, sameSize] of bySize) {
    const { clusters, rejected } = clusterByChecksum(sameSize)
    const isMd5Complete = sameSize.every(({ checksums }) => checksums.md5 !== null)
    const isSha256Complete = sameSize.every(({ checksums }) => checksums.sha256 !== null)
    unverified.push(...rejected)
    for (const { files: matched, algorithm, value } of clusters) {
      const [first, second, ...rest] = sortByPath(matched)
      if (first && second) {
        groups.push({
          id: `${scanId}:${sizeBytes}:${algorithm}:${value}`,
          sha256: algorithm === 'sha256' ? value : '',
          fingerprint: { algorithm, value },
          sizeBytes,
          files: [first, second, ...rest],
          fileCount: matched.length,
          totalBytes: matched.length * sizeBytes,
          recoverableBytes: calculateRecoverableBytes(matched.length, sizeBytes),
          verification: 'verified',
          detectedAt,
        })
      } else {
        const [single] = matched
        if (!single) continue
        const { md5, sha256 } = single.checksums
        // Only a comparison with every file of this size can rule out a copy.
        const isCompared =
          (md5 !== null && sha256 !== null) ||
          (md5 !== null && isMd5Complete) ||
          (sha256 !== null && isSha256Complete)
        if (isCompared && !uncheckedSizes.has(sizeBytes)) notDuplicates += 1
        else unverified.push({ file: single.file, reason: 'no-common-checksum' })
      }
    }
  }

  const matchedFiles = groups.reduce((total, group) => total + group.fileCount, 0)
  const workspaceFiles = unverified.filter(({ reason }) => reason === 'google-workspace').length
  return {
    scanId,
    source: files,
    groups,
    unverified,
    totals: {
      groupCount: groups.length,
      matchedFiles,
      redundantCopies: matchedFiles - groups.length,
      redundantBytes: groups.reduce((total, group) => total + group.recoverableBytes, 0),
      notDuplicates,
      workspaceFiles,
      unverifiedFiles: unverified.length - workspaceFiles,
    },
  }
}

export interface Cluster {
  files: readonly Comparable[]
  /** Every file of the cluster has this value, not only some of them. */
  algorithm: ChecksumAlgorithm
  value: string
}

/** Splits files of one size into sets with identical content. */
export function clusterByChecksum(files: readonly Comparable[]): {
  clusters: readonly Cluster[]
  rejected: readonly UnverifiedFile[]
} {
  const bySha256 = new Map<string, Comparable[]>()
  /** Files without a SHA-256, which can only be compared by MD5. */
  const md5Only = new Map<string, Comparable[]>()
  /** For each MD5, the SHA-256 values it was seen with. */
  const sha256ByMd5 = new Map<string, Set<string>>()

  for (const item of files) {
    const { md5, sha256 } = item.checksums
    if (sha256 !== null) {
      append(bySha256, sha256, item)
      if (md5 !== null) sha256ByMd5.set(md5, (sha256ByMd5.get(md5) ?? new Set()).add(sha256))
    } else if (md5 !== null) {
      append(md5Only, md5, item)
    }
  }

  const clusters = new Map<string, Cluster>()
  const rejected: UnverifiedFile[] = []
  const reject = (items: readonly Comparable[], reason: UnverifiedReason) => {
    for (const { file } of items) rejected.push({ file, reason })
  }

  for (const [value, items] of bySha256) {
    const md5s = new Set(items.flatMap(({ checksums }) => checksums.md5 ?? []))
    // Identical content always has one MD5, so one of the reported values must be wrong.
    if (md5s.size > 1) reject(items, 'contradictory')
    else clusters.set(value, { files: items, algorithm: 'sha256', value })
  }

  for (const [md5, items] of md5Only) {
    const owners = [...(sha256ByMd5.get(md5) ?? [])]
    const [owner] = owners
    if (owner === undefined) {
      clusters.set(`md5:${md5}`, { files: items, algorithm: 'md5', value: md5 })
      continue
    }
    const match = clusters.get(owner)
    // Different contents share this MD5, so it cannot tell which of them these files hold.
    if (owners.length > 1 || !match) reject(items, 'contradictory')
    else if (match.files.every(({ checksums }) => checksums.md5 === md5)) {
      clusters.set(owner, { files: [...match.files, ...items], algorithm: 'md5', value: md5 })
    } else {
      reject(items, 'no-common-checksum')
    }
  }
  return { clusters: [...clusters.values()], rejected }
}

/** Each Drive file once, by its Drive ID, so that no file can match itself. */
function selectDriveFiles(files: readonly FileNode[]): readonly FileNode[] {
  const byId = new Map<string, FileNode>()
  for (const file of files) {
    if (file.sourceId === DRIVE_SOURCE_ID && file.origin.kind === 'google-drive') {
      byId.set(file.origin.driveFileId, file)
    }
  }
  return [...byId.values()]
}

function sortByPath(items: readonly Comparable[]): readonly FileNode[] {
  return items
    .map(({ file }) => file)
    .toSorted((a, b) => compare(a.relativePath, b.relativePath) || compare(a.id, b.id))
}

function compare(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function append<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}
