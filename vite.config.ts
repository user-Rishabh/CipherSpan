import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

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

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
