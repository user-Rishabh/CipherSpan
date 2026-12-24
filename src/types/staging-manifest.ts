import type { IsoDateString } from './common'
import type { DuplicateVerification } from './duplicate-group'
import type { FileSourceKind } from './file-source'
import type { ContentFingerprint, ContentHashes } from './hashing'
import type { MasterRecommendation } from './recommendation'

/**
 * What a plan remembers about a file. It has no file handle, so it can be saved,
 * but it only describes the file as it was scanned. It does not prove that the
 * file still exists or is unchanged.
 */
export interface StagingFile {
  id: string
  sourceId: string
  sourceKind: FileSourceKind
  name: string
  relativePath: string
  sizeBytes: number
  modifiedAt: IsoDateString | null
  hashes: ContentHashes
  /** Set for Google Drive files only. */
  drive?: DriveFileReference
}

export interface DriveFileReference {
  /** Identifies the file. Drive allows several files with the same name in one folder. */
  fileId: string
  webViewLink: string | null
  /** Null when Google does not say. */
  ownedByMe: boolean | null
}

export interface StagingGroup {
  /** ID of the duplicate group this was created from. */
  id: string
  /** Empty if `fingerprint` is an MD5. */
  sha256: string
  /** Set for Google Drive groups, which can also be matched by MD5. */
  fingerprint?: ContentFingerprint
  /** Size of a single copy. */
  sizeBytes: number
  files: readonly StagingFile[]
  verification: DuplicateVerification
  detectedAt: IsoDateString
  /** Recalculated whenever a plan is created or restored. Null for unverified groups. */
  recommendation: MasterRecommendation | null
}

/** What the user decided about one group. The group's status is derived from it. */
export interface StagingDecision {
  /** The copy to keep. Only ever set by the user. */
  retainedFileId: string | null
  /** Whether the user chose the kept copy by accepting a recommendation. */
  acceptedRecommendation: boolean
  /** Files the user protected from cleanup. */
  excludedFileIds: readonly string[]
  /** `staged` records approval of the plan for this group, not permission to delete. */
  intent: 'open' | 'staged' | 'excluded'
  stagedAt: IsoDateString | null
  /** Set when a later detection found different files, so the user must choose again. */
  groupChanged: boolean
}

export type StagingStatus =
  | 'unreviewed'
  | 'under-review'
  | 'ready'
  | 'staged'
  | 'excluded'
  | 'needs-attention'

/** A cleanup plan for the duplicates of one scan. */
export interface StagingSession {
  /** Bump when the saved shape changes, so older plans can be migrated. */
  schemaVersion: 1
  scanId: string
  rootName: string
  detectedAt: IsoDateString
  createdAt: IsoDateString
  groups: readonly StagingGroup[]
  /** Keyed by group ID. Groups without an entry are unreviewed. */
  decisions: Readonly<Record<string, StagingDecision>>
}

export interface StagingTotals {
  groups: number
  /** Groups with a finished decision: ready, staged or excluded. */
  reviewedGroups: number
  stagedGroups: number
  /** Removal candidates in validly staged groups. */
  filesMarked: number
  /** Space that could be freed, leaving out everything the user excluded. */
  potentialBytes: number
  /** Space used by the removal candidates of validly staged groups. */
  stagedBytes: number
}

export interface ManifestFile {
  fileId: string
  source: FileSourceKind
  sourceId: string
  name: string
  relativePath: string
  sizeBytes: number
  modifiedAt: IsoDateString | null
  sha256: string
  md5: string
}

/** Every file of the group appears in exactly one of the four file fields. */
export interface ManifestGroup {
  groupId: string
  scanId: string
  detectedAt: IsoDateString
  sha256: string
  sizeBytes: number
  stagingStatus: StagingStatus
  userApproval: { approved: boolean; approvedAt: IsoDateString | null }
  selection: {
    method: 'user' | 'accepted-recommendation' | 'none'
    reason: string
    /** Advice at the time of export. It is not an approval. */
    recommendation: MasterRecommendation | null
  }
  retainedFile: ManifestFile | null
  /** Empty unless the group is staged. */
  removalCandidates: readonly ManifestFile[]
  /** Files the user excluded from cleanup. */
  excludedFiles: readonly ManifestFile[]
  /** Files without an approved decision. */
  undecidedFiles: readonly ManifestFile[]
}

/** The exported cleanup plan. */
export interface StagingManifest {
  schema: 'cipherspan-staging-manifest'
  /** Version 2 added recommendations and the `accepted-recommendation` method. */
  schemaVersion: 2
  documentType: 'cleanup-plan'
  authorizesDeletion: false
  notice: string
  generatedAt: IsoDateString
  scan: {
    scanId: string
    rootName: string
    detectedAt: IsoDateString
    /** False when the plan was reopened later and its files were not scanned again. */
    currentAtExport: boolean
  }
  revalidation: { required: true; instructions: string }
  totals: {
    groups: number
    unreviewedGroups: number
    stagedGroups: number
    removalCandidates: number
    stagedBytes: number
  }
  /** Every group the user has started to review. */
  groups: readonly ManifestGroup[]
}
