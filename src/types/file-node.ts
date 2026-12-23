import type { IsoDateString } from './common'

export type HashAlgorithm = 'sha-256' | 'md5'

export interface ContentHash {
  algorithm: HashAlgorithm
  /** Lowercase hexadecimal digest. */
  value: string
}

/** Provider-specific details needed to locate the file again. */
export type FileOrigin =
  | { kind: 'local' }
  | { kind: 'google-drive'; driveFileId: string; webViewLink: string | null }

export interface FileNode {
  id: string
  sourceId: string
  name: string
  /** Folder names from the source root down to the file's parent. */
  parentPath: readonly string[]
  /** Null when the provider reports no size, as with native Google Docs files. */
  sizeBytes: number | null
  mimeType: string | null
  createdAt: IsoDateString | null
  modifiedAt: IsoDateString | null
  /** Null until the file has been hashed. */
  contentHash: ContentHash | null
  origin: FileOrigin
}
