import type { BrowserContext } from '@playwright/test'

/**
 * Lets the page talk only to the app itself. Everything else is refused and noted, and the test
 * fails for it, unless a fake such as `FakeGoogle` answers first.
 */
export class NetworkGuard {
  readonly #origin: string
  #unexpected: string[] = []

  constructor(baseURL: string) {
    this.#origin = new URL(baseURL).origin
  }

  /** Has to be installed before the fakes, because Playwright asks the latest route first. */
  async install(context: BrowserContext): Promise<void> {
    await context.route('**/*', async (route) => {
      const request = route.request()
      const { origin, pathname } = new URL(request.url())
      if (origin === this.#origin) return route.continue()
      // Without the query, which could hold something private.
      this.report(`${request.method()} ${origin}${pathname}`)
      return route.abort('blockedbyclient')
    })
    await context.routeWebSocket(/.*/, (socket) => {
      this.report(`WebSocket ${new URL(socket.url()).origin}`)
      return socket.close()
    })
  }

  report(request: string): void {
    this.#unexpected.push(request)
  }

  /** Hands over what was refused, for tests that expect it. The test then doesn't fail for it. */
  takeUnexpected(): readonly string[] {
    const found = this.#unexpected
    this.#unexpected = []
    return found
  }
}
