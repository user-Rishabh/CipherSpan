import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { vi } from 'vitest'

import type { TokenClientConfig } from '@/adapters/google-drive/google-identity'
import { FakeDisk } from '@/test/fake-disk'
import { createFakeDrive, createFakeIdentity, json, tokenResponse } from '@/test/fake-google'
import { encodePicture, trackImageWorkers, type FakePicture } from '@/test/fake-images'
import { createHashingWorker, type FakeWorker } from '@/test/fake-worker'

export type FakeFolder = Record<string, FakePicture | string>

/**
 * Runs the app's own services together, wired as in the app. Only the edges are replaced: the
 * folder, the threads of the workers, Google, and the browser's storage. Tests change the edges.
 */
export class FakeApp {
  /** Answers of Google's sign-in window. */
  answer = (config: TokenClientConfig) => config.callback(tokenResponse())
  account = '1001'
  drive: ReturnType<typeof createFakeDrive>
  disk = new FakeDisk({})
  readonly replaced: string[] = []
  /** What image workers do with a task. */
  behave: Parameters<typeof trackImageWorkers>[0]
  createHashingWorker: () => FakeWorker = createHashingWorker
  readonly hashingWorkers: FakeWorker[] = []
  #close: (() => void) | null = null

  constructor(files: FakeFolder, driveFiles: readonly unknown[]) {
    this.setFolder(files)
    this.drive = createFakeDrive([driveFiles])
    const tab = new Map<string, string>()
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123-test.apps.googleusercontent.com')
    vi.stubGlobal('indexedDB', new IDBFactory())
    vi.stubGlobal('IDBKeyRange', IDBKeyRange)
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => tab.get(key) ?? null,
      setItem: (key: string, value: string) => tab.set(key, value),
      removeItem: (key: string) => tab.delete(key),
    })
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).includes('/about')) return this.drive.fetcher(input, init)
      const user = { permissionId: this.account, emailAddress: `${this.account}@x.com` }
      return Promise.resolve(json({ user }))
    })
    const openHashingWorker = () => {
      const worker = this.createHashingWorker()
      this.hashingWorkers.push(worker)
      return worker
    }
    const openImageWorker = () =>
      trackImageWorkers((task, index) => this.behave?.(task, index) ?? 'work').createWorker()
    vi.stubGlobal(
      'Worker',
      // A constructor may return another object, which stands in for the thread.
      function Worker(url: URL) {
        return String(url).includes('hashing') ? openHashingWorker() : openImageWorker()
      },
    )
    const identity = createFakeIdentity((config) => this.answer(config))
    vi.stubGlobal('window', {
      addEventListener: () => undefined,
      isSecureContext: true,
      showDirectoryPicker: async () => this.#pickFolder(),
      location: { replace: (address: string) => this.replaced.push(address) },
    })
    vi.stubGlobal('document', {
      createElement: () => ({ remove: () => undefined }),
      head: {
        append: (script: { onload: () => void }) =>
          void identity.load().then((oauth2) => {
            Object.assign(window, { google: { accounts: { oauth2 } } })
            script.onload()
          }),
      },
    })
  }

  setFolder(files: FakeFolder): void {
    this.disk = new FakeDisk(
      Object.fromEntries(
        Object.entries(files).map(([name, content]) => [
          name,
          typeof content === 'string' ? content : encodePicture(content),
        ]),
      ),
    )
  }

  setDrive(files: readonly unknown[]): void {
    this.drive = createFakeDrive([files])
  }

  /** Names of the files whose contents were read by the hashing workers, in order. */
  async listRead(): Promise<string[]> {
    return this.hashingWorkers
      .flatMap(({ requests }) => requests)
      .map(({ blob }) => (blob as File).name)
      .toSorted()
  }

  #pickFolder() {
    const { disk } = this
    return {
      ...disk.root(),
      values: async function* () {
        for (const path of disk.paths()) yield disk.fileHandle(path)
      },
    }
  }

  /** Loads everything as a freshly opened page does. */
  async openPage() {
    vi.resetModules()
    const owner = await import('@/lib/owner')
    const { signOut } = await import('@/hooks/account')
    const { finder } = await import('@/hooks/use-similar-images')
    const { detector } = await import('@/hooks/use-duplicate-detection')
    const { scanner } = await import('@/hooks/use-local-scanner')
    const { hashing } = await import('@/hooks/use-hashing')
    const { driveScanner } = await import('@/hooks/use-google-drive')
    const { driveDetector, checkDrive } = await import('@/hooks/use-drive-duplicates')
    const { crossMatcher } = await import('@/hooks/cross-matcher')
    const { compareWithDrive, deferredReading } = await import('@/hooks/compare-with-drive')
    const { staging } = await import('@/hooks/use-staging')
    const { cleanup } = await import('@/hooks/use-cleanup')
    const { chooseAndCheckFolder, checkFolderAgain, findDuplicates } =
      await import('@/hooks/use-find-duplicates')
    this.#close = () => {
      driveScanner.cancel()
      hashing.cancel()
      deferredReading.cancel()
      finder.forget()
    }
    const similar = () =>
      (finder.getState().result?.sets ?? []).map(({ main, matches }) =>
        [main, ...matches.map(({ item }) => item)].map(({ files }) => files[0].name),
      )
    const exact = () => {
      const state = detector.getState()
      return state.status === 'completed'
        ? state.result.groups.map(({ files }) => files.map(({ name }) => name))
        : null
    }
    return {
      ...{ owner, signOut, finder, detector, scanner, hashing, driveScanner, driveDetector },
      ...{ crossMatcher, compareWithDrive, deferredReading, staging, cleanup },
      ...{ checkDrive, chooseAndCheckFolder, checkFolderAgain, findDuplicates, similar, exact },
    }
  }

  close(): void {
    this.#close?.()
    this.#close = null
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  }
}

export type FakePage = Awaited<ReturnType<FakeApp['openPage']>>
