import { isMd5 } from '@/core/deduplication/fingerprint'
import { isSha256 } from '@/core/deduplication/duplicate-matcher'
import type { DriveFileSnapshot } from '@/core/drive-cleanup/drive-cleanup-types'
import type { DriveEntry } from '@/core/drive/drive-types'
import type { DriveChecksums, DriveSupport } from '@/types'

/** Requests exactly what is used. Names, emails and permissions of others are left out. */
export const FILE_FIELDS =
  'id,name,mimeType,size,createdTime,modifiedTime,parents,md5Checksum,sha256Checksum,webViewLink,thumbnailLink,trashed,ownedByMe'

const GOOGLE_TYPE_PREFIX = 'application/vnd.google-apps.'
const FOLDER_TYPE = `${GOOGLE_TYPE_PREFIX}folder`
/** Google's own editors. Its other types are shortcuts, app links and the like. */
const WORKSPACE_TYPES = new Set(
  [
    'document',
    'spreadsheet',
    'presentation',
    'form',
    'drawing',
    'script',
    'site',
    'jam',
    'map',
    'vid',
    'mail-layout',
  ].map((type) => GOOGLE_TYPE_PREFIX + type),
)

/** Reads one entry of a listing. Nothing about its shape is taken for granted. */
export function readDriveEntry(value: unknown): DriveEntry {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  // The query leaves out trashed files. This also covers one trashed in the meantime.
  if (raw.trashed === true) return { type: 'trashed' }

  const id = readText(raw.id)
  const name = readText(raw.name)
  if (id === null || name === null) return { type: 'invalid' }

  const parentIds = Array.isArray(raw.parents)
    ? raw.parents.filter((parent) => typeof parent === 'string')
    : []
  const mimeType = readText(raw.mimeType)
  if (mimeType === FOLDER_TYPE) return { type: 'folder', folder: { id, name, parentIds } }

  const sizeBytes = readSize(raw.size)
  const checksums = readChecksums(raw)
  return {
    type: 'file',
    file: {
      id,
      name,
      mimeType,
      sizeBytes,
      createdAt: readDate(raw.createdTime),
      modifiedAt: readDate(raw.modifiedTime),
      parentIds,
      checksums,
      webViewLink: readGoogleLink(raw.webViewLink),
      thumbnailLink: readThumbnailLink(raw.thumbnailLink),
      ownedByMe: typeof raw.ownedByMe === 'boolean' ? raw.ownedByMe : null,
      support: getSupport(mimeType, sizeBytes, checksums),
    },
  }
}

/** Requests what the checks before a cleanup need. */
export const SNAPSHOT_FIELDS =
  'id,mimeType,size,md5Checksum,sha256Checksum,trashed,ownedByMe,driveId,capabilities(canTrash)'

/** Reads the latest state of one file. Null if the answer is about something else. */
export function readDriveSnapshot(value: unknown, fileId: string): DriveFileSnapshot | null {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  if (raw.id !== fileId || typeof raw.trashed !== 'boolean') return null
  const { canTrash } = (raw.capabilities ?? {}) as { canTrash?: unknown }
  const mimeType = readText(raw.mimeType)
  return {
    isTrashed: raw.trashed,
    // Google's own types have no content that could be verified.
    isBinary: mimeType !== null && !mimeType.startsWith(GOOGLE_TYPE_PREFIX),
    sizeBytes: readSize(raw.size),
    checksums: readChecksums(raw),
    isOwned: raw.ownedByMe === true,
    isInSharedDrive: readText(raw.driveId) !== null,
    canTrash: canTrash === true,
  }
}

/** Decides whether a file can take part in an exact comparison. */
function getSupport(
  mimeType: string | null,
  sizeBytes: number | null,
  { md5, sha256 }: DriveChecksums,
): DriveSupport {
  if (mimeType?.startsWith(GOOGLE_TYPE_PREFIX)) {
    // Docs, Sheets, Slides and the like have no fixed content to compare.
    return WORKSPACE_TYPES.has(mimeType) ? 'google-workspace' : 'unsupported-type'
  }
  return sizeBytes !== null && (md5 !== null || sha256 !== null) ? 'comparable' : 'no-checksum'
}

function readChecksums(raw: Record<string, unknown>): DriveChecksums {
  const md5 = readText(raw.md5Checksum)?.toLowerCase() ?? ''
  const sha256 = readText(raw.sha256Checksum)?.toLowerCase() ?? ''
  return {
    md5: isMd5(md5) ? md5 : null,
    sha256: isSha256(sha256) ? sha256 : null,
  }
}

/** The API sends 64-bit numbers as text. */
function readSize(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
  const size = Number(value)
  return Number.isSafeInteger(size) ? size : null
}

function readDate(value: unknown): string | null {
  const time = typeof value === 'string' ? Date.parse(value) : Number.NaN
  return Number.isNaN(time) ? null : new Date(time).toISOString()
}

/** Accepts only web links to Google, because the link is shown for clicking. */
function readGoogleLink(value: unknown): string | null {
  return readLink(value, ['.google.com'])
}

/** Pictures are loaded without a click, so they may come from Google's own servers only. */
function readThumbnailLink(value: unknown): string | null {
  return readLink(value, ['.google.com', '.googleusercontent.com'])
}

function readLink(value: unknown, domains: readonly string[]): string | null {
  if (typeof value !== 'string' || !URL.canParse(value)) return null
  const { protocol, hostname, href } = new URL(value)
  return protocol === 'https:' && domains.some((domain) => hostname.endsWith(domain)) ? href : null
}

function readText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}
