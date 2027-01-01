const CACHE_VERSION = 'dev-v1'
const CACHE_NAME = 'cipherspan-shell-' + CACHE_VERSION
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
]

const STATIC_PREFIXES = ['/assets/', '/icons/']
const STATIC_EXACT = new Set(['/manifest.webmanifest', '/favicon.svg'])

function isStaticAsset(pathname) {
  return (
    STATIC_EXACT.has(pathname) || STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  )
}

function isCacheableResponse(response) {
  if (!response || !response.ok || response.type !== 'basic') return false
  const cacheControl = response.headers.get('cache-control') || ''
  return !cacheControl.toLowerCase().includes('no-store')
}

function offlineFallbackResponse() {
  return new Response(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CipherSpan — Offline</title><style>body{font-family:system-ui,sans-serif;background:#F7F5EF;color:#242923;display:grid;place-items:center;min-height:100svh;margin:0;padding:1.5rem}main{max-width:26rem;background:#fff;border:1px solid #E8E6DE;border-radius:12px;padding:1.75rem;box-shadow:0 4px 12px rgba(36,41,35,.06)}h1{font-size:1.125rem;margin:0 0 .5rem}p{font-size:.9375rem;line-height:1.5;color:#5E645A;margin:0}</style></head><body><main><h1>CipherSpan is offline</h1><p>Reconnect to the internet to load the application shell or connect to Google Drive.</p></main></body></html>',
    {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    },
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('cipherspan-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  if (request.headers.has('authorization')) return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname === '/sw.js') return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME)
        return (
          (await cache.match('/index.html')) ||
          (await cache.match('/')) ||
          offlineFallbackResponse()
        )
      }),
    )
    return
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached
        try {
          const response = await fetch(request)
          if (isCacheableResponse(response)) {
            await cache.put(request, response.clone())
          }
          return response
        } catch {
          return Response.error()
        }
      }),
    )
  }
})
