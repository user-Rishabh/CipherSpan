import type { DriveChecksums, DriveSupport, FileNode, IsoDateString, ScanStatus } from '@/types'

/** A Drive file as read from the API, before its folder path is known. */
export interface DriveFile {
  id: string
  name: string
  mimeType: string | null
  sizeBytes: number | null
  createdAt: IsoDateString | null
  modifiedAt: IsoDateString | null
  parentIds: readonly string[]
  checksums: DriveChecksums
  webViewLink: string | null
  thumbnailLink: string | null
  ownedByMe: boolean | null
  support: DriveSupport
}

export interface DriveFolder {
  id: string
  name: string
  parentIds: readonly string[]
}

/** One entry of a listing. */
export type DriveEntry =
  | { type: 'file'; file: DriveFile }
  | { type: 'folder'; folder: DriveFolder }
  | { type: 'trashed' }
  /** The API returned something without a usable ID or name. */
  | { type: 'invalid' }

export type DriveErrorKind =
  | 'sign-in-expired'
  | 'access-denied'
  | 'not-found'
  | 'api-disabled'
  | 'rate-limited'
  | 'network'
  | 'server'
  | 'unexpected'

/** Carries a category only, never a response body, URL or token. */
export class DriveError extends Error {
  override name = 'DriveError'
  readonly kind: DriveErrorKind

  constructor(kind: DriveErrorKind) {
    super(`Google Drive request failed: ${kind}`)
    this.kind = kind
  }
}

export interface DriveRequestOptions {
  signal?: AbortSignal
  /** Called with the delay when a request has to be repeated, and with null when it resumes. */
  onWait?: (delayMs: number | null) => void
}

/** Read-only access to the metadata of a user's Drive. */
export interface DriveSource {
  getRootFolderId: (options: DriveRequestOptions) => Promise<string>
  /** Yields the listing page by page until it ends or `signal` aborts. */
  listPages: (options: DriveRequestOptions) => AsyncIterable<readonly DriveEntry[]>
}

export interface DriveScanProgress {
  scanId: string | null
  status: Exclude<ScanStatus, 'requesting-permission'>
  elapsedMs: number
  /** Files found so far. Folders and trashed files are not counted. */
  filesDiscovered: number
  /** The same files by class. The numbers add up to `filesDiscovered`. */
  filesByClass: Readonly<Record<DriveSupport, number>>
  /** Requests that failed for good. Ones that worked after a retry are not counted. */
  failedRequests: number
  /** Entries left out because Google sent them without a usable ID or name. */
  unreadableEntries: number
  pagesRead: number
  /** Set while a request waits to be repeated. */
  waitingMs: number | null
}

export interface DriveScanState {
  progress: DriveScanProgress
  /** Filled in when the scan ends. */
  files: readonly FileNode[]
  finishedAt: IsoDateString | null
  /** Why the scan failed. Null unless the status is `failed`. */
  failure: DriveErrorKind | null
}
