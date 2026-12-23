import type { IsoDateString } from './common'
import type { ContentHashes, HashFailureReason, HashStatus } from './hashing'

/** Provider-specific details needed to read the file later. */
export type FileOrigin =
  /** The handle lives in memory only and is lost when the page is closed. */
  | { kind: 'local'; handle: FileSystemFileHandle }
  | { kind: 'google-drive'; driveFileId: string; webViewLink: string | null }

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
