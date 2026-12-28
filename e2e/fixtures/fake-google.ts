import { createHash } from 'node:crypto'

import type { BrowserContext, Route } from '@playwright/test'

import type { NetworkGuard } from './network-guard.ts'

const READ_SCOPE = 'https://www.googleapis.com/auth/drive.metadata.readonly'
const WRITE_SCOPE = 'https://www.googleapis.com/auth/drive'
const API = '/drive/v3/'
const ROOT = 'ROOT'
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type',
  'access-control-allow-methods': 'GET,PATCH',
}

export interface FakeAccount {
  id: string
  email: string
}

/** Nobody's accounts. `example.com` is reserved for examples. */
export const ACCOUNTS = {
  anna: { id: '1001', email: 'anna@example.com' },
  ben: { id: '2002', email: 'ben@example.com' },
} as const satisfies Record<string, FakeAccount>

export type DriveFile = Record<string, unknown> & { id: string; name: string }

/** A file in the fake Drive, with the checksums that Google would give for this content. */
export function driveFile(
  id: string,
  name: string,
  content: string | Buffer,
  changes: Record<string, unknown> = {},
): DriveFile {
  const data = Buffer.from(content)
  return {
    id,
    name,
    mimeType: 'application/octet-stream',
    size: String(data.length),
    createdTime: '2026-01-01T08:00:00.000Z',
    modifiedTime: '2026-02-01T08:00:00.000Z',
    parents: [ROOT],
    md5Checksum: createHash('md5').update(data).digest('hex'),
    sha256Checksum: createHash('sha256').update(data).digest('hex'),
    webViewLink: `https://drive.google.com/file/d/${id}/view`,
    trashed: false,
    ownedByMe: true,
    capabilities: { canTrash: true },
    ...changes,
  }
}

export function driveFolder(id: string, name: string, parent = ROOT): DriveFile {
  return {
    id,
    name,
    mimeType: 'application/vnd.google-apps.folder',
    parents: [parent],
    trashed: false,
  }
}

/** How the user answers in Google's sign-in window. */
export type SignInAnswer = 'allow' | 'deny' | 'close'

export interface DriveRequest {
  method: string
  /** Below `drive/v3/`, such as `files`. */
  path: string
  body: unknown
  /** Whose token came with it. Null for none, or one that Google doesn't know any more. */
  accountId: string | null
  /** Whether that token may change files. */
  mayChange: boolean
}

/**
 * Google's sign-in and Drive, without Google. It knows only what CipherSpan is allowed to do:
 * read details, and move a file to the trash. Anything else is refused, and the test fails.
 */
export class FakeGoogle {
  account: FakeAccount = ACCOUNTS.anna
  answer: SignInAnswer = 'allow'
  /** Leaves out the permission, as if the user had not ticked it. */
  isPermissionLeftOut = false
  /** Entries of one page of a listing. */
  pageSize = 1000
  /** Pages of the listing that Google answers. It keeps the app waiting for the next one. */
  answeredPages = Infinity
  /** Requests that Google never answers, and doesn't carry out. */
  isUnanswered: ((request: DriveRequest) => boolean) | null = null
  /** Requests that Google carries out, but whose answer gets lost on the way. */
  isAnswerLost: ((request: DriveRequest) => boolean) | null = null
  readonly requests: DriveRequest[] = []
  /** Answers instead of the fake if it returns an HTTP status and Google's reason. */
  fail: ((request: DriveRequest) => { status: number; reason: string } | null) | null = null

  readonly #guard: NetworkGuard
  readonly #drives = new Map<string, Map<string, DriveFile>>()
  /** Tokens are made up here, so a real one could not be used. */
  readonly #tokens = new Map<string, { account: FakeAccount; scope: string }>()

  constructor(guard: NetworkGuard) {
    this.#guard = guard
  }

  /** Replaces the Drive of an account. */
  setDrive(files: readonly DriveFile[], account: FakeAccount = this.account): void {
    this.#drives.set(account.id, new Map(files.map((file) => [file.id, { ...file }])))
  }

  /** Changes one file, as if its owner had done that in Google Drive. Undefined deletes it. */
  changeFile(id: string, changes: Partial<DriveFile> | undefined): void {
    const drive = this.#drives.get(this.account.id)
    const file = drive?.get(id)
    if (!file) throw new Error(`There is no file ${id}`)
    if (changes) Object.assign(file, changes)
    else drive?.delete(id)
  }

  /** Ends every sign-in, as if the user had withdrawn the access of the app in the Google account. */
  withdrawAccess(): void {
    this.#tokens.clear()
  }

  /** Every request so far that was not only for reading. */
  listChanges(): readonly string[] {
    return this.requests.flatMap(({ method, path, body }) =>
      method === 'GET' ? [] : [`${method} ${path} ${JSON.stringify(body)}`],
    )
  }

  /** The latest state of a file. */
  getFile(id: string, account: FakeAccount = this.account): DriveFile | undefined {
    return this.#drives.get(account.id)?.get(id)
  }

  async install(context: BrowserContext): Promise<void> {
    await context.exposeFunction('__fakeGoogleSignIn', (scope: string) => this.#signIn(scope))
    await context.exposeFunction('__fakeGoogleRevoke', (token: string) =>
      this.#tokens.delete(token),
    )
    await context.route('https://accounts.google.com/gsi/client', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: IDENTITY_SCRIPT }),
    )
    await context.route(`https://www.googleapis.com${API}**`, (route) => this.#respond(route))
  }

  #signIn(scope: string): Record<string, unknown> {
    if (this.answer === 'deny') return { error: 'access_denied' }
    if (this.answer === 'close') return { closed: true }
    if (scope !== READ_SCOPE && scope !== WRITE_SCOPE) {
      this.#guard.report(`Google permission ${scope}`)
      return { error: 'invalid_scope' }
    }
    const token = `fake-token-${this.#tokens.size + 1}-${this.account.id}`
    this.#tokens.set(token, { account: this.account, scope })
    return { access_token: token, expires_in: 3600, scope: this.isPermissionLeftOut ? '' : scope }
  }

  async #respond(route: Route): Promise<void> {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })

    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        headers: CORS,
        contentType: 'application/json',
        body: JSON.stringify(body),
      })
    const error = (status: number, reason: string) =>
      json({ error: { code: status, errors: [{ reason }] } }, status)

    const path = url.pathname.slice(API.length)
    const session = this.#tokens.get(request.headers().authorization?.replace('Bearer ', '') ?? '')
    const entry = {
      method,
      path,
      body: readJson(request.postData()),
      accountId: session?.account.id ?? null,
      mayChange: session?.scope === WRITE_SCOPE,
    }
    this.requests.push(entry)

    const page = Number(url.searchParams.get('pageToken')?.replace('page-', '') ?? 0)
    if (path === 'files' && page / this.pageSize >= this.answeredPages) return
    if (this.isUnanswered?.(entry)) return
    const failure = this.fail?.(entry)
    if (failure) return error(failure.status, failure.reason)
    if (!session) return error(401, 'authError')
    const drive = this.#drives.get(session.account.id) ?? new Map<string, DriveFile>()

    if (method === 'GET' && !url.searchParams.has('alt')) {
      if (path === 'about') {
        const { id, email } = session.account
        return json({ user: { permissionId: id, emailAddress: email } })
      }
      if (path === 'files') return json(this.#list(drive, url.searchParams.get('pageToken')))
      if (path === 'files/root') return json({ id: ROOT })
      const file = drive.get(path.replace('files/', ''))
      return file ? json(file) : error(404, 'notFound')
    }

    const file = drive.get(path.replace('files/', ''))
    if (method === 'PATCH' && file && JSON.stringify(entry.body) === '{"trashed":true}') {
      if (session.scope !== WRITE_SCOPE) return error(403, 'insufficientPermissions')
      file.trashed = true
      if (this.isAnswerLost?.(entry)) return route.abort('connectionreset')
      return json({ id: file.id, trashed: true })
    }

    // Reading contents, deleting for good, renaming and the like.
    this.#guard.report(
      `Google Drive: ${method} ${path}${url.searchParams.has('alt') ? '?alt' : ''}`,
    )
    return error(403, 'forbidden')
  }

  #list(drive: ReadonlyMap<string, DriveFile>, pageToken: string | null) {
    const files = [...drive.values()].filter(({ trashed }) => trashed !== true)
    const start = Number(pageToken?.replace('page-', '') ?? 0)
    const end = start + this.pageSize
    return {
      files: files.slice(start, end),
      ...(end < files.length && { nextPageToken: `page-${end}` }),
    }
  }
}

function readJson(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text)
  } catch {
    return text
  }
}

/** Stands in for the script that Google's server would send. */
const IDENTITY_SCRIPT = `
window.google = { accounts: { oauth2: {
  initTokenClient: (config) => ({
    requestAccessToken: async () => {
      const answer = await window.__fakeGoogleSignIn(config.scope)
      if (answer.closed) config.error_callback({ type: 'popup_closed' })
      else config.callback(answer)
    },
  }),
  revoke: async (token, done) => done({ successful: await window.__fakeGoogleRevoke(token) }),
} } }
`
