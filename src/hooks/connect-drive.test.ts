import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TokenClientConfig } from '@/adapters/google-drive/google-identity'
import { getDatabaseName, SIMILARITY_DATABASE_NAME } from '@/storage/database'
import { FakeDisk } from '@/test/fake-disk'
import {
  apiError,
  createFakeDrive,
  createFakeIdentity,
  driveFile,
  json,
  tokenResponse,
} from '@/test/fake-google'
import { encodePicture, trackImageWorkers, type FakePicture } from '@/test/fake-images'
import { createHashingWorker } from '@/test/fake-worker'

/*
 * Runs the app's own services together, wired as in the app. Only the edges are replaced: the
 * folder, the workers' threads, Google, and the browser's storage.
 */

const PICTURES: Record<string, FakePicture | string> = {
  'beach.jpg': { seed: 1, width: 4000, height: 3000 },
  'beach copy.jpg': { seed: 1, width: 4000, height: 3000 },
  'beach small.webp': { seed: 1, width: 800, height: 600, format: 'webp', noise: 8 },
  'forest.jpg': { seed: 2, width: 4000, height: 3000 },
  'forest caption.png': { seed: 2, width: 1200, height: 900, format: 'png', bar: 0.08 },
  'notes.txt': 'not a picture',
}
const DRIVE_FILES = [driveFile('d1'), driveFile('d2')]

/** Answers of Google's sign-in window. */
let answer: (config: TokenClientConfig) => void
let account: string
let drive: ReturnType<typeof createFakeDrive>
let replaced: string[]
/** What image workers do with a task. */
let behave: Parameters<typeof trackImageWorkers>[0]
let close: (() => void) | null = null

function pickFolder(files = PICTURES) {
  const disk = new FakeDisk(
    Object.fromEntries(
      Object.entries(files).map(([name, content]) => [
        name,
        typeof content === 'string' ? content : encodePicture(content),
      ]),
    ),
  )
  return {
    ...disk.root(),
    values: async function* () {
      for (const path of disk.paths()) yield disk.fileHandle(path)
    },
  }
}

beforeEach(() => {
  account = '1001'
  answer = (config) => config.callback(tokenResponse())
  drive = createFakeDrive([DRIVE_FILES])
  replaced = []
  behave = undefined
  const tab = new Map<string, string>()
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123-test.apps.googleusercontent.com')
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => tab.get(key) ?? null,
    setItem: (key: string, value: string) => tab.set(key, value),
    removeItem: (key: string) => tab.delete(key),
  })
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).includes('/about')
      ? Promise.resolve(json({ user: { permissionId: account, emailAddress: `${account}@x.com` } }))
      : drive.fetcher(input, init),
  )
  vi.stubGlobal(
    'Worker',
    // A constructor may return another object, which stands in for the thread.
    function Worker(url: URL) {
      return String(url).includes('hashing')
        ? createHashingWorker()
        : trackImageWorkers((task, index) => behave?.(task, index) ?? 'work').createWorker()
    },
  )
  const identity = createFakeIdentity((config) => answer(config))
  vi.stubGlobal('window', {
    addEventListener: () => undefined,
    isSecureContext: true,
    showDirectoryPicker: async () => pickFolder(),
    location: { replace: (address: string) => replaced.push(address) },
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
})

afterEach(() => {
  close?.()
  close = null
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/** Loads everything as a freshly opened page does. */
async function openPage() {
  vi.resetModules()
  const owner = await import('@/lib/owner')
  const { signOut } = await import('@/hooks/account')
  const { finder } = await import('@/hooks/use-similar-images')
  const { detector } = await import('@/hooks/use-duplicate-detection')
  const { scanner } = await import('@/hooks/use-local-scanner')
  const { driveScanner } = await import('@/hooks/use-google-drive')
  const { driveDetector, checkDrive } = await import('@/hooks/use-drive-duplicates')
  const { chooseAndCheckFolder, checkFolderAgain } = await import('@/hooks/use-find-duplicates')
  close = () => {
    driveScanner.cancel()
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
    ...{ owner, signOut, finder, scanner, driveScanner, driveDetector },
    ...{ checkDrive, chooseAndCheckFolder, checkFolderAgain, similar, exact },
  }
}

const SIMILAR = [
  ['beach copy.jpg', 'beach small.webp'],
  ['forest.jpg', 'forest caption.png'],
]
const EXACT = [['beach copy.jpg', 'beach.jpg']]

async function scanAsGuest() {
  const page = await openPage()
  page.owner.startAsGuest()
  await page.chooseAndCheckFolder()
  expect(page.similar().toSorted()).toEqual(SIMILAR)
  expect(page.exact()).toEqual(EXACT)
  return page
}

function expectLocalResults({ similar, exact, finder }: Awaited<ReturnType<typeof openPage>>) {
  expect(finder.getState().status).toBe('completed')
  expect(similar().toSorted()).toEqual(SIMILAR)
  expect(exact()).toEqual(EXACT)
}

describe('a guest with local results connects Google Drive', () => {
  it('keeps the results after signing in, before any scan has finished', async () => {
    const page = await scanAsGuest()
    const before = page.finder.getState().result
    drive.intercept(() => new Promise(() => undefined))
    void page.checkDrive()
    await vi.waitFor(() => expect(page.driveScanner.getState().progress.status).toBe('scanning'))
    expect(page.owner.getOwnerId()).toBe('google:1001')
    expect(page.finder.getState().result).toBe(before)
    expectLocalResults(page)
  })

  it('has both after a successful scan', async () => {
    const page = await scanAsGuest()
    await page.checkDrive()
    const state = page.driveDetector.getState()
    expect(state.status === 'completed' && state.result.groups).toHaveLength(1)
    expectLocalResults(page)
  })

  it('keeps them if the scan fails', async () => {
    const page = await scanAsGuest()
    drive.intercept(() => apiError(403, 'insufficientPermissions'))
    await page.checkDrive()
    expect(page.driveScanner.getState().progress.status).toBe('failed')
    expectLocalResults(page)
  })

  it('keeps them if the scan is cancelled', async () => {
    const page = await scanAsGuest()
    drive.intercept(() => new Promise(() => undefined))
    void page.checkDrive()
    await vi.waitFor(() => expect(page.driveScanner.getState().progress.status).toBe('scanning'))
    page.driveScanner.cancel()
    expect(page.driveScanner.getState().progress.status).toBe('cancelled')
    expectLocalResults(page)
  })

  it('keeps them if the sign-in window is closed', async () => {
    const page = await scanAsGuest()
    answer = (config) => config.error_callback({ type: 'popup_closed' })
    await page.checkDrive()
    expect(page.owner.getOwnerId()).toMatch(/^guest:/)
    expectLocalResults(page)
  })

  it('finishes a check of pictures that is still running', async () => {
    const page = await openPage()
    page.owner.startAsGuest()
    let connecting: Promise<void> | null = null
    behave = () => {
      if (page.finder.getState().status === 'running') connecting ??= page.checkDrive()
      return 'work'
    }
    await page.chooseAndCheckFolder()
    expect(connecting).not.toBeNull()
    await connecting
    expect(page.owner.getOwnerId()).toBe('google:1001')
    expectLocalResults(page)
  })

  it('keeps what the guest decided, also in the storage of the account', async () => {
    const page = await scanAsGuest()
    const [set] = page.finder.getState().result?.sets ?? []
    if (!set?.matches[0]) throw new Error('Nothing was found')
    page.finder.decide(set.main, set.matches[0].item, 'keep-both')
    await page.checkDrive()
    expect([...page.finder.getState().decisions.values()]).toEqual(['keep-both'])
    await vi.waitFor(async () => {
      const names = (await indexedDB.databases()).map(({ name }) => name)
      expect(names).toContain(getDatabaseName(SIMILARITY_DATABASE_NAME, 'google:1001'))
      expect(names.filter((name) => name?.includes('guest:'))).toEqual([])
    })
  })
})

describe('results of somebody else', () => {
  it('are gone when another account signs in', async () => {
    const page = await scanAsGuest()
    await page.checkDrive()
    const [set] = page.finder.getState().result?.sets ?? []
    if (set?.matches[0]) page.finder.decide(set.main, set.matches[0].item, 'keep-both')
    account = '2002'
    // The token has run out, so the next scan asks Google again, and another account answers.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * 3600 * 1000)
    await page.checkDrive()
    vi.restoreAllMocks()
    expect(page.owner.getOwner()).toBeNull()
    expect(page.finder.getState()).toMatchObject({ status: 'idle', result: null })
    expect(page.finder.getState().decisions.size).toBe(0)
    expect(page.driveScanner.getState().files).toEqual([])
    // The page is replaced, which also drops the scanned files.
    expect(replaced).toEqual(['/sign-in?switched'])
  })

  it('are gone after signing out, and for the next guest', async () => {
    const page = await scanAsGuest()
    page.signOut()
    expect(page.finder.getState()).toMatchObject({ status: 'idle', result: null })
    page.owner.startAsGuest()
    expect(page.finder.getState().result).toBeNull()
  })
})

describe('repeated scans', () => {
  it('replace the results of the same folder, and list nothing twice', async () => {
    const page = await scanAsGuest()
    await page.checkDrive()
    const first = page.finder.getState().result
    await page.checkFolderAgain()
    expect(page.finder.getState().result).not.toBe(first)
    expectLocalResults(page)
    await page.checkDrive()
    await page.checkDrive()
    expectLocalResults(page)
    const state = page.driveDetector.getState()
    expect(state.status === 'completed' && state.result.groups).toHaveLength(1)
  })
})
