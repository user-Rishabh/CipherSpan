/**
 * The narrowest scope that can list a whole Drive with checksums. It gives no
 * access to file contents and allows no changes.
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly'

/** Null when this build has no client ID, so Google Drive cannot be offered. */
export function getClientId(value = import.meta.env.VITE_GOOGLE_CLIENT_ID): string | null {
  return value?.trim() || null
}
