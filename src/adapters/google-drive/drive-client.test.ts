import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DriveClient, MAX_RETRIES } from '@/adapters/google-drive/drive-client'
import { DriveError } from '@/core/drive/drive-types'
import { apiError, createFakeDrive, json, TOKEN } from '@/test/fake-google'

function setup() {
  const drive = createFakeDrive([[]])
  const tokens = { getAccessToken: vi.fn(() => TOKEN), rejectToken: vi.fn() }
  return { drive, tokens, client: new DriveClient(tokens, drive.fetcher) }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('DriveClient', () => {
  it('sends the token only as a header, and only to Google', async () => {
    const { drive, client } = setup()
    await client.get('files', { fields: 'x' })
    const [request] = drive.requests
    expect(request?.url.origin).toBe('https://www.googleapis.com')
    expect(request?.url.href).not.toContain(TOKEN)
    expect(request?.init).toMatchObject({
      headers: { Authorization: `Bearer ${TOKEN}` },
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
    // GET is the default. No other method or body can be set.
    expect(request?.init.method).toBeUndefined()
    expect(request?.init.body).toBeUndefined()
  })

  it.each([
    ['HTTP 429', () => apiError(429, 'rateLimitExceeded')],
    ['a rate limit sent as 403', () => apiError(403, 'userRateLimitExceeded')],
    ['a server error', () => json({}, 503)],
    ['a network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('repeats the request after %s', async (_, fail) => {
    const { drive, client } = setup()
    let failures = 2
    drive.intercept(() => (failures-- > 0 ? fail() : null))
    const onWait = vi.fn()
    const result = client.get('files', {}, { onWait })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(await result).toEqual({ files: [] })
    expect(drive.requests).toHaveLength(3)
    expect(onWait.mock.calls.map(([delay]) => delay === null)).toEqual([false, true, false, true])
  })

  it('waits longer each time and gives up in the end', async () => {
    const { drive, client } = setup()
    drive.intercept(() => apiError(429, 'rateLimitExceeded'))
    const delays: number[] = []
    const result = client
      .get('files', {}, { onWait: (delay) => delay !== null && delays.push(delay) })
      .catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(await result).toMatchObject({ kind: 'rate-limited' })
    expect(drive.requests).toHaveLength(MAX_RETRIES + 1)
    expect(delays).toEqual(delays.toSorted((a, b) => a - b))
    expect(delays[0]).toBeGreaterThanOrEqual(1_000)
  })

  it('respects the waiting time Google asks for', async () => {
    const { drive, client } = setup()
    let isFirst = true
    drive.intercept(() => {
      if (!isFirst) return null
      isFirst = false
      return apiError(429, 'rateLimitExceeded', { 'Retry-After': '20' })
    })
    const result = client.get('files', {})
    await vi.advanceTimersByTimeAsync(19_000)
    expect(drive.requests).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(2_000)
    await result
    expect(drive.requests).toHaveLength(2)
  })

  it('does not repeat a rejected token', async () => {
    const { drive, client, tokens } = setup()
    drive.intercept(() => apiError(401, 'authError'))
    await expect(client.get('files', {})).rejects.toMatchObject({ kind: 'sign-in-expired' })
    expect(tokens.rejectToken).toHaveBeenCalledWith(TOKEN)
    expect(drive.requests).toHaveLength(1)
  })

  it('sends nothing without a valid token', async () => {
    const { drive, client, tokens } = setup()
    tokens.getAccessToken.mockImplementation(() => {
      throw new DriveError('sign-in-expired')
    })
    await expect(client.get('files', {})).rejects.toMatchObject({ kind: 'sign-in-expired' })
    expect(drive.requests).toHaveLength(0)
  })

  it.each([
    [() => apiError(403, 'insufficientPermissions'), 'access-denied'],
    [() => apiError(403, 'accessNotConfigured'), 'api-disabled'],
    [() => json({ error: { details: [{ reason: 'SERVICE_DISABLED' }] } }, 403), 'api-disabled'],
    [() => new Response('not json', { status: 403 }), 'access-denied'],
    [() => apiError(400, 'badRequest'), 'unexpected'],
    [() => apiError(404, 'notFound'), 'not-found'],
  ])('reports a permanent error once (%#)', async (respond, kind) => {
    const { drive, client } = setup()
    drive.intercept(respond)
    await expect(client.get('files', {})).rejects.toMatchObject({ kind })
    expect(drive.requests).toHaveLength(1)
  })

  it('keeps the token and the answer out of its errors', async () => {
    const { drive, client } = setup()
    drive.intercept(() => json({ error: { message: `secret ${TOKEN}` } }, 400))
    const error = await client.get('files', { q: 'private' }).catch((e: unknown) => e)
    const text = `${String(error)} ${JSON.stringify(error)} ${(error as Error).stack}`
    expect(text).not.toMatch(/FAKE-TOKEN|secret|private/)
    expect((error as Error).cause).toBeUndefined()
  })

  it('stops waiting as soon as it is aborted', async () => {
    const { drive, client } = setup()
    drive.intercept(() => json({}, 503))
    const controller = new AbortController()
    const result = client.get('files', {}, { signal: controller.signal }).catch(() => 'aborted')
    await vi.advanceTimersByTimeAsync(500)
    controller.abort()
    expect(await result).toBe('aborted')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(drive.requests).toHaveLength(1)
  })

  it.each(['files', 'about', 'files/root', 'files/abc-123_XYZ'] as const)(
    'allows valid Drive API path %s',
    async (path) => {
      const { drive, client } = setup()
      await client.get(path, { fields: 'id' })
      expect(drive.requests).toHaveLength(1)
    },
  )

  it.each([
    'files/',
    'files/../about',
    'files/a/b',
    'files/id?alt=media',
    'files/id#fragment',
    'files/%2e%2e',
    'files/bad id',
  ] as const)('rejects malformed path %s before any network request', async (path) => {
    const { drive, client, tokens } = setup()
    await expect(client.get(path, {})).rejects.toMatchObject({ kind: 'unexpected' })
    expect(drive.requests).toHaveLength(0)
    expect(tokens.getAccessToken).not.toHaveBeenCalled()
  })
})
