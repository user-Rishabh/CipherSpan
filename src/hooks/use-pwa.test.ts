import { beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (event: unknown) => void

describe('usePwa', () => {
  let windowListeners: Map<string, Listener[]>
  let storage: Map<string, string>

  beforeEach(() => {
    windowListeners = new Map()
    storage = new Map()

    vi.stubGlobal('window', {
      addEventListener: (type: string, cb: Listener) => {
        windowListeners.set(type, [...(windowListeners.get(type) ?? []), cb])
      },
      matchMedia: () => ({ matches: false }),
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
      location: { reload: vi.fn() },
    })

    vi.stubGlobal('navigator', {
      onLine: true,
    })
  })

  it('handles beforeinstallprompt, dismissal, installation, and online/offline transitions', async () => {
    vi.resetModules()
    const pwa = await import('@/hooks/use-pwa')
    pwa.initPwaListeners()

    expect(typeof pwa.usePwa).toBe('function')
    const promptFn = vi.fn(async () => {})
    const preventDefault = vi.fn()

    for (const cb of windowListeners.get('beforeinstallprompt') ?? []) {
      cb({
        preventDefault,
        prompt: promptFn,
        userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
      })
    }
    expect(preventDefault).toHaveBeenCalledOnce()

    const outcome = await pwa.installApp()
    expect(promptFn).toHaveBeenCalledOnce()
    expect(outcome).toBe('dismissed')
    expect(storage.get('cipherspan-pwa-install-dismissed')).toBe('1')

    for (const cb of windowListeners.get('offline') ?? []) cb({})
    for (const cb of windowListeners.get('online') ?? []) cb({})
    for (const cb of windowListeners.get('appinstalled') ?? []) cb({})
  })
})
