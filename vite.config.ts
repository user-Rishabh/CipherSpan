import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'

/** Tests that run several of the app's services together. */
const INTEGRATION_TESTS = 'src/**/*.int.test.ts'

/** Mirrors Vercel's production security headers so `vite preview` and E2E exercise the same policy. */
function readPreviewHeaders(): Record<string, string> {
  const raw = readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')
  const parsed = JSON.parse(raw) as {
    headers?: Array<{ source?: string; headers?: Array<{ key: string; value: string }> }>
  }
  const entries = parsed.headers?.find(({ source }) => source === '/(.*)')?.headers ?? []
  return Object.fromEntries(entries.map(({ key, value }) => [key, value]))
}

function collectDistFiles(dir: string, base = ''): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      files.push(...collectDistFiles(join(dir, entry.name), rel))
    } else if (entry.isFile()) {
      files.push(`/${rel}`)
    }
  }
  return files
}

/** Stamps `dist/sw.js` with a content-hashed cache version and the built app-shell asset list. */
function pwaServiceWorkerPlugin(): Plugin {
  return {
    name: 'cipherspan-pwa-sw',
    apply: 'build',
    closeBundle() {
      const distDir = fileURLToPath(new URL('./dist', import.meta.url))
      const indexPath = join(distDir, 'index.html')
      const swPath = join(distDir, 'sw.js')
      // Worker sub-builds also invoke closeBundle before the main app and public/ assets exist.
      if (!existsSync(indexPath) || !existsSync(swPath)) return
      const swSource = readFileSync(swPath, 'utf8')
      const assets = collectDistFiles(distDir)
        .filter((file) => file !== '/sw.js' && !file.endsWith('.map'))
        .sort()
      const precacheUrls = ['/', ...assets]
      const version = createHash('sha256')
        .update(precacheUrls.join('\n'))
        .update(readFileSync(indexPath))
        .digest('hex')
        .slice(0, 12)
      const stamped = swSource
        .replace("const CACHE_VERSION = 'dev-v1'", `const CACHE_VERSION = '${version}'`)
        .replace(/const PRECACHE_URLS = \[[\s\S]*?\]/, `const PRECACHE_URLS = ${JSON.stringify(precacheUrls)}`)
      writeFileSync(swPath, stamped, 'utf8')
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pwaServiceWorkerPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    sourcemap: false,
  },
  preview: {
    headers: readPreviewHeaders(),
  },
  test: {
    // Limit worker oversubscription so isolated test files do not starve CPU/transforms under load.
    maxWorkers: 2,
    // Every test file belongs to exactly one project, so `npm test` always runs all of them.
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['src/**/*.test.ts'], exclude: [INTEGRATION_TESTS] },
      },
      {
        extends: true,
        // Integration tests reset and re-import the full app module graph with fake-indexeddb and workers.
        test: { name: 'integration', include: [INTEGRATION_TESTS], testTimeout: 15_000 },
      },
    ],
  },
})
