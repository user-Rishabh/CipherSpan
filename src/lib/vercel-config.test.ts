import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import viteConfig from '../../vite.config'

interface VercelConfig {
  rewrites: Array<{ source: string; destination: string }>
  headers: Array<{
    source: string
    headers: Array<{ key: string; value: string }>
  }>
}

function readVercelConfig(): VercelConfig {
  const raw = readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')
  return JSON.parse(raw) as VercelConfig
}

describe('vercel.json and vite.config.ts security hardening', () => {
  it('configures SPA fallback routing to /index.html', () => {
    const config = readVercelConfig()
    expect(config.rewrites).toContainEqual({ source: '/(.*)', destination: '/index.html' })
  })

  it('sets all required HTTP security headers and strict CSP in vercel.json', () => {
    const config = readVercelConfig()
    const rule = config.headers.find(({ source }) => source === '/(.*)')
    expect(rule).toBeDefined()
    const byKey = new Map(rule?.headers.map(({ key, value }) => [key, value]))

    expect(byKey.get('X-Content-Type-Options')).toBe('nosniff')
    expect(byKey.get('X-Frame-Options')).toBe('DENY')
    expect(byKey.get('Referrer-Policy')).toBe('no-referrer')
    expect(byKey.get('Cross-Origin-Opener-Policy')).toBe('same-origin-allow-popups')
    expect(byKey.get('Permissions-Policy')).toContain('camera=()')
    expect(byKey.get('Strict-Transport-Security')).toContain('max-age=63072000')

    const csp = byKey.get('Content-Security-Policy') ?? ''
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval' https://accounts.google.com/gsi/client")
    expect(csp).toContain("img-src 'self' blob: data:")
    expect(csp).toContain("worker-src 'self' blob:")
    expect(csp).toContain("connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/")
    expect(csp).toContain('frame-src https://accounts.google.com/gsi/')
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain("'unsafe-eval'")
  })

  it('disables production sourcemaps and mirrors vercel.json headers in Vite preview', () => {
    expect(viteConfig.build?.sourcemap).toBe(false)

    const vercelHeaders = Object.fromEntries(
      (readVercelConfig().headers.find(({ source }) => source === '/(.*)')?.headers ?? []).map(
        ({ key, value }) => [key, value],
      ),
    )
    expect(viteConfig.preview?.headers).toEqual(vercelHeaders)
  })
})
