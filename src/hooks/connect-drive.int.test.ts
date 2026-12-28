import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getDatabaseName, SIMILARITY_DATABASE_NAME } from '@/storage/database'
import { FakeApp, type FakeFolder, type FakePage } from '@/test/fake-app'
import { apiError, driveFile } from '@/test/fake-google'

const PICTURES: FakeFolder = {
  'beach.jpg': { seed: 1, width: 4000, height: 3000 },
  'beach copy.jpg': { seed: 1, width: 4000, height: 3000 },
  'beach small.webp': { seed: 1, width: 800, height: 600, format: 'webp', noise: 8 },
  'forest.jpg': { seed: 2, width: 4000, height: 3000 },
  'forest caption.png': { seed: 2, width: 1200, height: 900, format: 'png', bar: 0.08 },
  'notes.txt': 'not a picture',
}
const DRIVE_FILES = [driveFile('d1'), driveFile('d2')]

let app: FakeApp

beforeEach(() => {
  app = new FakeApp(PICTURES, DRIVE_FILES)
})
afterEach(() => app.close())

const SIMILAR = [
  ['beach copy.jpg', 'beach small.webp'],
  ['forest.jpg', 'forest caption.png'],
]
const EXACT = [['beach copy.jpg', 'beach.jpg']]

async function scanAsGuest() {
  const page = await app.openPage()
  page.owner.startAsGuest()
  await page.chooseAndCheckFolder()
  expect(page.similar().toSorted()).toEqual(SIMILAR)
  expect(page.exact()).toEqual(EXACT)
  return page
}

function expectLocalResults({ similar, exact, finder }: FakePage) {
  expect(finder.getState().status).toBe('completed')
  expect(similar().toSorted()).toEqual(SIMILAR)
  expect(exact()).toEqual(EXACT)
}

describe('a guest with local results connects Google Drive', () => {
  it('keeps the results after signing in, before any scan has finished', async () => {
    const page = await scanAsGuest()
    const before = page.finder.getState().result
    app.drive.intercept(() => new Promise(() => undefined))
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
    app.drive.intercept(() => apiError(403, 'insufficientPermissions'))
    await page.checkDrive()
    expect(page.driveScanner.getState().progress.status).toBe('failed')
    expectLocalResults(page)
  })

  it('keeps them if the scan is cancelled', async () => {
    const page = await scanAsGuest()
    app.drive.intercept(() => new Promise(() => undefined))
    void page.checkDrive()
    await vi.waitFor(() => expect(page.driveScanner.getState().progress.status).toBe('scanning'))
    page.driveScanner.cancel()
    expect(page.driveScanner.getState().progress.status).toBe('cancelled')
    expectLocalResults(page)
  })

  it('keeps them if the sign-in window is closed', async () => {
    const page = await scanAsGuest()
    app.answer = (config) => config.error_callback({ type: 'popup_closed' })
    await page.checkDrive()
    expect(page.owner.getOwnerId()).toMatch(/^guest:/)
    expectLocalResults(page)
  })

  it('finishes a check of pictures that is still running', async () => {
    const page = await app.openPage()
    page.owner.startAsGuest()
    let connecting: Promise<void> | null = null
    app.behave = () => {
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
    app.account = '2002'
    // The token has run out, so the next scan asks Google again, and another account answers.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * 3600 * 1000)
    await page.checkDrive()
    vi.restoreAllMocks()
    expect(page.owner.getOwner()).toBeNull()
    expect(page.finder.getState()).toMatchObject({ status: 'idle', result: null })
    expect(page.finder.getState().decisions.size).toBe(0)
    expect(page.driveScanner.getState().files).toEqual([])
    // The page is replaced, which also drops the scanned files.
    expect(app.replaced).toEqual(['/sign-in?switched'])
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
