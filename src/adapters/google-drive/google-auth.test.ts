import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GoogleAuth, type GoogleAuthOptions } from '@/adapters/google-drive/google-auth'
import {
  DRIVE_CLEANUP_SCOPE,
  DRIVE_SCOPE,
  readGoogleConfig,
} from '@/adapters/google-drive/google-config'
import type { TokenClientConfig } from '@/adapters/google-drive/google-identity'
import { createFakeIdentity, TOKEN, tokenResponse } from '@/test/fake-google'

const ACCOUNT = { id: '1001', email: 'a@example.com' }

function setup(
  answer?: (config: TokenClientConfig) => void,
  options: Partial<GoogleAuthOptions> = {},
) {
  const identity = createFakeIdentity(answer)
  const auth = new GoogleAuth({
    clientId: 'client-id',
    loadIdentity: identity.load,
    loadAccount: async () => ACCOUNT,
    ...options,
  })
  return { auth, identity }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('connecting', () => {
  it('connects with read-only access to metadata and nothing else', async () => {
    const { auth, identity } = setup()
    expect(await auth.connect()).toBe(true)
    expect(auth.getState()).toMatchObject({ status: 'connected', account: 'a@example.com' })
    expect(auth.getAccessToken()).toBe(TOKEN)
    expect(identity.configs[0]).toMatchObject({
      client_id: 'client-id',
      scope: 'https://www.googleapis.com/auth/drive.metadata.readonly',
      include_granted_scopes: false,
    })
  })

  it.each([
    ['popup_failed_to_open', 'popup-blocked'],
    ['popup_closed', 'popup-closed'],
    ['unknown', 'failed'],
  ])('explains the window problem %s', async (type, problem) => {
    const { auth } = setup((config) => config.error_callback({ type }))
    expect(await auth.connect()).toBe(false)
    expect(auth.getState()).toMatchObject({ status: 'disconnected', problem })
    expect(auth.hasValidToken()).toBe(false)
  })

  it.each([
    [{ error: 'access_denied', access_token: undefined }, 'denied'],
    [{ error: 'server_error' }, 'failed'],
    [{ access_token: undefined }, 'failed'],
    [{ expires_in: undefined }, 'failed'],
    [{ scope: 'openid' }, 'permission-missing'],
    [{ scope: undefined }, 'permission-missing'],
    [{ scope: `${DRIVE_SCOPE}.other` }, 'permission-missing'],
  ])('does not accept the response %j', async (changes, problem) => {
    const { auth } = setup((config) => config.callback(tokenResponse(changes)))
    expect(await auth.connect()).toBe(false)
    expect(auth.getState()).toMatchObject({ status: 'disconnected', problem })
    expect(auth.hasValidToken()).toBe(false)
  })

  it('reports a sign-in library that cannot be loaded', async () => {
    const { auth } = setup(undefined, { loadIdentity: () => Promise.reject(new Error()) })
    await auth.connect()
    expect(auth.getState()).toMatchObject({ problem: 'library-unavailable' })
  })

  it.each([
    ['cannot be read', () => Promise.reject(new Error())],
    ['has no ID', async () => null],
  ])('does not connect when the account %s', async (_, loadAccount) => {
    const admitAccount = vi.fn()
    const { auth } = setup(undefined, { loadAccount, admitAccount })
    expect(await auth.connect()).toBe(false)
    expect(auth.getState()).toMatchObject({ problem: 'account-unknown' })
    expect(auth.hasValidToken()).toBe(false)
    expect(admitAccount).not.toHaveBeenCalled()
  })

  it('connects without an email address, which is only a label', async () => {
    const { auth } = setup(undefined, { loadAccount: async () => ({ id: '1001', email: null }) })
    expect(await auth.connect()).toBe(true)
    expect(auth.getState()).toMatchObject({ accountId: '1001', account: null })
  })

  it('tells nobody about an account before it is admitted', async () => {
    const seen: unknown[] = []
    const { auth } = setup(undefined, {
      admitAccount: async (account) => {
        seen.push(account, auth.getState())
        return 'account-switched'
      },
    })
    expect(await auth.connect()).toBe(false)
    expect(seen).toEqual([ACCOUNT, { status: 'connecting' }])
    expect(auth.getState()).toMatchObject({ problem: 'account-switched' })
    expect(auth.hasValidToken()).toBe(false)
  })

  it('does not hang when Google rejects the new token at once', async () => {
    const { auth }: ReturnType<typeof setup> = setup(undefined, {
      loadAccount: async () => {
        auth.rejectToken(TOKEN)
        return null
      },
    })
    expect(await auth.connect()).toBe(false)
    expect(auth.getState()).toMatchObject({ status: 'disconnected', problem: 'failed' })
  })

  it('ignores an answer that arrives after the attempt was given up', async () => {
    let late: TokenClientConfig | undefined
    const { auth } = setup((config) => {
      late = config
    })
    const result = auth.connect()
    await vi.advanceTimersByTimeAsync(0)
    auth.cancelConnect()
    expect(auth.getState().status).toBe('disconnected')
    late?.callback(tokenResponse())
    expect(await result).toBe(false)
    expect(auth.hasValidToken()).toBe(false)
  })
})

describe('disconnecting', () => {
  it('forgets the token and withdraws the permission', async () => {
    const { auth, identity } = setup()
    await auth.connect()
    const done = auth.disconnect()
    expect(auth.hasValidToken()).toBe(false)
    await done
    expect(identity.revoke).toHaveBeenCalledWith(TOKEN, expect.any(Function))
    expect(auth.getState()).toEqual({ status: 'disconnected', problem: null, wasRevoked: true })
  })

  it('says so when the permission was not withdrawn', async () => {
    const { auth, identity } = setup()
    await auth.connect()
    identity.revoke.mockImplementation((_, done) => done({ successful: false }))
    await auth.disconnect()
    expect(auth.getState()).toMatchObject({ status: 'disconnected', wasRevoked: false })
    expect(auth.hasValidToken()).toBe(false)
  })
})

describe('cleanup permission', () => {
  const CLEANUP = {
    scope: DRIVE_CLEANUP_SCOPE,
    getRequiredAccount: () => ACCOUNT,
  }
  const granted = (config: TokenClientConfig) =>
    config.callback(tokenResponse({ scope: DRIVE_CLEANUP_SCOPE }))

  it('asks for the wider permission only in its own sign-in', async () => {
    const reading = setup()
    const cleaning = setup(granted, CLEANUP)
    await reading.auth.connect()
    expect(cleaning.identity.configs).toEqual([])
    expect(await cleaning.auth.connect()).toBe(true)
    expect(cleaning.identity.configs[0]).toMatchObject({
      scope: 'https://www.googleapis.com/auth/drive',
      include_granted_scopes: false,
      login_hint: 'a@example.com',
    })
    expect(reading.identity.configs.map(({ scope }) => scope)).toEqual([DRIVE_SCOPE])
  })

  it('does not take the read-only permission for the wider one, or the reverse', async () => {
    const cleaning = setup((config) => config.callback(tokenResponse()), CLEANUP)
    expect(await cleaning.auth.connect()).toBe(false)
    expect(cleaning.auth.getState()).toMatchObject({ problem: 'permission-missing' })
    const reading = setup(granted)
    expect(await reading.auth.connect()).toBe(false)
  })

  it.each([{ id: '2002', email: 'a@example.com' }, null])(
    'refuses the account %j',
    async (account) => {
      const { auth } = setup(granted, { ...CLEANUP, loadAccount: async () => account })
      expect(await auth.connect()).toBe(false)
      expect(auth.getState()).toMatchObject({ problem: 'wrong-account' })
      expect(auth.hasValidToken()).toBe(false)
    },
  )

  it('turns off without withdrawing the other permission', async () => {
    const { auth, identity } = setup(granted, CLEANUP)
    await auth.connect()
    auth.release()
    expect(auth.hasValidToken()).toBe(false)
    expect(auth.getState().status).toBe('disconnected')
    expect(identity.revoke).not.toHaveBeenCalled()
  })
})

describe('expiry', () => {
  it('gives the token up before it runs out', async () => {
    const { auth } = setup()
    await auth.connect()
    await vi.advanceTimersByTimeAsync(3_539_000)
    expect(auth.getState().status).toBe('connected')
    await vi.advanceTimersByTimeAsync(2_000)
    expect(auth.getState()).toEqual({ status: 'expired' })
    expect(() => auth.getAccessToken()).toThrow(/sign-in-expired/)
  })

  it('notices expiry even if the timer was asleep', async () => {
    const { auth } = setup()
    await auth.connect()
    vi.setSystemTime(Date.now() + 2 * 3_600_000)
    expect(auth.hasValidToken()).toBe(false)
    expect(() => auth.getAccessToken()).toThrow()
    expect(auth.getState().status).toBe('expired')
  })

  it('expires when Google rejects the token, but not for an older one', async () => {
    const { auth } = setup()
    await auth.connect()
    auth.rejectToken('an older token')
    expect(auth.getState().status).toBe('connected')
    auth.rejectToken(TOKEN)
    expect(auth.getState().status).toBe('expired')
    expect(await auth.connect()).toBe(true)
  })
})

describe('privacy', () => {
  it('never exposes, stores or logs the token', async () => {
    const setItem = vi.fn()
    const storage = { setItem, getItem: vi.fn() }
    vi.stubGlobal('localStorage', storage)
    vi.stubGlobal('sessionStorage', storage)
    const open = vi.fn()
    vi.stubGlobal('indexedDB', { open })
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) =>
      vi.spyOn(console, name),
    )
    const { auth } = setup()
    const states: string[] = []
    auth.subscribe(() => states.push(JSON.stringify(auth.getState())))
    await auth.connect()
    await auth.disconnect()

    expect(states.length).toBeGreaterThan(2)
    expect(states.join()).not.toContain(TOKEN)
    expect(JSON.stringify(auth)).not.toContain(TOKEN)
    expect(setItem).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    for (const log of logs) expect(log).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

describe('configuration', () => {
  it.each([undefined, '', '  '])('reports a missing client ID for %j', (value) => {
    expect(readGoogleConfig(value)).toEqual({ status: 'missing' })
  })

  it('accepts a client ID and ignores space around it', () => {
    expect(readGoogleConfig(' 123-abc.apps.googleusercontent.com ')).toEqual({
      status: 'ready',
      clientId: '123-abc.apps.googleusercontent.com',
    })
  })

  it.each(['GOCSPX-not-a-real-secret', 'your client id', 'https://1-a.apps.googleusercontent.com'])(
    'refuses %j without repeating it',
    (value) => {
      expect(readGoogleConfig(value)).toEqual({ status: 'invalid' })
    },
  )
})
