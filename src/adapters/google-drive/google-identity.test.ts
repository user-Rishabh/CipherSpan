import { afterEach, describe, expect, it, vi } from 'vitest'

interface FakeScript {
  src?: string
  async?: boolean
  referrerPolicy?: string
  onload?: () => void
  onerror?: () => void
  remove: ReturnType<typeof vi.fn>
}

async function openIdentityModule() {
  vi.resetModules()
  return import('@/adapters/google-drive/google-identity')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadGoogleIdentity', () => {
  it('sets expected URL, async, and no-referrer policy and reuses the loaded library', async () => {
    const scripts: FakeScript[] = []
    const oauth2 = { initTokenClient: vi.fn(), revoke: vi.fn() }
    const win: Record<string, unknown> = {}

    vi.stubGlobal('window', win)
    vi.stubGlobal('document', {
      createElement: (tag: string): FakeScript => {
        expect(tag).toBe('script')
        const script: FakeScript = { remove: vi.fn() }
        scripts.push(script)
        return script
      },
      head: {
        append: (script: FakeScript) => {
          win.google = { accounts: { oauth2 } }
          script.onload?.()
        },
      },
    })

    const { loadGoogleIdentity } = await openIdentityModule()
    const first = loadGoogleIdentity()
    const second = loadGoogleIdentity()

    await expect(first).resolves.toBe(oauth2)
    await expect(second).resolves.toBe(oauth2)
    expect(scripts).toHaveLength(1)
    expect(scripts[0]).toMatchObject({
      src: 'https://accounts.google.com/gsi/client',
      async: true,
      referrerPolicy: 'no-referrer',
    })
  })

  it('removes the script and allows retrying when loading fails', async () => {
    const scripts: FakeScript[] = []
    const oauth2 = { initTokenClient: vi.fn(), revoke: vi.fn() }
    const win: Record<string, unknown> = {}
    let shouldFail = true

    vi.stubGlobal('window', win)
    vi.stubGlobal('document', {
      createElement: (): FakeScript => {
        const script: FakeScript = { remove: vi.fn() }
        scripts.push(script)
        return script
      },
      head: {
        append: (script: FakeScript) => {
          queueMicrotask(() => {
            if (shouldFail) {
              script.onerror?.()
            } else {
              win.google = { accounts: { oauth2 } }
              script.onload?.()
            }
          })
        },
      },
    })

    const { loadGoogleIdentity } = await openIdentityModule()
    await expect(loadGoogleIdentity()).rejects.toThrow('Google sign-in could not be loaded')
    expect(scripts[0]?.remove).toHaveBeenCalledTimes(1)

    shouldFail = false
    await expect(loadGoogleIdentity()).resolves.toBe(oauth2)
    expect(scripts).toHaveLength(2)
  })
})
