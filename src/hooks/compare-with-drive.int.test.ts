import { createHash } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FakeApp, type FakeFolder, type FakePage } from '@/test/fake-app'
import { apiError, driveFile } from '@/test/fake-google'
import { createSilentWorker } from '@/test/fake-worker'

const FOLDER: FakeFolder = {
  'report.pdf': 'the same report',
  'report (1).pdf': 'the same report',
  // As long as the report, but something else.
  'letter.pdf': 'another content',
  'film.mp4': 'a film that is only here, or maybe in Drive',
  'song.mp3': 'a song',
  'sea.jpg': { seed: 1, width: 4000, height: 3000 },
  'sea small.webp': { seed: 1, width: 800, height: 600, format: 'webp', noise: 8 },
}
const digest = (algorithm: string, content: unknown) =>
  createHash(algorithm).update(String(content)).digest('hex')

/** A file in Google Drive with the content of one in the folder. */
const copyOf = (name: string, changes: Record<string, unknown> = {}) =>
  driveFile(`drive-${name.replace(/\W/g, '-')}`, {
    name,
    size: String(String(FOLDER[name]).length),
    md5Checksum: digest('md5', FOLDER[name]),
    sha256Checksum: digest('sha256', FOLDER[name]),
    ...changes,
  })

let app: FakeApp
beforeEach(() => {
  app = new FakeApp(FOLDER, [])
})
afterEach(() => {
  vi.useRealTimers()
  app.close()
})

async function openAsGuest(): Promise<FakePage> {
  const page = await app.openPage()
  page.owner.startAsGuest()
  return page
}

async function connectAndScanDrive(page: FakePage): Promise<void> {
  await page.checkDrive()
  // The records of the account are read in the background after signing in.
  await page.cleanup.load()
}

const statusOf = (page: FakePage, name: string) =>
  page.scanner.getState().files.find((file) => file.name === name)?.hashStatus

function cross(page: FakePage) {
  const state = page.crossMatcher.getState()
  if (state.status !== 'completed') throw new Error(`The comparison is ${state.status}`)
  return {
    both: state.result.groups.both.map(({ files }) => files.map(({ name }) => name).toSorted()),
    open: state.result.unverified.map(({ file, reason }) => [file.name, reason]),
  }
}

const EXACT = [['report (1).pdf', 'report.pdf']]
const SIMILAR = [['sea.jpg', 'sea small.webp']]

describe('scanning a folder', () => {
  it('reads files of the same size and pictures, and says which it left out', async () => {
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    expect(await app.listRead()).toEqual([
      'letter.pdf',
      'report (1).pdf',
      'report.pdf',
      'sea small.webp',
      'sea.jpg',
    ])
    expect(statusOf(page, 'film.mp4')).toBe('unique-size')
    expect(statusOf(page, 'song.mp3')).toBe('unique-size')
    // The letter has the size of the reports, but it is not one of them.
    expect(page.exact()).toEqual(EXACT)
    expect(page.similar()).toEqual(SIMILAR)
  })

  it('finishes without reading anything if all sizes differ', async () => {
    app.setFolder({ a: '1', b: '22', c: '333' })
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    expect(app.hashingWorkers).toHaveLength(0)
    expect(page.exact()).toEqual([])
  })

  it('can be stopped while files are listed and while they are read', async () => {
    const page = await openAsGuest()
    const stopWatching = page.scanner.subscribe(() => {
      if (page.scanner.getState().progress.status === 'scanning') page.scanner.cancel()
    })
    const listing = page.chooseAndCheckFolder()
    await listing
    stopWatching()
    expect(page.scanner.getState().progress.status).toBe('cancelled')
    expect(app.hashingWorkers).toHaveLength(0)

    app.createHashingWorker = createSilentWorker
    const reading = page.chooseAndCheckFolder()
    await vi.waitFor(() => expect(page.hashing.getState().progress.status).toBe('hashing'))
    page.hashing.cancel()
    await reading
    expect(app.hashingWorkers.every(({ terminated }) => terminated)).toBe(true)
    expect(page.exact()).toBeNull()
    expect(statusOf(page, 'report.pdf')).toBe('cancelled')
    expect(statusOf(page, 'film.mp4')).toBe('unique-size')
  })
})

describe('comparing with Google Drive', () => {
  it('reads what a file in Drive could be a copy of, when the folder was scanned first', async () => {
    app.setDrive([copyOf('film.mp4'), copyOf('report.pdf'), driveFile('other', { size: '99999' })])
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await connectAndScanDrive(page)
    const before = (await app.listRead()).length
    await page.compareWithDrive()
    expect((await app.listRead()).length).toBe(before + 1)
    expect(statusOf(page, 'film.mp4')).toBe('hashed')
    // Still not needed: no file in Drive has its size.
    expect(statusOf(page, 'song.mp3')).toBe('unique-size')
    expect(cross(page).both.toSorted()).toEqual([
      ['film.mp4', 'film.mp4'],
      ['report (1).pdf', 'report.pdf', 'report.pdf'],
    ])
  })

  it('reads it with the folder when Drive was scanned first', async () => {
    app.setDrive([copyOf('film.mp4')])
    const page = await openAsGuest()
    await connectAndScanDrive(page)
    await page.chooseAndCheckFolder()
    expect(statusOf(page, 'film.mp4')).toBe('hashed')
    const before = (await app.listRead()).length
    await page.compareWithDrive()
    expect((await app.listRead()).length).toBe(before)
    expect(cross(page).both).toEqual([['film.mp4', 'film.mp4']])
  })

  it('matches by MD5 if Google gives nothing else, and does not trust the size alone', async () => {
    app.setDrive([
      copyOf('film.mp4', { sha256Checksum: undefined }),
      copyOf('song.mp3', { sha256Checksum: undefined, md5Checksum: 'c'.repeat(32) }),
    ])
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await connectAndScanDrive(page)
    await page.compareWithDrive()
    expect(cross(page).both).toEqual([['film.mp4', 'film.mp4']])
  })

  it('lists a possible match as open if Google gives no checksum', async () => {
    app.setDrive([copyOf('film.mp4', { sha256Checksum: undefined, md5Checksum: undefined })])
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await connectAndScanDrive(page)
    await page.compareWithDrive()
    expect(cross(page)).toEqual({ both: [], open: [['film.mp4', 'no-checksum']] })
  })

  it('reads what is known of a Drive scan that failed half-way', async () => {
    app.setDrive([copyOf('film.mp4')])
    let pages = 0
    app.drive.intercept((url) => {
      if (!url.pathname.endsWith('/files')) return null
      pages += 1
      if (pages > 1) return apiError(403, 'insufficientPermissions')
      return new Response(JSON.stringify({ files: [copyOf('film.mp4')], nextPageToken: 'page-1' }))
    })
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await connectAndScanDrive(page)
    expect(page.driveScanner.getState().progress.status).toBe('failed')
    await page.compareWithDrive()
    expect(cross(page).both).toEqual([['film.mp4', 'film.mp4']])
  })

  it('keeps exact results, similar pictures and the choices of the user', async () => {
    app.setDrive([copyOf('film.mp4')])
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await connectAndScanDrive(page)
    // Plans are read and written in the background.
    await vi.waitFor(() => expect(page.staging.getState().session).not.toBeNull())
    const [group] = page.staging.getState().session?.groups ?? []
    const [set] = page.finder.getState().result?.sets ?? []
    if (!group?.files[0] || !set?.matches[0]) throw new Error('Nothing was found')
    page.staging.retain(group.id, group.files[0].id)
    // Nothing can be staged before the plans for Google Drive are read too.
    await vi.waitFor(() => expect(page.staging.stage(group.id)).toBe(true))
    page.finder.decide(set.main, set.matches[0].item, 'keep-both')
    const read = () => ({
      groups: structuredClone(
        page.staging.getState().session?.groups.map(({ id, files }) => [id, files]),
      ),
      staging: structuredClone(page.staging.getState().session?.decisions),
      pairs: [...page.finder.getState().decisions],
      similar: page.finder.getState().result,
      exact: page.exact(),
    })
    const plan = page.staging.getState().session
    const before = read()
    expect(before.staging?.[group.id]?.intent).toBe('staged')

    await page.compareWithDrive()
    expect(statusOf(page, 'film.mp4')).toBe('hashed')
    await vi.waitFor(() => expect(page.staging.getState().session).not.toBe(plan))
    const after = read()
    expect(after).toEqual(before)
    expect(after.similar).toBe(before.similar)
  })

  it('shows what was not read after a stop, and reads it the next time', async () => {
    app.setDrive([copyOf('film.mp4')])
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await connectAndScanDrive(page)
    const { createHashingWorker } = app
    app.createHashingWorker = createSilentWorker
    const comparing = page.compareWithDrive()
    await vi.waitFor(() => expect(page.deferredReading.getState().progress.status).toBe('hashing'))
    page.deferredReading.cancel()
    await comparing
    expect(cross(page)).toEqual({ both: [], open: [['film.mp4', 'not-hashed']] })
    expect(page.exact()).toEqual(EXACT)
    expect(page.similar()).toEqual(SIMILAR)
    // The check of the folder itself is not affected.
    expect(statusOf(page, 'film.mp4')).toBe('unique-size')
    expect(page.hashing.getState().progress.status).toBe('completed')

    app.createHashingWorker = createHashingWorker
    await page.compareWithDrive()
    expect(cross(page)).toEqual({ both: [['film.mp4', 'film.mp4']], open: [] })
  })

  it('says so if a possible copy cannot be read', async () => {
    app.setDrive([copyOf('film.mp4')])
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await connectAndScanDrive(page)
    app.disk.before = (operation, path) => {
      if (operation === 'open' && path === 'film.mp4') throw new DOMException('', 'NotFoundError')
    }
    await page.compareWithDrive()
    expect(cross(page)).toEqual({ both: [], open: [['film.mp4', 'hash-failed']] })
    expect(page.exact()).toEqual(EXACT)
  })

  it('does not put files that were only sized into a cleanup', async () => {
    const page = await openAsGuest()
    await page.chooseAndCheckFolder()
    await vi.waitFor(() => expect(page.staging.getState().session).not.toBeNull())
    const names = page.staging
      .getState()
      .session?.groups.flatMap(({ files }) => files.map(({ name }) => name))
    expect(names?.toSorted()).toEqual(['report (1).pdf', 'report.pdf'])
  })
})
