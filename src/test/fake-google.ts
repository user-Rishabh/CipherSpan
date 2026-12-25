import { vi } from 'vitest'

import { DRIVE_SCOPE } from '@/adapters/google-drive/google-config'
import type {
  GoogleOAuth,
  TokenClientConfig,
  TokenResponse,
} from '@/adapters/google-drive/google-identity'

/** Not a real token. Tests search for it to prove that it does not leak. */
export const TOKEN = 'ya29.FAKE-TOKEN-FOR-TESTS'

export function tokenResponse(changes: Partial<TokenResponse> = {}): TokenResponse {
  return { access_token: TOKEN, expires_in: 3600, scope: DRIVE_SCOPE, ...changes }
}

/** Stands in for Google's sign-in library. The test decides how the user answers. */
export function createFakeIdentity(answer?: (config: TokenClientConfig) => void) {
  const configs: TokenClientConfig[] = []
  const respond = answer ?? ((config) => config.callback(tokenResponse()))
  const revoke = vi.fn<GoogleOAuth['revoke']>((_, done) => done({ successful: true }))
  const oauth: GoogleOAuth = {
    initTokenClient: (config) => {
      configs.push(config)
      return { requestAccessToken: () => queueMicrotask(() => respond(config)) }
    },
    revoke,
  }
  return { configs, revoke, load: async () => oauth }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers })
}

export function apiError(status: number, reason: string, headers = {}): Response {
  return json({ error: { code: status, errors: [{ reason }] } }, status, headers)
}

/** A Drive API that serves the given pages of a listing. */
export function createFakeDrive(pages: readonly (readonly unknown[])[]) {
  const requests: { url: URL; init: RequestInit }[] = []
  const interceptors: ((url: URL, init: RequestInit) => Response | Promise<Response> | null)[] = []

  const fetcher = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    requests.push({ url, init })
    const replacement = await interceptors[0]?.(url, init)
    if (replacement) return replacement
    init.signal?.throwIfAborted()

    if (url.pathname.endsWith('/about')) {
      return json({ user: { permissionId: '1001', emailAddress: 'a@example.com' } })
    }
    if (url.pathname.endsWith('/files/root')) return json({ id: 'ROOT' })
    const index = Number(url.searchParams.get('pageToken')?.replace('page-', '') ?? 0)
    return json({
      files: pages[index],
      ...(index + 1 < pages.length && { nextPageToken: `page-${index + 1}` }),
    })
  })

  return {
    requests,
    fetcher: fetcher as unknown as typeof fetch,
    /** Answers requests before the normal logic. Return null to let one through. */
    intercept: (handler: (typeof interceptors)[number]) => {
      interceptors[0] = handler
    },
  }
}

const MD5 = 'a'.repeat(32)
const SHA256 = 'b'.repeat(64)

export function driveFile(id: string, changes: Record<string, unknown> = {}) {
  return {
    id,
    name: `${id}.pdf`,
    mimeType: 'application/pdf',
    size: '1024',
    createdTime: '2026-01-01T08:00:00.000Z',
    modifiedTime: '2026-02-01T08:00:00.000Z',
    parents: ['ROOT'],
    md5Checksum: MD5,
    sha256Checksum: SHA256,
    webViewLink: `https://drive.google.com/file/d/${id}/view`,
    trashed: false,
    ownedByMe: true,
    ...changes,
  }
}

export function driveFolder(id: string, name: string, parent?: string) {
  return {
    id,
    name,
    mimeType: 'application/vnd.google-apps.folder',
    trashed: false,
    ...(parent && { parents: [parent] }),
  }
}
