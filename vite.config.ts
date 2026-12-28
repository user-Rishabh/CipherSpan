import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/** Tests that run several of the app's services together. */
const INTEGRATION_TESTS = 'src/**/*.int.test.ts'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // Every test file belongs to exactly one project, so `npm test` always runs all of them.
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['src/**/*.test.ts'], exclude: [INTEGRATION_TESTS] },
      },
      {
        extends: true,
        test: { name: 'integration', include: [INTEGRATION_TESTS] },
      },
    ],
  },
})
