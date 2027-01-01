import { createHash } from 'node:crypto'

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createLocalCleanupAccess } from '@/adapters/local/local-cleanup-access'
import { CleanupManager } from '@/core/cleanup/cleanup-manager'
import { buildCleanupPlan, findApproved } from '@/core/cleanup/cleanup-plan'
import { calculateCleanupTotals } from '@/core/cleanup/cleanup-report'
import type { CleanupApproval, CleanupStore } from '@/core/cleanup/cleanup-types'
import { createFileHasher } from '@/core/cleanup/file-hasher'
import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import { createSession, OPEN_DECISION } from '@/core/staging/staging-session'
import { IndexedDbCleanupStore } from '@/storage/indexed-db-cleanup-store'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { createTestDatabase, TEST_OWNER } from '@/test/test-database'
import { FakeDisk, stubFileHandleApi } from '@/test/fake-disk'
import { createBrokenWorker, createHashingWorker } from '@/test/fake-worker'
import { DETECTED_AT, hashedFiles } from '@/test/staging-fixtures'
import type { FileNode, StagingDecision, StagingSession } from '@/types'

const FILES = {
  'Keep/film.mp4': 'film content',
  'Copies/film.mp4': 'film content',
  'Copies/film (1).mp4': 'film content',
  'song.mp3': 'song',
  'Copies/song.mp3': 'song',
  'unrelated.txt': 'only one',
}
const KEEP = { film: 'Keep/film.mp4', song: 'song.mp3' }

let factory: IDBFactory

beforeEach(() => {
  factory = new IDBFactory()
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  stubFileHandleApi(['move', 'remove'])
})

afterAll(() => {
  vi.unstubAllGlobals()
})

function hashOf(content: string) {
  return {
    md5: createHash('md5').update(content).digest('hex'),
    sha256: createHash('sha256').update(content).digest('hex'),
  }
}

/** A scanned folder with both groups staged. Nothing is selected for deletion. */
function setup(
  options: { store?: CleanupStore; contents?: Record<string, string>; realWorker?: boolean } = {},
) {
  const contents = options.contents ?? FILES
  const disk = new FakeDisk(contents)
  const world = {
    disk,
    files: disk.attach(
      hashedFiles(contents).map((file) => ({ ...file, modifiedAt: '2026-01-01T00:00:00.000Z' })),
    ),
    plan: null as StagingSession | null,
  }
  const session = createSession(
    detectDuplicates('s1', world.files, DETECTED_AT),
    'Photos',
    DETECTED_AT,
    undefined,
  )
  const decide = (retained: string, changes: Partial<StagingDecision> = {}) => {
    const group = session.groups.find(({ files }) => files.some((f) => f.relativePath === retained))
    const decision: StagingDecision = {
      ...OPEN_DECISION,
      retainedFileId: `s1:${retained}`,
      intent: 'staged',
      stagedAt: DETECTED_AT,
      ...changes,
    }
    const current = world.plan ?? session
    world.plan = { ...current, decisions: { ...current.decisions, [group?.id ?? '']: decision } }
  }
  for (const path of Object.values(KEEP)) if (path in contents) decide(path)

  const store = options.store ?? new IndexedDbCleanupStore(createTestDatabase(() => factory))
  const access = createLocalCleanupAccess(disk.root())
  const hashFile = vi.fn(async (file: File) => hashOf(await file.text()))
  const manager: CleanupManager = new CleanupManager({
    getOwnerId: () => TEST_OWNER,
    getPlan: () =>
      world.plan && buildCleanupPlan(world.plan, world.files, manager.getState().deletedIds),
    getAccess: () => access,
    createHasher: () =>
      options.realWorker
        ? createFileHasher(createHashingWorker, 4)
        : { hash: hashFile, close: () => undefined },
    store,
  })

  const approve = (...paths: string[]): CleanupApproval => {
    manager.select(
      paths.map((path) => `s1:${path}`),
      true,
    )
    const approval = manager.prepareApproval()
    if (!approval) throw new Error('Nothing to approve')
    return { ...approval, approvedAt: DETECTED_AT }
  }
  const clean = async (...paths: string[]) => {
    await manager.start(approve(...paths))
    const { report } = manager.getState()
    if (!report) throw new Error(manager.getState().startError ?? 'No report')
    return report
  }
  return { ...world, world, manager, store, hashFile, decide, approve, clean, access }
}

const outcomes = (report: Awaited<ReturnType<ReturnType<typeof setup>['clean']>>) =>
  report.files.map(({ relativePath, outcome, reason }) => [relativePath, outcome, reason])

describe('successful cleanup', () => {
  it('deletes a verified duplicate and nothing else', async () => {
    const { disk, clean } = setup()
    const report = await clean('Copies/film.mp4')
    expect(outcomes(report)).toEqual([['Copies/film.mp4', 'deleted', null]])
    expect(disk.paths()).toEqual(
      Object.keys(FILES)
        .filter((p) => p !== 'Copies/film.mp4')
        .sort(),
    )
    expect(disk.files.get('Keep/film.mp4')?.content).toBe('film content')
  })

  it('works with the real hashing worker', async () => {
    const { disk, clean } = setup({ realWorker: true })
    const report = await clean('Copies/film.mp4', 'Copies/film (1).mp4', 'Copies/song.mp3')
    expect(report.totals.deletedFiles).toBe(3)
    expect(disk.paths()).toEqual(['Keep/film.mp4', 'song.mp3', 'unrelated.txt'])
  })

  it('hashes the kept copy again before every deletion', async () => {
    const { clean, hashFile } = setup()
    await clean('Copies/film.mp4', 'Copies/film (1).mp4')
    expect(hashFile).toHaveBeenCalledTimes(4)
  })
})

describe('approval', () => {
  it('never deletes because of staging, a recommendation or a selection', async () => {
    const { manager, disk } = setup()
    expect(manager.prepareApproval()).toBeNull()
    manager.select(['s1:Copies/film.mp4'], true)
    expect(manager.prepareApproval()).toMatchObject({ totalBytes: 12, files: [{}] })
    expect(disk.log).toEqual([])
  })

  it('cannot select the kept copy, an excluded file or an unrelated file', () => {
    const { manager, decide } = setup()
    decide(KEEP.film, { excludedFileIds: ['s1:Copies/film (1).mp4'] })
    manager.select(
      ['s1:Keep/film.mp4', 's1:Copies/film (1).mp4', 's1:unrelated.txt', 's1:nothing'],
      true,
    )
    expect(manager.getState().selection.size).toBe(0)
  })

  it('offers only groups that are still staged', () => {
    const { manager, decide } = setup()
    decide(KEEP.film, { intent: 'open' })
    manager.select(['s1:Copies/film.mp4'], true)
    expect(manager.prepareApproval()).toBeNull()
  })

  it('lapses when the group is staged again or keeps another copy', () => {
    const { manager, decide } = setup()
    manager.select(['s1:Copies/film.mp4'], true)
    decide(KEEP.film, { stagedAt: '2026-12-24T00:00:00.000Z' })
    expect(manager.prepareApproval()).toBeNull()
    manager.select(['s1:Copies/film.mp4'], true)
    decide('Copies/film (1).mp4')
    expect(manager.prepareApproval()).toBeNull()
  })

  it('refuses a forged, repeated or outdated approval', async () => {
    const { manager, approve, disk, decide } = setup()
    const approval = approve('Copies/film.mp4')
    const [file] = approval.files
    if (!file) throw new Error('No file')
    const forged: CleanupApproval[] = [
      { ...approval, files: [{ ...file, fileId: 's1:Keep/film.mp4' }] },
      { ...approval, files: [{ ...file, approvalKey: 'x' }] },
      { ...approval, files: [file, file] },
      { ...approval, files: [] },
      { ...approval, scanId: 'other' },
    ]
    for (const attempt of forged) await manager.start(attempt)
    decide('Copies/film (1).mp4')
    await manager.start(approval)
    expect(manager.getState()).toMatchObject({ status: 'idle', report: null })
    expect(manager.getState().startError).toMatch(/choices changed/)
    expect(disk.log).toEqual([])
  })

  it('checks the approval again before each file', async () => {
    const { disk, clean, decide } = setup()
    disk.before = (operation) => {
      if (operation === 'remove') decide(KEEP.film, { intent: 'open' })
    }
    const report = await clean('Copies/film.mp4', 'Copies/film (1).mp4')
    expect(outcomes(report)).toEqual([
      ['Copies/film (1).mp4', 'deleted', null],
      ['Copies/film.mp4', 'skipped', 'not-approved'],
    ])
  })

  it('has nothing to offer for a plan from another scan', () => {
    const { world, plan } = setup()
    if (!plan) throw new Error('No plan')
    const rescanned = world.files.map((file) => ({ ...file, id: file.id.replace('s1', 's2') }))
    expect(buildCleanupPlan(plan, rescanned, new Set())).toMatchObject({
      groups: [],
      unavailableGroups: 2,
    })
    const tampered = world.files.map((file): FileNode => ({ ...file, hashes: hashOf('other') }))
    expect(buildCleanupPlan(plan, tampered, new Set()).groups).toEqual([])
  })

  it('refuses the retained file in findApproved even if upstream filtering is bypassed', () => {
    const { world, plan } = setup()
    if (!plan) throw new Error('No plan')
    const built = buildCleanupPlan(plan, world.files, new Set())
    const [group] = built.groups
    if (!group) throw new Error('No group')
    const bypassedPlan = {
      ...built,
      groups: [{ ...group, candidates: [group.retained, ...group.candidates] }],
    }
    expect(
      findApproved(bypassedPlan, {
        groupId: group.id,
        fileId: group.retained.id,
        approvalKey: group.approvalKey,
      }),
    ).toBeNull()
    const [candidate] = group.candidates
    if (!candidate) throw new Error('No candidate')
    expect(
      findApproved(bypassedPlan, {
        groupId: group.id,
        fileId: candidate.id,
        approvalKey: group.approvalKey,
      }),
    ).toMatchObject({ file: candidate })
  })
})

describe('verification', () => {
  const FILM = 'Copies/film.mp4'

  it.each<[string, (disk: FakeDisk) => void, string]>([
    ['other content of the same size', (d) => d.write(FILM, 'FILM CONTENT'), 'content-changed'],
    ['another size', (d) => d.write(FILM, 'film content, longer'), 'size-changed'],
    ['a missing file', (d) => d.files.delete(FILM), 'not-found'],
    ['a missing kept copy', (d) => d.files.delete(KEEP.film), 'retained-missing'],
    ['a changed kept copy', (d) => d.write(KEEP.film, 'FILM CONTENT'), 'retained-changed'],
    ['a resized kept copy', (d) => d.write(KEEP.film, 'x'), 'retained-changed'],
  ])('skips %s', async (_, change, reason) => {
    const { disk, clean } = setup()
    change(disk)
    const before = disk.paths()
    const report = await clean(FILM)
    expect(outcomes(report)).toEqual([[FILM, 'skipped', reason]])
    expect(report.totals).toMatchObject({ deletedFiles: 0, skippedFiles: 1, recoveredBytes: 0 })
    expect(disk.paths()).toEqual(before)
    expect(disk.log).toEqual([])
  })

  it.each([
    [FILM, 'NotAllowedError', 'permission-denied'],
    [FILM, 'NotReadableError', 'unreadable'],
    [KEEP.film, 'NotReadableError', 'retained-unreadable'],
  ])('skips when %s raises %s', async (path, error, reason) => {
    const { disk, clean } = setup()
    disk.before = (operation, current) => {
      if (operation === 'open' && current === path) throw new DOMException('', error)
    }
    expect(outcomes(await clean(FILM))).toEqual([[FILM, 'skipped', reason]])
    expect(disk.log).toEqual([])
  })

  it('accepts a file whose date changed but whose content did not', async () => {
    const { disk, clean } = setup()
    disk.write(FILM, 'film content')
    expect((await clean(FILM)).totals.deletedFiles).toBe(1)
  })

  it('skips a file that is edited while it is being hashed', async () => {
    const { disk, clean, hashFile } = setup()
    hashFile.mockImplementation(async (file) => {
      const text = await file.text()
      // The second call is for the candidate. Its old content still matches.
      if (hashFile.mock.calls.length === 2) disk.write(FILM, 'FILM CONTENT')
      return hashOf(text)
    })
    expect(outcomes(await clean(FILM))).toEqual([[FILM, 'skipped', 'changed-during-check']])
    expect(disk.files.get(FILM)?.content).toBe('FILM CONTENT')
    expect(disk.log).toEqual([])
  })

  it('restores a file that is edited at the last moment', async () => {
    const { disk, clean } = setup()
    disk.before = (operation, path) => {
      if (operation === 'move' && path === FILM) disk.write(FILM, 'FILM CONTENT')
    }
    expect(outcomes(await clean(FILM))).toEqual([[FILM, 'skipped', 'changed-during-check']])
    expect(disk.files.get(FILM)?.content).toBe('FILM CONTENT')
    expect(disk.log.some((entry) => entry.startsWith('remove'))).toBe(false)
  })

  it('skips a file outside the scanned folder', async () => {
    const { clean, access, disk } = setup()
    vi.spyOn(access, 'isInScannedPlace').mockResolvedValue(false)
    expect(outcomes(await clean(FILM))).toEqual([[FILM, 'skipped', 'outside-folder']])
    expect(disk.log).toEqual([])
  })

  it('checks the place of a file against its handle', async () => {
    const { access, files, disk } = setup()
    const [file] = files
    if (!file) throw new Error('No file')
    expect(await access.isInScannedPlace(file)).toBe(true)
    const outside = disk.fileHandle('outside/film.mp4')
    expect(
      await access.isInScannedPlace({ ...file, origin: { kind: 'local', handle: outside } }),
    ).toBe(false)
    const elsewhere = disk.fileHandle('Copies/film.mp4')
    expect(
      await access.isInScannedPlace({ ...file, origin: { kind: 'local', handle: elsewhere } }),
    ).toBe(false)
  })

  it('skips when hashing is not possible', async () => {
    const { clean, hashFile, disk } = setup()
    hashFile.mockRejectedValue(Object.assign(new Error(), { reason: 'worker-failed' }))
    expect(outcomes(await clean(FILM))).toEqual([[FILM, 'skipped', 'hash-failed']])
    expect(disk.log).toEqual([])
    const hasher = createFileHasher(createBrokenWorker, 4)
    await expect(hasher.hash(new File(['a'], 'a'))).rejects.toMatchObject({
      reason: 'worker-failed',
    })
  })
})

describe('one file at two paths', () => {
  it('notices a junction before anything is lost, and restores the name', async () => {
    const { disk, clean, files, access } = setup({
      contents: { 'Keep/film.mp4': 'film content', 'Link/film.mp4': 'film content' },
    })
    // Both paths lead to the same file, although the handles say otherwise.
    disk.files.delete('Link/film.mp4')
    disk.aliases.set('Link', 'Keep')
    const [a, b] = files
    expect(a && b && (await access.isSameEntry(a, b))).toBe(false)

    const report = await clean('Link/film.mp4')
    expect(outcomes(report)).toEqual([['Link/film.mp4', 'skipped', 'same-file']])
    expect(disk.paths()).toEqual(['Keep/film.mp4'])
    expect(disk.files.get('Keep/film.mp4')?.content).toBe('film content')
    expect(disk.log.some((entry) => entry.startsWith('remove'))).toBe(false)
  })
})

describe('deletion problems', () => {
  const failOn = (disk: FakeDisk, operation: string, match: string) => {
    disk.before = (current, path) => {
      if (current === operation && path.includes(match)) {
        throw new DOMException('', 'NoModificationAllowedError')
      }
    }
  }

  it('reports a file that cannot be renamed and leaves it alone', async () => {
    const { disk, clean } = setup()
    failOn(disk, 'move', 'Copies/film.mp4')
    expect(outcomes(await clean('Copies/film.mp4'))).toEqual([
      ['Copies/film.mp4', 'failed', 'set-aside-failed'],
    ])
    expect(disk.paths()).toEqual(Object.keys(FILES).sort())
  })

  it('restores a file that cannot be deleted, and continues with the others', async () => {
    const { disk, clean } = setup()
    failOn(disk, 'remove', '-film.mp4')
    const report = await clean('Copies/film.mp4', 'Copies/film (1).mp4', 'Copies/song.mp3')
    expect(outcomes(report)).toEqual([
      ['Copies/film (1).mp4', 'deleted', null],
      ['Copies/film.mp4', 'failed', 'delete-failed'],
      ['Copies/song.mp3', 'deleted', null],
    ])
    expect(disk.paths()).toContain('Copies/film.mp4')
    expect(report.totals).toMatchObject({ deletedFiles: 2, failedFiles: 1, recoveredBytes: 12 + 4 })
    expect(report.status).toBe('completed')
  })

  it('does not trust a removal that had no effect', async () => {
    const { clean, access, disk } = setup()
    vi.spyOn(access, 'remove').mockResolvedValue(undefined)
    expect(outcomes(await clean('Copies/film.mp4'))).toEqual([
      ['Copies/film.mp4', 'failed', 'delete-failed'],
    ])
    expect(disk.paths()).toContain('Copies/film.mp4')
  })

  it('stops and names the file when its own name cannot be given back', async () => {
    const { disk, clean } = setup()
    disk.before = (operation, path) => {
      if (operation !== 'remove') return
      // Another program creates a file under the old name in the meantime.
      disk.write('Copies/film (1).mp4', 'something new')
      throw new DOMException(path, 'NoModificationAllowedError')
    }
    const report = await clean('Copies/film (1).mp4', 'Copies/song.mp3')
    expect(outcomes(report)).toEqual([
      ['Copies/film (1).mp4', 'failed', 'restore-failed'],
      ['Copies/song.mp3', 'not-processed', null],
    ])
    expect(report.status).toBe('stopped')
    const { temporaryName } = report.files[0] ?? {}
    expect(disk.files.get(`Copies/${temporaryName}`)?.content).toBe('film content')
    expect(disk.files.get('Copies/film (1).mp4')?.content).toBe('something new')
  })
})

describe('permission and support', () => {
  it('deletes nothing when permission is denied', async () => {
    const { disk, manager, approve } = setup()
    disk.permission = 'prompt'
    disk.answer = 'denied'
    await manager.start(approve('Copies/film.mp4'))
    expect(manager.getState()).toMatchObject({ status: 'idle', report: null })
    expect(manager.getState().startError).toMatch(/Permission/)
    expect(manager.getState().selection.size).toBe(0)
    expect(disk.log).toEqual([])
  })

  it('stops when permission is withdrawn part-way', async () => {
    const { disk, clean } = setup()
    disk.before = (operation) => {
      if (operation === 'remove') disk.permission = 'prompt'
    }
    const report = await clean('Copies/film.mp4', 'Copies/film (1).mp4')
    expect(report.status).toBe('stopped')
    expect(report.totals).toMatchObject({ deletedFiles: 1, notProcessedFiles: 1 })
  })

  it.each([
    [['move'], 'cannot-remove'],
    [['remove'], 'cannot-rename'],
    [[], 'cannot-remove'],
  ])('refuses to run in a browser with only %j', async (methods, reason) => {
    stubFileHandleApi(methods)
    const { disk, manager, approve, access } = setup()
    expect(access.getSupport()).toEqual({ supported: false, reason })
    await manager.start(approve('Copies/film.mp4'))
    expect(manager.getState().startError).toMatch(/can't delete files safely/)
    expect(disk.log).toEqual([])
  })
})

describe('cancellation', () => {
  it('finishes the current file and leaves the rest', async () => {
    const { disk, clean, manager } = setup()
    disk.before = (operation) => {
      if (operation === 'move') manager.cancel()
    }
    const report = await clean('Copies/film.mp4', 'Copies/film (1).mp4', 'Copies/song.mp3')
    expect(outcomes(report)).toEqual([
      ['Copies/film (1).mp4', 'deleted', null],
      ['Copies/film.mp4', 'not-processed', null],
      ['Copies/song.mp3', 'not-processed', null],
    ])
    expect(report.status).toBe('cancelled')
    expect(disk.paths()).toContain('Copies/film.mp4')
  })

  it('deletes nothing when cancelled during verification', async () => {
    const { disk, clean, manager, hashFile } = setup()
    hashFile.mockImplementation(async (file) => {
      manager.cancel()
      return hashOf(await file.text())
    })
    const report = await clean('Copies/film.mp4')
    expect(outcomes(report)).toEqual([['Copies/film.mp4', 'not-processed', null]])
    expect(disk.log).toEqual([])
  })
})

describe('repeated cleanup', () => {
  it('cannot delete the same file twice or run twice at once', async () => {
    const { manager, approve, disk } = setup()
    const approval = approve('Copies/film.mp4')
    await Promise.all([manager.start(approval), manager.start(approval)])
    expect(disk.log.filter((entry) => entry.startsWith('remove'))).toHaveLength(1)
    expect(manager.getState().pastReports).toHaveLength(1)

    await manager.start(approval)
    expect(manager.getState().startError).toMatch(/choices changed/)
    manager.dismissReport()
    manager.select(['s1:Copies/film.mp4'], true)
    expect(manager.prepareApproval()).toBeNull()
    manager.select(['s1:Copies/film (1).mp4'], true)
    expect(manager.prepareApproval()?.files).toHaveLength(1)
  })
})

describe('report and audit record', () => {
  it('matches what happened on disk', async () => {
    const { disk, clean } = setup()
    disk.files.delete('Copies/song.mp3')
    const before = new Set(disk.paths())
    const report = await clean('Copies/film.mp4', 'Copies/film (1).mp4', 'Copies/song.mp3')
    const gone = [...before].filter((path) => !disk.files.has(path))
    const deleted = report.files.filter(({ outcome }) => outcome === 'deleted')
    expect(deleted.map((file) => file.relativePath).sort()).toEqual(gone.sort())
    expect(report).toMatchObject({
      schema: 'cipherspan-cleanup-report',
      schemaVersion: 1,
      sessionId: expect.any(String),
      scanId: 's1',
      status: 'completed',
      approval: { approvedAt: DETECTED_AT, fileCount: 3, totalBytes: 28 },
      totals: {
        approvedFiles: 3,
        deletedFiles: 2,
        skippedFiles: 1,
        failedFiles: 0,
        notProcessedFiles: 0,
        interruptedFiles: 0,
        recoveredBytes: 24,
      },
    })
    expect(report.retainedFiles.map((file) => file.relativePath)).toEqual([
      'Keep/film.mp4',
      'song.mp3',
    ])
    expect(calculateCleanupTotals(report.files)).toEqual(report.totals)
    expect(JSON.parse(JSON.stringify(report))).toEqual(report)
  })

  it('is saved, and can be deleted', async () => {
    const { clean, store } = setup()
    const report = await clean('Copies/film.mp4')
    expect(await store.load()).toEqual([report])

    const reopened = setup()
    await reopened.manager.load()
    expect(reopened.manager.getState().deletedIds).toEqual(new Set(['s1:Copies/film.mp4']))
    await reopened.manager.deleteReport(report.sessionId)
    expect(await store.load()).toEqual([])
  })

  it('records the temporary name before the file is touched', async () => {
    const { disk, clean, store } = setup()
    let saved: Awaited<ReturnType<CleanupStore['load']>> = []
    const original = store.saveFiles.bind(store)
    let logAtSave = -1
    vi.spyOn(store, 'saveFiles').mockImplementation(async (id, files) => {
      await original(id, files)
      if (files.length === 1 && files[0]?.outcome === 'interrupted') {
        logAtSave = disk.log.length
        saved = await store.load()
      }
    })
    const report = await clean('Copies/film.mp4')
    expect(logAtSave).toBe(0)
    // This is what the user would see after a crash at that moment.
    expect(saved[0]).toMatchObject({
      status: 'interrupted',
      files: [{ outcome: 'interrupted', temporaryName: expect.stringMatching(/^cipherspan-/) }],
    })
    expect(report.files[0]).toMatchObject({ outcome: 'deleted', temporaryName: null })
  })

  it('deletes nothing without an audit record', async () => {
    const real = new IndexedDbCleanupStore(createTestDatabase(() => factory))
    const { disk, manager, approve, store } = setup({ store: real })
    vi.spyOn(store, 'saveSession').mockRejectedValue(new Error('full'))
    await manager.start(approve('Copies/film.mp4'))
    expect(manager.getState().startError).toMatch(/couldn't save a record/)
    expect(disk.log).toEqual([])
  })

  it('stops when the audit record can no longer be written', async () => {
    const { disk, clean, store } = setup()
    const original = store.saveFiles.bind(store)
    vi.spyOn(store, 'saveFiles').mockImplementation((id, files) =>
      files.length === 1 ? Promise.reject(new Error('full')) : original(id, files),
    )
    const report = await clean('Copies/film.mp4', 'Copies/song.mp3')
    expect(report.status).toBe('stopped')
    expect(report.totals).toMatchObject({ deletedFiles: 0, notProcessedFiles: 2 })
    expect(disk.log).toEqual([])
  })

  it('keeps existing staging plans when the database is upgraded', async () => {
    const old = await new Promise<IDBDatabase>((resolve) => {
      const request = factory.open(`cipherspan/${TEST_OWNER}`, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('staging-sessions', { keyPath: 'scanId' })
        request.result.createObjectStore('staging-decisions', { keyPath: ['scanId', 'groupId'] })
      }
      request.onsuccess = () => resolve(request.result)
    })
    const { plan } = setup()
    if (!plan) throw new Error('No plan')
    old
      .transaction('staging-sessions', 'readwrite')
      .objectStore('staging-sessions')
      .put({ ...plan, ownerId: TEST_OWNER })
    old.close()

    const database = createTestDatabase(() => factory)
    const [restored] = await new IndexedDbStagingStore(database).load()
    expect(restored?.scanId).toBe('s1')
    expect(await new IndexedDbCleanupStore(database).load()).toEqual([])
  })

  it('deletes an unchanged exact duplicate even if setAside (move) updates lastModified', async () => {
    const filmCopy = 'Copies/film.mp4'
    const { disk, clean } = setup()
    disk.before = (operation, path) => {
      if (operation === 'move' && path === filmCopy) {
        const entry = disk.files.get(path)
        if (entry) entry.modified += 1000
      }
    }
    const report = await clean(filmCopy)
    expect(report.files.map((f) => [f.relativePath, f.outcome, f.reason])).toEqual([
      [filmCopy, 'deleted', null],
    ])
    expect(disk.files.has(filmCopy)).toBe(false)
    expect(disk.files.has(KEEP.film)).toBe(true)
  })

  it('rejects a file whose content is replaced with same-size bytes even if lastModified changes', async () => {
    const filmCopy = 'Copies/film.mp4'
    const { disk, clean } = setup()
    disk.before = (operation, path) => {
      if (operation === 'move' && path === filmCopy) {
        // Same length as 'film content' (12 bytes) but different content.
        disk.write(path, 'FILM CONTENT')
      }
    }
    const report = await clean(filmCopy)
    expect(report.files.map((f) => [f.relativePath, f.outcome, f.reason])).toEqual([
      [filmCopy, 'skipped', 'changed-during-check'],
    ])
    expect(disk.files.get(filmCopy)?.content).toBe('FILM CONTENT')
    expect(disk.log.some((entry) => entry.startsWith('remove'))).toBe(false)
  })

  it.each(['txt', 'json', 'csv', 'pdf', 'docx', 'xlsx', 'pptx', 'png'])(
    'revalidates and deletes unchanged .%s duplicate when move updates lastModified',
    async (ext) => {
      const masterPath = `Keep/demo.${ext}`
      const copyPath = `Copies/demo.${ext}`
      const content = `demo-payload-${ext}`
      const { disk, decide, clean } = setup({
        contents: {
          [masterPath]: content,
          [copyPath]: content,
        },
      })
      decide(masterPath)
      disk.before = (operation, path) => {
        if (operation === 'move' && path === copyPath) {
          const entry = disk.files.get(path)
          if (entry) entry.modified += 2500
        }
      }
      const report = await clean(copyPath)
      expect(report.files.map((f) => [f.relativePath, f.outcome, f.reason])).toEqual([
        [copyPath, 'deleted', null],
      ])
      expect(disk.files.has(copyPath)).toBe(false)
      expect(disk.files.has(masterPath)).toBe(true)
    },
  )
})
