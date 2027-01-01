import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'

import { describe, expect, it, vi } from 'vitest'

const ROOT = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

interface WebManifest {
  name: string
  short_name: string
  start_url: string
  display: string
  orientation: string
  theme_color: string
  background_color: string
  icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>
}

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = readFileSync(filePath)
  // PNG signature (8 bytes) + IHDR length/type (8 bytes) + width (4) + height (4)
  expect(buf.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  }
}

describe('PWA manifest and icons', () => {
  it('defines a valid CipherSpan manifest with required metadata', () => {
    const manifest = JSON.parse(
      readFileSync(join(ROOT, 'public/manifest.webmanifest'), 'utf8'),
    ) as WebManifest

    expect(manifest.name).toBe('CipherSpan')
    expect(manifest.short_name).toBe('CipherSpan')
    expect(manifest.start_url).toBe('/')
    expect(manifest.display).toBe('standalone')
    expect(manifest.theme_color).toBe('#222923')
    expect(manifest.background_color).toBe('#F7F5EF')
    expect(manifest.orientation).toBeTruthy()

    const html = readFileSync(join(ROOT, 'index.html'), 'utf8')
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />')
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/icon-192.png" />')
  })

  it('provides valid 192x192, 512x512, and maskable PNG icons', () => {
    const manifest = JSON.parse(
      readFileSync(join(ROOT, 'public/manifest.webmanifest'), 'utf8'),
    ) as WebManifest

    expect(manifest.icons.some((icon) => icon.sizes === '192x192')).toBe(true)
    expect(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'any')).toBe(
      true,
    )
    expect(
      manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'),
    ).toBe(true)

    for (const icon of manifest.icons) {
      const filePath = join(ROOT, 'public', icon.src.replace(/^\//, ''))
      expect(existsSync(filePath)).toBe(true)
      const [expectedW, expectedH] = icon.sizes.split('x').map(Number)
      expect(readPngDimensions(filePath)).toEqual({ width: expectedW, height: expectedH })
    }
  })

  it('serves /sw.js with no-store cache headers in vercel.json', () => {
    const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>
    }
    const swRule = vercel.headers.find(({ source }) => source === '/sw.js')
    expect(swRule?.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'no-cache, no-store, must-revalidate',
    })
  })
})

describe('Service Worker privacy, caching, and offline behavior', () => {
  function loadSw() {
    const listeners = new Map<string, (event: Record<string, unknown>) => void>()
    const storedCaches = new Map<string, Map<string, Response>>()
    const skipWaiting = vi.fn()
    const claim = vi.fn(() => Promise.resolve())

    const openCache = (name: string) => {
      let map = storedCaches.get(name)
      if (!map) {
        map = new Map()
        storedCaches.set(name, map)
      }
      return {
        addAll: vi.fn(async (urls: string[]) => {
          for (const url of urls) map.set(url, new Response(`cached:${url}`, { status: 200 }))
        }),
        match: vi.fn(async (req: string | { url: string }) => {
          const key = typeof req === 'string' ? req : new URL(req.url).pathname
          return map.get(key)
        }),
        put: vi.fn(async (req: { url: string }, res: Response) => {
          map.set(new URL(req.url).pathname, res)
        }),
      }
    }

    const fetchMock = vi.fn()
    const context: Record<string, unknown> = {
      URL,
      Response,
      Headers,
      Promise,
      Set,
      location: { origin: 'https://cipherspan.app' },
      clients: { claim },
      skipWaiting,
      fetch: fetchMock,
      caches: {
        open: vi.fn(async (name: string) => openCache(name)),
        keys: vi.fn(async () => Array.from(storedCaches.keys())),
        delete: vi.fn(async (name: string) => storedCaches.delete(name)),
      },
      addEventListener: (type: string, cb: (event: Record<string, unknown>) => void) => {
        listeners.set(type, cb)
      },
    }
    context.self = context

    const source = readFileSync(join(ROOT, 'public/sw.js'), 'utf8')
    vm.runInNewContext(source, context)

    return { listeners, storedCaches, skipWaiting, claim, fetchMock }
  }

  it('precaches app shell on install without skipping waiting, and cleans old caches on activate', async () => {
    const { listeners, storedCaches, skipWaiting, claim } = loadSw()
    storedCaches.set('cipherspan-shell-old', new Map())

    let installPromise: Promise<unknown> | undefined
    listeners.get('install')?.({
      waitUntil: (p: Promise<unknown>) => {
        installPromise = p
      },
    })
    await installPromise
    expect(skipWaiting).not.toHaveBeenCalled()
    expect(storedCaches.has('cipherspan-shell-dev-v1')).toBe(true)

    let activatePromise: Promise<unknown> | undefined
    listeners.get('activate')?.({
      waitUntil: (p: Promise<unknown>) => {
        activatePromise = p
      },
    })
    await activatePromise
    expect(storedCaches.has('cipherspan-shell-old')).toBe(false)
    expect(storedCaches.has('cipherspan-shell-dev-v1')).toBe(true)
    expect(claim).toHaveBeenCalledOnce()
  })

  it('skips waiting only when explicitly messaged SKIP_WAITING', () => {
    const { listeners, skipWaiting } = loadSw()
    listeners.get('message')?.({ data: { type: 'OTHER' } })
    expect(skipWaiting).not.toHaveBeenCalled()
    listeners.get('message')?.({ data: { type: 'SKIP_WAITING' } })
    expect(skipWaiting).toHaveBeenCalledOnce()
  })

  it('never intercepts or caches Google Drive API, OAuth, or authorized requests', () => {
    const { listeners } = loadSw()
    const respondWith = vi.fn()

    listeners.get('fetch')?.({
      request: {
        method: 'GET',
        url: 'https://www.googleapis.com/drive/v3/files',
        headers: new Headers(),
        mode: 'cors',
      },
      respondWith,
    })
    listeners.get('fetch')?.({
      request: {
        method: 'GET',
        url: 'https://accounts.google.com/gsi/client',
        headers: new Headers(),
        mode: 'no-cors',
      },
      respondWith,
    })
    listeners.get('fetch')?.({
      request: {
        method: 'GET',
        url: 'https://cipherspan.app/some-endpoint',
        headers: new Headers({ Authorization: 'Bearer secret' }),
        mode: 'cors',
      },
      respondWith,
    })
    listeners.get('fetch')?.({
      request: {
        method: 'GET',
        url: 'https://cipherspan.app/sw.js',
        headers: new Headers(),
        mode: 'same-origin',
      },
      respondWith,
    })

    expect(respondWith).not.toHaveBeenCalled()
  })

  it('serves cached app shell or offline fallback when navigation fails offline', async () => {
    const { listeners, storedCaches, fetchMock } = loadSw()
    fetchMock.mockRejectedValue(new Error('Network offline'))

    // Case 1: without precache -> 503 offline HTML fallback
    let fallbackPromise: Promise<Response> | undefined
    listeners.get('fetch')?.({
      request: {
        method: 'GET',
        url: 'https://cipherspan.app/home',
        headers: new Headers(),
        mode: 'navigate',
      },
      respondWith: (p: Promise<Response>) => {
        fallbackPromise = p
      },
    })
    const fallbackRes = await fallbackPromise
    expect(fallbackRes?.status).toBe(503)
    expect(await fallbackRes?.text()).toContain('CipherSpan is offline')

    // Case 2: with precache -> cached /index.html
    storedCaches.set(
      'cipherspan-shell-dev-v1',
      new Map([['/index.html', new Response('<html>app shell</html>', { status: 200 })]]),
    )
    let shellPromise: Promise<Response> | undefined
    listeners.get('fetch')?.({
      request: {
        method: 'GET',
        url: 'https://cipherspan.app/duplicates',
        headers: new Headers(),
        mode: 'navigate',
      },
      respondWith: (p: Promise<Response>) => {
        shellPromise = p
      },
    })
    const shellRes = await shellPromise
    expect(shellRes?.status).toBe(200)
    expect(await shellRes?.text()).toBe('<html>app shell</html>')
  })
})
