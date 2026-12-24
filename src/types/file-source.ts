import type { IsoDateString } from './common'

export type FileSourceKind = 'local' | 'google-drive'

export type SourceConnection =
  | { status: 'disconnected' }
  | { status: 'connecting' }
  | { status: 'connected'; connectedAt: IsoDateString }
  /** The sign-in ran out or was withdrawn. The user can connect again. */
  | { status: 'expired' }
  | { status: 'error'; message: string }

interface FileSourceBase {
  id: string
  kind: FileSourceKind
  label: string
  connection: SourceConnection
}

export interface LocalFileSource extends FileSourceBase {
  kind: 'local'
  /** Name of the folder the user picked. Browsers do not expose its absolute path. */
  rootName: string | null
}

export interface GoogleDriveFileSource extends FileSourceBase {
  kind: 'google-drive'
  accountEmail: string | null
}

/** To support a new provider, add its kind above and its interface to this union. */
export type FileSource = LocalFileSource | GoogleDriveFileSource
