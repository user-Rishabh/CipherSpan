import { test as base, expect } from '@playwright/test'

import { App } from './app.ts'
import { FakeGoogle } from './fake-google.ts'
import { NetworkGuard } from './network-guard.ts'
import { TestFolder } from './test-folder.ts'

interface Options {
  /** Shows the welcome window of a first visit, which would otherwise cover every page. */
  isFirstVisit: boolean
}

interface Fixtures {
  network: NetworkGuard
  google: FakeGoogle
  folder: TestFolder
  app: App
  /** Problems that the page itself reports. The test fails for them. */
  pageErrors: string[]
}

/**
 * Use this instead of the `test` of Playwright. Every test gets a new browser session with empty
 * storage, a guarded network, a fake Google and a folder of its own.
 */
export const test = base.extend<Options & Fixtures>({
  isFirstVisit: [false, { option: true }],

  context: async ({ context, isFirstVisit }, provide) => {
    if (!isFirstVisit) {
      await context.addInitScript(() => {
        // The empty page of a new tab has no storage.
        if (location.protocol !== 'about:') localStorage.setItem('cipherspan-welcome-seen', '1')
      })
    }
    await provide(context)
  },

  network: [
    async ({ context, baseURL }, provide) => {
      const guard = new NetworkGuard(baseURL ?? '')
      await guard.install(context)
      await provide(guard)
      expect(guard.takeUnexpected(), 'Requests that no test may send').toEqual([])
    },
    { auto: true },
  ],

  google: [
    async ({ context, network }, provide) => {
      const google = new FakeGoogle(network)
      await google.install(context)
      await provide(google)
    },
    { auto: true },
  ],

  folder: [
    async ({ page }, provide) => {
      const folder = new TestFolder(page)
      await folder.install()
      await provide(folder)
    },
    { auto: true },
  ],

  app: async ({ page, folder }, provide) => {
    await provide(new App(page, folder.name))
  },

  pageErrors: [
    async ({ context }, provide) => {
      const errors: string[] = []
      context.on('weberror', (error) => errors.push(String(error.error())))
      await provide(errors)
      expect(errors, 'Errors in the page').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
