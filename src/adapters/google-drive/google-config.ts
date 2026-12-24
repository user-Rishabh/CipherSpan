/**
 * Manages all files of a Drive. Google offers nothing narrower for moving existing
 * files to the trash. Requested only when the user turns on Drive cleanup.
 */
export const DRIVE_CLEANUP_SCOPE = 'https://www.googleapis.com/auth/drive'

/**
 * The narrowest scope that can list a whole Drive with checksums. It gives no
 * access to file contents and allows no changes.
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly'

const CLIENT_ID_PATTERN = /^[\w-]+\.apps\.googleusercontent\.com$/

export type GoogleConfig =
  | { status: 'ready'; clientId: string }
  /** `invalid` also covers a client secret entered by mistake. */
  | { status: 'missing' | 'invalid' }

/**
 * Reads the one client ID that belongs to the application and is shared by all
 * of its users. The value is never included in a problem, in case it is a secret.
 */
export function readGoogleConfig(value: string | undefined): GoogleConfig {
  const clientId = value?.trim()
  if (!clientId) return { status: 'missing' }
  return CLIENT_ID_PATTERN.test(clientId) ? { status: 'ready', clientId } : { status: 'invalid' }
}

export const googleConfig = readGoogleConfig(import.meta.env.VITE_GOOGLE_CLIENT_ID)
