import {
  DriveError,
  type DriveErrorKind,
  type DriveRequestOptions,
} from '@/core/drive/drive-types'

export const API_URL = 'https://www.googleapis.com/drive/v3/'
const REQUEST_TIMEOUT_MS = 30_000

export const MAX_RETRIES = 5
const BASE_DELAY_MS = 1_000
const MAX_DELAY_MS = 60_000

const FILE_ID_PATTERN = /^[\w-]+$/
const RATE_LIMIT_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded'])
const API_DISABLED_REASONS = new Set(['accessNotConfigured', 'SERVICE_DISABLED'])

export interface DriveTokens {
  getAccessToken: () => string
  rejectToken: (token: string) => void
}

/** Outcome of a failed attempt. */
interface Failure {
  kind: DriveErrorKind
  isTemporary: boolean
  retryAfterMs: number | null
}

/**
 * Sends requests to the Drive API. It can only read: there is no way to choose
 * another method or another server, so the token cannot be sent elsewhere.
 */
export class DriveClient {
  readonly #tokens: DriveTokens
  readonly #fetch: typeof fetch

  constructor(tokens: DriveTokens, fetcher: typeof fetch = (...args) => fetch(...args)) {
    this.#tokens = tokens
    this.#fetch = fetcher
  }

  /** Repeats temporary failures with growing delays. Rejects with a `DriveError`. */
  async get(
    path: 'files' | `files/${string}` | 'about',
    parameters: Record<string, string>,
    { signal, onWait }: DriveRequestOptions = {},
  ): Promise<unknown> {
    if (path.startsWith('files/') && !FILE_ID_PATTERN.test(path.slice('files/'.length))) {
      throw new DriveError('unexpected')
    }
    const url = `${API_URL}${path}?${new URLSearchParams(parameters)}`

    for (let attempt = 0; ; attempt += 1) {
      signal?.throwIfAborted()
      const result = await this.#send(url, signal)
      if ('body' in result) return result.body
      if (!result.isTemporary || attempt >= MAX_RETRIES) throw new DriveError(result.kind)

      const delayMs = getDelay(attempt, result.retryAfterMs)
      onWait?.(delayMs)
      try {
        await sleep(delayMs, signal)
      } finally {
        onWait?.(null)
      }
    }
  }

  #send(url: string, signal?: AbortSignal): Promise<{ body: unknown } | Failure> {
    return sendDriveRequest(this.#fetch, this.#tokens, url, {}, signal)
  }
}

/** Sends one request, once. Callers decide whether repeating it is safe. */
export async function sendDriveRequest(
  fetcher: typeof fetch,
  tokens: DriveTokens,
  url: string,
  init: Pick<RequestInit, 'method' | 'body'>,
  signal?: AbortSignal,
): Promise<{ body: unknown } | Failure> {
  const token = tokens.getAccessToken()
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetcher(url, {
      ...init,
      headers: {
        // A header, not a parameter: URLs end up in histories and logs.
        Authorization: `Bearer ${token}`,
        ...(init.body && { 'Content-Type': 'application/json' }),
      },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
    if (response.ok) return { body: await response.json() }
  } catch {
    signal?.throwIfAborted()
    return { kind: 'network', isTemporary: true, retryAfterMs: null }
  }

  if (response.status === 401) tokens.rejectToken(token)
  return classifyResponse(response)
}

async function classifyResponse(response: Response): Promise<Failure> {
  const { status } = response
  const retryAfterMs = getRetryAfter(response.headers.get('Retry-After'))
  if (status === 401) return { kind: 'sign-in-expired', isTemporary: false, retryAfterMs }
  if (status === 429) return { kind: 'rate-limited', isTemporary: true, retryAfterMs }
  if (status === 404) return { kind: 'not-found', isTemporary: false, retryAfterMs }
  if (status >= 500) return { kind: 'server', isTemporary: true, retryAfterMs }
  if (status !== 403) return { kind: 'unexpected', isTemporary: false, retryAfterMs }

  // Drive also uses 403 for rate limits, so the reason decides.
  const reasons = getReasons(await response.json().catch(() => null))
  if (reasons.some((reason) => RATE_LIMIT_REASONS.has(reason))) {
    return { kind: 'rate-limited', isTemporary: true, retryAfterMs }
  }
  const isDisabled = reasons.some((reason) => API_DISABLED_REASONS.has(reason))
  return {
    kind: isDisabled ? 'api-disabled' : 'access-denied',
    isTemporary: false,
    retryAfterMs,
  }
}

function getReasons(body: unknown): readonly string[] {
  const { error } = (body ?? {}) as {
    error?: { errors?: { reason?: unknown }[]; details?: { reason?: unknown }[] }
  }
  return [error?.errors, error?.details]
    .flatMap((list) => (Array.isArray(list) ? list : []))
    .flatMap((item) => (typeof item?.reason === 'string' ? [item.reason] : []))
}

/** Reads the form in seconds. Dates are not used by Google APIs. */
function getRetryAfter(value: string | null): number | null {
  const seconds = value === null ? Number.NaN : Number(value)
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null
}

/** Doubles with each attempt. The random part keeps clients from retrying in step. */
function getDelay(attempt: number, retryAfterMs: number | null): number {
  const backoff = BASE_DELAY_MS * 2 ** attempt + Math.random() * BASE_DELAY_MS
  return Math.min(MAX_DELAY_MS, Math.max(backoff, retryAfterMs ?? 0))
}

function sleep(delayMs: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, delayMs)
    signal?.addEventListener('abort', abort, { once: true })
  })
}
