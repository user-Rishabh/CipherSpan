import type { IsoDateString } from './common'
import type { ContentHashes, HashFailureReason, HashStatus } from './hashing'

/** Checksums as reported by Google Drive. Null when it reports none. */
export interface DriveChecksums {
  md5: string | null
  sha256: string | null
}

/** Whether a Drive file can take part in an exact comparison, and if not, why. */
export type DriveSupport =
  | 'comparable'
  /** Docs, Sheets, Slides and similar files, which have no fixed content. */
  | 'google-workspace'
  | 'shortcut'
  /** Google reports no size, or not both checksums. */
  | 'no-checksum'

/** Provider-specific details needed to read the file later. */
export type FileOrigin =
  /** The handle lives in memory only and is lost when the page is closed. */
  | { kind: 'local'; handle: FileSystemFileHandle }
  | {
      kind: 'google-drive'
      driveFileId: string
      webViewLink: string | null
      parentIds: readonly string[]
      checksums: DriveChecksums
      support: DriveSupport
      /** Null when the API does not say. */
      ownedByMe: boolean | null
    }

export interface FileNode {
  id: string
  /** The scan session that found this file. */
  scanId: string
  sourceId: string
  name: string
  /** Path below the scanned root, separated by "/" and ending with the file name. */
  relativePath: string
  /** Lowercase, without the dot. Null when the name has no extension. */
  extension: string | null
  /** Null when the provider reports no size, as with native Google Docs files. */
  sizeBytes: number | null
  mimeType: string | null
  /** Null for local files: browsers do not expose the creation date. */
  createdAt: IsoDateString | null
  modifiedAt: IsoDateString | null
  hashStatus: HashStatus
  /** Set only when `hashStatus` is `hashed`. */
  hashes: ContentHashes | null
  /** Set only when `hashStatus` is `failed`. */
  hashFailure: HashFailureReason | null
  origin: FileOrigin
}
