import type { IsoDateString } from './common'
import type { FileNode } from './file-node'

export interface StagingEntry {
  file: FileNode
  duplicateGroupId: string
  /** The copy that is kept when this file is removed. */
  masterFileId: string
  stagedAt: IsoDateString
}

/**
 * Files the user has set aside for cleanup. A manifest records intent only:
 * nothing may act on it until `approval` is set by an explicit user action.
 */
export interface StagingManifest {
  /** Bump when the saved shape changes, so older manifests can be migrated. */
  schemaVersion: 1
  id: string
  scanId: string
  createdAt: IsoDateString
  updatedAt: IsoDateString
  entries: readonly StagingEntry[]
  approval: { approvedAt: IsoDateString } | null
}
