import { readdirSync, readFileSync } from 'node:fs'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { openLocalFile } from '@/adapters/local/open-file'
import { SimilarImageFinder } from '@/core/similarity/similar-image-finder'
import { ImageWorkerPool } from '@/core/similarity/image-worker-pool'
import { describePair, getPercent, listPairs, withoutDeletedFiles } from '@/lib/similar-list'
import { Database, SIMILARITY_DATABASE_NAME, STORES } from '@/storage/database'
import { IndexedDbSimilarityStore } from '@/storage/indexed-db-similarity-store'
import { moveRecords } from '@/storage/ownership'
import { FakeDisk } from '@/test/fake-disk'
import { encodePicture, trackImageWorkers, type FakePicture } from '@/test/fake-images'
import type { FileNode } from '@/types'

let factory: IDBFactory
let ownerId: string | null

beforeEach(() => {
  factory = new IDBFactory()
  ownerId = 'google:1001'
})

const flush = () => new Promise((resolve) => setTimeout(resolve, 30))

/** Scanned and checked files. Equal contents get equal hashes, as in the app. */
function scan(disk: FakeDisk): readonly FileNode[] {
  return disk.paths().map((path) => {
    const { content = '', modified = 0 } = disk.files.get(path) ?? {}
    const name = path.split('/').at(-1) ?? path
    return {
      id: `s1:${path}`,
      scanId: 's1',
      sourceId: 'local',
      name,
      relativePath: path,
      extension: name.split('.').at(-1)?.toLowerCase() ?? null,
      sizeBytes: new Blob([content]).size,
      mimeType: null,
      createdAt: null,
      modifiedAt: new Date(modified).toISOString(),
      hashStatus: 'hashed',
      hashes: { md5: '', sha256: `hash of ${content}` },
      hashFailure: null,
      origin: { kind: 'local', handle: disk.fileHandle(path) },
    }
  })
}

const pictures = (list: Record<string, FakePicture | string>) =>
  new FakeDisk(
    Object.fromEntries(
      Object.entries(list).map(([path, picture]) => [
        path,
        typeof picture === 'string' ? picture : encodePicture(picture),
      ]),
    ),
  )

function open(behave?: Parameters<typeof trackImageWorkers>[0]) {
  const tracked = trackImageWorkers(behave)
  const store = new IndexedDbSimilarityStore(
    new Database(
      () => factory,
      SIMILARITY_DATABASE_NAME,
      () => ownerId,
    ),
  )
  const finder = new SimilarImageFinder({
    createWorker: tracked.createWorker,
    openFile: openLocalFile,
    store,
    concurrency: 2,
  })
  const tasks = () => tracked.workers.flatMap(({ received }) => received)
  return { ...tracked, finder, store, tasks }
}

const HOLIDAY = {
  'Photos/beach.jpg': { seed: 1, width: 4000, height: 3000 },
  'Copies/beach.jpg': { seed: 1, width: 4000, height: 3000 },
  'Phone/beach-small.webp': { seed: 1, width: 800, height: 600, format: 'webp', noise: 8 },
  'Phone/beach-caption.png': { seed: 1, width: 1200, height: 900, format: 'png', bar: 0.08 },
  'Photos/forest.jpg': { seed: 2, width: 4000, height: 3000 },
  'notes.txt': 'not a picture',
} satisfies Record<string, FakePicture | string>

async function run(list: Record<string, FakePicture | string>) {
  const app = open()
  const files = scan(pictures(list))
  await app.finder.find('s1', files)
  const { status, result } = app.finder.getState()
  if (!result) throw new Error(`The check ended as ${status}`)
  return { ...app, files, result }
}

describe('SimilarImageFinder', () => {
  it('puts pictures that look alike in a set, with the largest first', async () => {
    const { result } = await run(HOLIDAY)
    expect(result.sets).toHaveLength(1)
    const [set] = result.sets
    expect(set?.main.files.map(({ relativePath }) => relativePath)).toEqual([
      'Copies/beach.jpg',
      'Photos/beach.jpg',
    ])
    expect(set?.matches.map(({ item }) => item.files[0].name)).toEqual([
      'beach-caption.png',
      'beach-small.webp',
    ])
    expect(result.imagesCompared).toBe(4)
    expect(result.unverified).toEqual([])
    expect(result.skipped).toEqual([])
  })

  it('never lists exact copies as similar', async () => {
    const { result, tasks } = await run({
      'a.jpg': { seed: 1 },
      'b.jpg': { seed: 1 },
      'other name.jpeg': { seed: 1 },
    })
    expect(result.sets).toEqual([])
    expect(result.imagesCompared).toBe(1)
    // Identical contents are opened once.
    expect(tasks().filter((task) => task === 'read')).toHaveLength(1)
  })

  it('compares every picture of a set with the main one, so there are no chains', async () => {
    const { result } = await run(HOLIDAY)
    for (const { main, matches } of result.sets) {
      for (const { item, comparison } of matches) {
        expect(item).not.toBe(main)
        expect(comparison.likeness).toBeGreaterThanOrEqual(0.8)
      }
    }
  })

  it('says why a picture was left out, and goes on with the others', async () => {
    const { result } = await run({
      'broken.jpg': 'these are not the bytes of a picture',
      'cat.gif': { seed: 1 },
      'photo.heic': { seed: 1 },
      'huge.png': { seed: 1, problem: 'too-large' },
      'moving.webp': { seed: 1, problem: 'animated' },
      'white.png': { seed: 1, isPlain: true },
      'good.jpg': { seed: 1 },
      'good-small.jpg': { seed: 1, width: 400, height: 300 },
    })
    expect(
      Object.fromEntries(result.skipped.map(({ file, problem }) => [file.name, problem])),
    ).toEqual({
      'broken.jpg': 'damaged',
      'cat.gif': 'unsupported-format',
      'photo.heic': 'unsupported-format',
      'huge.png': 'too-large',
      'moving.webp': 'animated',
      'white.png': 'too-plain',
    })
    expect(result.sets).toHaveLength(1)
  })

  it('leaves out files that changed or disappeared since the scan', async () => {
    const { finder } = open()
    const disk = pictures({ 'a.jpg': { seed: 1 }, 'b.jpg': { seed: 2 }, 'c.jpg': { seed: 3 } })
    const files = scan(disk)
    disk.write('a.jpg', encodePicture({ seed: 9, note: 'edited' }))
    disk.files.delete('b.jpg')
    await finder.find('s1', files)
    const { skipped, imagesCompared } = finder.getState().result ?? {}
    expect(skipped?.map(({ file, problem }) => [file.name, problem]).sort()).toEqual([
      ['a.jpg', 'changed'],
      ['b.jpg', 'not-found'],
    ])
    expect(imagesCompared).toBe(1)
  })

  it('changes no file', async () => {
    const disk = pictures(HOLIDAY)
    const before = JSON.stringify([...disk.files])
    const { finder } = open()
    await finder.find('s1', scan(disk))
    expect(disk.log).toEqual([])
    expect(JSON.stringify([...disk.files])).toBe(before)
  })

  it('stops at once when asked to, and ends its workers', async () => {
    const { finder, workers } = open()
    const running = finder.find('s1', scan(pictures(HOLIDAY)))
    await vi.waitFor(() => expect(workers.some(({ received }) => received.length > 0)).toBe(true))
    finder.cancel()
    await running
    expect(finder.getState()).toMatchObject({ status: 'cancelled', result: null })
    expect(workers.every(({ terminated }) => terminated)).toBe(true)
    await finder.find('s1', scan(pictures(HOLIDAY)))
    expect(finder.getState().status).toBe('completed')
  })

  it('loses only one picture when a worker breaks down', async () => {
    let crashes = 0
    const { finder, workers } = open((task) => {
      if (task !== 'read' || crashes > 0) return 'work'
      crashes += 1
      return 'crash'
    })
    await finder.find('s1', scan(pictures(HOLIDAY)))
    const { result, status } = finder.getState()
    expect(status).toBe('completed')
    expect(new Set(result?.skipped.map(({ problem }) => problem))).toEqual(new Set(['failed']))
    expect(result?.imagesCompared).toBe(3)
    expect(workers.length).toBeGreaterThan(1)
  })

  it('gives up if no worker can be started', async () => {
    const { finder } = open((task) => (task === 'start' ? 'crash' : 'work'))
    await finder.find('s1', scan(pictures(HOLIDAY)))
    expect(finder.getState()).toMatchObject({ status: 'failed', result: null })
  })

  it('replaces a worker that hangs', async () => {
    const { createWorker, workers } = trackImageWorkers((_, index) =>
      index === 0 ? 'hang' : 'work',
    )
    // The first worker starts, but never answers.
    const pool = new ImageWorkerPool(createWorker, 1, 500)
    const blob = new Blob([encodePicture({ seed: 1 })])
    await expect(pool.run('read', blob)).rejects.toMatchObject({ problem: 'failed' })
    await expect(pool.run('read', blob)).resolves.toBeDefined()
    expect(workers[0]?.terminated).toBe(true)
    pool.close()
    await expect(pool.run('read', blob)).rejects.toThrow()
  })
})

describe('what is saved', () => {
  async function dump(name: string) {
    const request = factory.open(name)
    const database = await new Promise<IDBDatabase>((resolve) => {
      request.onsuccess = () => resolve(request.result)
    })
    const contents: Record<string, unknown[]> = {}
    for (const store of Object.values(STORES)) {
      const reading = database.transaction(store).objectStore(store).getAll()
      contents[store] = await new Promise((resolve) => {
        reading.onsuccess = () => resolve(reading.result)
      })
    }
    database.close()
    return contents
  }

  it('is a few numbers and the choices, without names, places or pictures', async () => {
    const { finder, result } = await run(HOLIDAY)
    const [set] = result.sets
    if (set?.matches[0]) finder.decide(set.main, set.matches[0].item, 'keep-both')
    await flush()
    const contents = await dump(`${SIMILARITY_DATABASE_NAME}/google:1001`)
    expect(contents[STORES.imageFingerprints]).toHaveLength(4)
    expect(contents[STORES.pairDecisions]).toHaveLength(1)
    for (const [store, records] of Object.entries(contents)) {
      if (store !== STORES.imageFingerprints && store !== STORES.pairDecisions) {
        expect(records).toEqual([])
      }
    }
    for (const record of contents[STORES.imageFingerprints] ?? []) {
      expect(Object.keys(record as object).sort()).toEqual(['fingerprint', 'ownerId', 'sha256'])
      const { fingerprint } = record as { fingerprint: object }
      expect(Object.keys(fingerprint).sort()).toEqual([
        'contrast',
        'differenceHash',
        'format',
        'height',
        'perceptualHash',
        'version',
        'width',
      ])
      expect(JSON.stringify(fingerprint).length).toBeLessThan(250)
    }
    // The fake hash holds the content, so only the other fields can give a name away.
    const others = JSON.stringify(contents).replaceAll(/hash of [^"]*/g, '')
    for (const word of ['beach', 'Photos', 'Phone', 'forest']) expect(others).not.toContain(word)
  })

  it('makes the next check faster, also after a rename', async () => {
    const different = { 'a.jpg': { seed: 1 }, 'b.jpg': { seed: 2 }, 'c.jpg': { seed: 3 } }
    const first = await run(different)
    expect(first.tasks().filter((task) => task === 'read')).toHaveLength(3)
    await flush()
    const second = await run({
      'x/1.jpg': { seed: 1 },
      'x/2.jpg': { seed: 2 },
      '3.jpg': { seed: 3 },
    })
    expect(second.result.imagesCompared).toBe(3)
    expect(second.tasks()).not.toContain('read')
  })

  it('keeps choices for the same user, and nobody else', async () => {
    const { finder, result } = await run(HOLIDAY)
    const [set] = result.sets
    const [caption, small] = set?.matches ?? []
    if (!set || !caption || !small) throw new Error('Nothing was found')
    finder.decide(set.main, caption.item, 'keep-both')
    finder.decide(set.main, small.item, 'not-similar')
    await flush()

    const again = open().finder
    await again.load()
    expect([...again.getState().decisions.values()].sort()).toEqual(['keep-both', 'not-similar'])

    again.forget()
    expect(again.getState().decisions.size).toBe(0)
    ownerId = 'google:2002'
    await again.load()
    expect(again.getState().decisions.size).toBe(0)
    const other = open()
    await other.finder.find('s1', scan(pictures(HOLIDAY)))
    // Nothing that is known from the first user is used either.
    expect(other.tasks().filter((task) => task === 'read')).toHaveLength(4)

    ownerId = null
    await again.load()
    expect(again.getState().isPersistent).toBe(false)
  })

  it('ignores records that carry the name of another user', async () => {
    await run(HOLIDAY)
    await flush()
    await moveRecords(
      factory,
      `${SIMILARITY_DATABASE_NAME}/google:1001`,
      `${SIMILARITY_DATABASE_NAME}/google:2002`,
      'google:3003',
    )
    ownerId = 'google:2002'
    const { store } = open()
    const ids = scan(pictures(HOLIDAY)).map(({ hashes }) => hashes?.sha256 ?? '')
    expect((await store.loadFingerprints(ids)).size).toBe(0)
  })

  it('can be deleted by the user', async () => {
    const { finder, result } = await run(HOLIDAY)
    const [set] = result.sets
    if (set?.matches[0]) finder.decide(set.main, set.matches[0].item, 'keep-both')
    finder.deleteSaved()
    await flush()
    expect(finder.getState().decisions.size).toBe(0)
    const contents = await dump(`${SIMILARITY_DATABASE_NAME}/google:1001`)
    expect(Object.values(contents).flat()).toEqual([])
  })
})

describe('choices', () => {
  it('leaves out a pair that the user called not similar', async () => {
    const { finder, files, result } = await run(HOLIDAY)
    const [set] = result.sets
    const [caption] = set?.matches ?? []
    if (!set || !caption) throw new Error('Nothing was found')
    finder.decide(set.main, caption.item, 'not-similar')
    await finder.find('s1', files)
    const pairs = finder
      .getState()
      .result?.sets.flatMap(({ main, matches }) =>
        matches.map(({ item }) => [main.files[0].name, item.files[0].name]),
      )
    expect(pairs).toEqual([['beach.jpg', 'beach-small.webp']])

    finder.decide(set.main, caption.item, null)
    await finder.find('s1', files)
    expect(finder.getState().result?.sets[0]?.matches).toHaveLength(2)
  })

  it('explains every pair, and never calls it 100% alike', async () => {
    const { finder, result } = await run(HOLIDAY)
    const pairs = listPairs(result.sets, finder.getState().decisions)
    expect(pairs).toHaveLength(2)
    for (const pair of pairs) {
      expect(getPercent(pair.comparison)).toBeLessThan(100)
      expect(describePair(pair).differences.length).toBeGreaterThan(0)
    }
    const [caption, small] = pairs.map(describePair)
    expect(caption?.differences.join()).toMatch(/of the picture looks different, along the bottom/)
    expect(caption?.differences).toContain('Different format: JPG and PNG')
    expect(small?.summary).toBe('Looks like the same picture in another size.')
    expect(small?.differences).toContain('Different size in pixels: 4000 × 3000 and 800 × 600')
  })

  it('drops pictures that were deleted elsewhere in the app', async () => {
    const { result } = await run(HOLIDAY)
    const left = withoutDeletedFiles(
      result,
      new Set(['s1:Copies/beach.jpg', 's1:Phone/beach-small.webp']),
    )
    expect(left.sets[0]?.main.files.map(({ id }) => id)).toEqual(['s1:Photos/beach.jpg'])
    expect(left.sets[0]?.matches).toHaveLength(1)
    const all = new Set(['s1:Copies/beach.jpg', 's1:Photos/beach.jpg'])
    expect(withoutDeletedFiles(result, all).sets).toEqual([])
  })
})

describe('separation from everything that removes files', () => {
  const read = (folder: string): string =>
    readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'))
      .map((file) => readFileSync(`${folder}/${file}`, 'utf8'))
      .join('\n')

  it('similar images import nothing that stages or deletes', () => {
    const code = read('src/core/similarity') + read('src/components/similar')
    expect(code).not.toMatch(/from '@\/(core|components)\/(staging|cleanup|drive-cleanup)\//)
    expect(code).not.toMatch(/from '@\/hooks\/use-(staging|cleanup|drive-cleanup|review-plans)'/)
    expect(code).not.toMatch(/setFileStaged|stageGroup|stageAllEligible|\.remove\(|trash/i)
  })

  it('staging, cleanup and the exact comparison know nothing about similar images', () => {
    for (const folder of ['staging', 'cleanup', 'drive-cleanup', 'deduplication', 'hashing']) {
      expect(read(`src/core/${folder}`)).not.toMatch(/similar/i)
    }
    for (const folder of ['staging', 'cleanup', 'drive-cleanup', 'review']) {
      expect(read(`src/components/${folder}`)).not.toMatch(/similarity|similar-/i)
    }
  })
})
