import { createHash } from 'node:crypto'

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DriveClient } from '@/adapters/google-drive/drive-client'
import { readDriveEntry } from '@/adapters/google-drive/drive-metadata'
import { createDriveTrash } from '@/adapters/google-drive/drive-trash'
import { createLocalCleanupAccess } from '@/adapters/local/local-cleanup-access'
import { createFileHasher } from '@/core/cleanup/file-hasher'
import { matchAcrossEnvironments } from '@/core/cross-environment/cross-matcher'
import { DriveCleanupManager } from '@/core/drive-cleanup/drive-cleanup-manager'
import {
  buildDriveCleanupPlan,
  looksSynced,
  mergeDriveCleanupPlans,
} from '@/core/drive-cleanup/drive-cleanup-plan'
import type { DriveCleanupApproval } from '@/core/drive-cleanup/drive-cleanup-types'
import { createLocalMasterVerifier } from '@/core/drive-cleanup/local-master-verifier'
import { detectDriveDuplicates } from '@/core/drive/drive-duplicates'
import { DriveIndex } from '@/core/drive/drive-index'
import type { OtherPlans } from '@/core/staging/staging-conflicts'
import { StagingManager } from '@/core/staging/staging-manager'
import { CROSS_DATABASE_NAME, DRIVE_DATABASE_NAME } from '@/storage/database'
import { IndexedDbDriveCleanupStore } from '@/storage/indexed-db-drive-cleanup-store'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { createTestDatabase, TEST_OWNER } from '@/test/test-database'
import { FakeDisk } from '@/test/fake-disk'
import { apiError, TOKEN } from '@/test/fake-google'
import { createHashingWorker } from '@/test/fake-worker'
import { createMemoryDrive, raw, type Raw } from '@/test/memory-drive'
import { hashedFiles } from '@/test/staging-fixtures'

vi.stubGlobal('IDBKeyRange', IDBKeyRange)

const NOW = '2026-12-26T10:00:00.000Z'
const FILM = 'film content'
const digest = (algorithm: string, content: string) =>
  createHash(algorithm).update(content).digest('hex')

function remote(id: string, content: string, changes: Raw = {}): Raw {
  return raw(id, '0', {
    size: String(content.length),
    md5Checksum: digest('md5', content),
    sha256Checksum: digest('sha256', content),
    ...changes,
  })
}

const LOCAL = { 'Films/a.mp4': FILM, 'Films/a copy.mp4': FILM }
const REMOTE = [remote('x', FILM), remote('y', FILM)]
const KEEP = 's1:Films/a.mp4'

let factory: IDBFactory

beforeEach(() => {
  factory = new IDBFactory()
})

interface Options {
  local?: Record<string, string>
  drive?: readonly Raw[]
  /** ID of the copy to keep in the first group. */
  keep?: string
  exclude?: readonly string[]
}

/** Scans both sides, compares them, and stages the first group in both places. */
async function setup({ local = LOCAL, drive: files = REMOTE, keep = KEEP, exclude }: Options = {}) {
  const disk = new FakeDisk(local)
  const localFiles = disk.attach(hashedFiles(local))
  const drive = createMemoryDrive(files)
  const index = new DriveIndex()
  for (const value of files) {
    const entry = readDriveEntry(value)
    if (entry.type === 'file') index.addFile(entry.file)
  }
  const driveFiles = index.toFileNodes('d1', 'ROOT')
  const cross = matchAcrossEnvironments(
    { localScanId: 's1', localFiles, driveScanId: 'd1', driveFiles },
    NOW,
  )
  const detection = detectDriveDuplicates('d1', driveFiles, NOW)

  const driveDatabase = createTestDatabase(() => factory, DRIVE_DATABASE_NAME)
  const crossPlans: StagingManager = new StagingManager(
    new IndexedDbStagingStore(createTestDatabase(() => factory, CROSS_DATABASE_NAME)),
    () => [{ source: 'google-drive', ...drivePlans.getState() }],
  )
  const drivePlans: StagingManager = new StagingManager(
    new IndexedDbStagingStore(driveDatabase),
    () => [{ source: 'cross', ...crossPlans.getState() }],
  )
  await Promise.all([crossPlans.load(), drivePlans.load()])
  await crossPlans.syncDetection({ scanId: cross.scanId, groups: cross.groups.both }, 'Media')
  await drivePlans.syncDetection(detection, 'me@example.com')
  const groupId = crossPlans.getState().session?.groups[0]?.id ?? ''
  crossPlans.retain(groupId, keep)
  for (const id of exclude ?? []) crossPlans.setFileExcluded(groupId, id, true)
  const isStaged = crossPlans.stage(groupId)

  const hashFile = vi.fn()
  const createHasher = () => {
    const hasher = createFileHasher(createHashingWorker, 4)
    return {
      ...hasher,
      hash: (file: File) => {
        hashFile(file.name)
        return hasher.hash(file)
      },
    }
  }
  const tokens = { getAccessToken: () => TOKEN, rejectToken: vi.fn() }
  const manager: DriveCleanupManager = new DriveCleanupManager({
    getOwnerId: () => TEST_OWNER,
    getPlan: () => {
      const { trashedIds } = manager.getState()
      const plan = (
        source: 'google-drive' | 'cross',
        plans: StagingManager,
        confirmed: Parameters<typeof buildDriveCleanupPlan>[0]['confirmed'],
      ) => {
        const { session } = plans.getState()
        return (
          session &&
          buildDriveCleanupPlan({ source, session, confirmed }, 'd1', 'me@example.com', trashedIds)
        )
      }
      return mergeDriveCleanupPlans([
        plan('google-drive', drivePlans, detection),
        plan('cross', crossPlans, { scanId: cross.scanId, groups: cross.groups.both }),
      ])
    },
    getAccess: () =>
      createDriveTrash(new DriveClient(tokens, drive.fetcher), tokens, drive.fetcher),
    createLocalVerifier: () =>
      createLocalMasterVerifier(createLocalCleanupAccess(disk.root()), createHasher),
    store: new IndexedDbDriveCleanupStore(driveDatabase),
    runExclusively: async (task) => {
      await task()
      return true
    },
  })
  const approve = (...ids: string[]): DriveCleanupApproval => {
    manager.select(ids, true)
    const approval = manager.prepareApproval()
    if (!approval) throw new Error('Nothing to approve')
    return { ...approval, approvedAt: NOW }
  }
  const run = async (...ids: string[]) => {
    await manager.start(approve(...ids))
    const { report, startError } = manager.getState()
    if (!report) throw new Error(`No report: ${startError}`)
    const results = Object.fromEntries(
      report.files.map(({ fileId, outcome, reason }) => [fileId, reason ?? outcome]),
    )
    return { ...report, results }
  }
  return {
    disk,
    drive,
    cross,
    crossPlans,
    drivePlans,
    groupId,
    isStaged,
    manager,
    hashFile,
    approve,
    run,
  }
}

describe('keeping a copy on this computer', () => {
  it('reads the local copy completely, then moves only the approved Drive file', async () => {
    const { disk, drive, hashFile, run } = await setup()
    const order: string[] = []
    disk.before = (operation, path) => order.push(`${operation} ${path}`)
    drive.hook.before = (id, method) => {
      order.push(`${method} ${id}`)
      return null
    }
    const report = await run('d1:x')
    expect(report.results).toEqual({ x: 'trashed' })
    expect(drive.trashed()).toEqual(['x'])
    expect(hashFile).toHaveBeenCalledTimes(1)
    // The last look at both copies comes right before the request.
    expect(order).toEqual(['open Films/a.mp4', 'GET x', 'open Films/a.mp4', 'PATCH x'])
  })

  it('never offers, changes or deletes a file on this computer', async () => {
    const { disk, drive, manager, run } = await setup()
    manager.select([KEEP, 's1:Films/a copy.mp4'], true)
    expect(manager.prepareApproval()).toBeNull()
    await run('d1:x', 'd1:y')
    expect(drive.trashed()).toEqual(['x', 'y'])
    expect(disk.log).toEqual([])
    expect(disk.paths()).toEqual(Object.keys(LOCAL).sort())
  })

  it.each<[string, (disk: FakeDisk) => void, string]>([
    ['is gone', (disk) => disk.files.delete('Films/a.mp4'), 'master-not-found'],
    ['has another size', (disk) => disk.write('Films/a.mp4', 'short'), 'master-changed'],
    ['has other content', (disk) => disk.write('Films/a.mp4', 'FILM CONTENT'), 'master-changed'],
    [
      'cannot be read',
      (disk) => {
        disk.before = () => {
          throw new DOMException('', 'NotAllowedError')
        }
      },
      'master-unreadable',
    ],
  ])('leaves the Drive file alone when the local copy %s', async (_, change, reason) => {
    const { disk, drive, run } = await setup()
    change(disk)
    const { files } = await run('d1:x', 'd1:y')
    expect(files).toMatchObject([
      { outcome: 'skipped', reason, attempts: 0 },
      { outcome: 'skipped', reason, attempts: 0 },
    ])
    expect(drive.patches()).toEqual([])
  })

  it('notices a local copy that changes while Google answers', async () => {
    const { disk, drive, run } = await setup()
    drive.hook.after = (id) => {
      if (id === 'x') disk.write('Films/a.mp4', 'FILM CONTENT')
      return null
    }
    expect((await run('d1:x')).results).toEqual({ x: 'master-changed' })
    expect(drive.patches()).toEqual([])
  })

  it('reads the local copy once for several Drive files, and again after a change', async () => {
    const { disk, drive, hashFile, run } = await setup()
    drive.hook.after = (id, method) => {
      if (id === 'x' && method === 'PATCH') disk.write('Films/a.mp4', FILM)
      return null
    }
    expect((await run('d1:x', 'd1:y')).results).toEqual({ x: 'trashed', y: 'trashed' })
    expect(hashFile).toHaveBeenCalledTimes(2)

    factory = new IDBFactory()
    const unchanged = await setup()
    await unchanged.run('d1:x', 'd1:y')
    expect(unchanged.hashFile).toHaveBeenCalledTimes(1)
  })

  it('checks SHA-256 of the local copy even if the group was matched by MD5', async () => {
    const drive = [remote('x', FILM, { sha256Checksum: undefined })]
    const { cross, run } = await setup({ drive })
    expect(cross.groups.both[0]?.fingerprint.algorithm).toBe('md5')
    expect((await run('d1:x')).results).toEqual({ x: 'trashed' })
  })

  it('is not satisfied by an MD5 when the SHA-256 differs from the scan', async () => {
    const disk = new FakeDisk({ a: FILM })
    const [file] = disk.attach(hashedFiles({ a: FILM }))
    if (!file) throw new Error('No file')
    const md5 = digest('md5', FILM)
    const verifier = createLocalMasterVerifier(createLocalCleanupAccess(disk.root()), () => ({
      hash: async () => ({ md5, sha256: 'f'.repeat(64) }),
      close: () => undefined,
    }))
    const fingerprint = { algorithm: 'md5', value: md5 } as const
    const check = { file, sizeBytes: FILM.length, fingerprint }
    expect(await verifier.verify(check, new AbortController().signal)).toBe('master-changed')
  })

  it('stops reading a large local file when the cleanup is cancelled', async () => {
    const { drive, disk, manager, run } = await setup()
    disk.before = () => manager.cancel()
    const { results, status } = await run('d1:x')
    expect(results).toEqual({ x: 'not-processed' })
    expect(status).toBe('cancelled')
    expect(drive.calls).toEqual([])
  })

  it('records the copy that was kept, and where it is', async () => {
    const { groupId, run } = await setup()
    const report = await run('d1:x')
    expect(report.masters).toMatchObject([{ groupId, fileId: KEEP, source: 'local' }])
    expect(report.files[0]).toMatchObject({
      fileId: 'x',
      groupId,
      masterFileId: KEEP,
      masterSource: 'local',
      masterPath: 'Films/a.mp4',
      outcome: 'trashed',
    })
    expect(Date.parse(report.files[0]?.finishedAt ?? '')).not.toBeNaN()
  })
})

describe('keeping a copy in Google Drive', () => {
  it('moves the other Drive copy, and leaves all local copies', async () => {
    const { disk, drive, hashFile, manager, run } = await setup({ keep: 'd1:x' })
    manager.select(['d1:x'], true)
    expect(manager.prepareApproval()).toBeNull()
    expect((await run('d1:y')).results).toEqual({ y: 'trashed' })
    expect(drive.trashed()).toEqual(['y'])
    expect(hashFile).not.toHaveBeenCalled()
    expect(disk.paths()).toEqual(Object.keys(LOCAL).sort())
  })

  it('offers nothing when only local copies are proposed for removal', async () => {
    const { manager } = await setup({ keep: 'd1:x', exclude: ['d1:y'] })
    manager.select(['d1:x', 'd1:y', KEEP], true)
    expect(manager.prepareApproval()).toBeNull()
  })
})

describe('plans for both kinds of groups', () => {
  const MIXED: Options = {
    drive: [...REMOTE, remote('p', 'other one'), remote('q', 'other one')],
  }

  async function setupMixed() {
    const world = await setup(MIXED)
    const other = world.drivePlans
      .getState()
      .session?.groups.find(({ files }) => files.some(({ id }) => id === 'd1:p'))
    world.drivePlans.retain(other?.id ?? '', 'd1:p')
    expect(world.drivePlans.stage(other?.id ?? '')).toBe(true)
    return world
  }

  it('cleans up both in one go, and goes on with one after a problem in the other', async () => {
    const { disk, drive, run } = await setupMixed()
    disk.files.delete('Films/a.mp4')
    const { results, status } = await run('d1:x', 'd1:q')
    expect(results).toEqual({ x: 'master-not-found', q: 'trashed' })
    expect(status).toBe('completed')
    expect(drive.trashed()).toEqual(['q'])
  })

  it('leaves the staging plans exactly as they were after a partial failure', async () => {
    const { drive, crossPlans, drivePlans, run, manager } = await setupMixed()
    drive.hook.before = (id, method) =>
      id === 'x' && method === 'PATCH' ? apiError(403, 'insufficientFilePermissions') : null
    const read = async () => {
      const open = (name: string) =>
        new IndexedDbStagingStore(createTestDatabase(() => factory, name)).load()
      return structuredClone([await open(CROSS_DATABASE_NAME), await open(DRIVE_DATABASE_NAME)])
    }
    const before = [structuredClone([crossPlans.getState(), drivePlans.getState()]), await read()]
    const { results } = await run('d1:x', 'd1:y', 'd1:q')
    expect(results).toEqual({ x: 'permission-denied', y: 'trashed', q: 'trashed' })
    expect([structuredClone([crossPlans.getState(), drivePlans.getState()]), await read()]).toEqual(
      before,
    )

    // The file that failed can be approved again. The ones that were moved cannot.
    manager.dismissReport()
    manager.select(['d1:x', 'd1:y', 'd1:q'], true)
    expect(manager.prepareApproval()?.files.map(({ id }) => id)).toEqual(['d1:x'])
  })

  it('offers nothing before the user has staged the group, whatever is recommended', async () => {
    const { crossPlans, groupId, drive, manager } = await setup()
    crossPlans.unstage(groupId)
    manager.select(['d1:x', 'd1:y'], true)
    expect(manager.prepareApproval()).toBeNull()
    crossPlans.reset(groupId)
    crossPlans.acceptRecommendation(groupId)
    manager.select(['d1:x', 'd1:y'], true)
    expect(manager.prepareApproval()).toBeNull()
    expect(drive.calls).toEqual([])
  })

  it('refuses a forged approval for a file of someone else', async () => {
    const drive = [remote('x', FILM), remote('y', FILM, { ownedByMe: false })]
    const world = await setup({ drive })
    const approval = world.approve('d1:x')
    const files = approval.files.map((file) => ({ ...file, id: 'd1:y' }))
    await world.manager.start({ ...approval, files })
    expect(world.manager.getState().startError).toContain('changed')
    expect(world.drive.calls).toEqual([])
  })

  it('does not take an approval over from one staging to the next', async () => {
    const { crossPlans, groupId, drive, manager, approve } = await setup()
    const approval = approve('d1:x')
    crossPlans.retain(groupId, 'd1:y')
    crossPlans.stage(groupId)
    await manager.start(approval)
    expect(manager.getState().startError).toContain('changed')
    expect(drive.calls).toEqual([])
  })

  it('offers nothing that another staged plan keeps, even if both were staged', async () => {
    const { crossPlans, cross } = await setup()
    const { session } = crossPlans.getState()
    const group = session?.groups[0]
    if (!session || !group) throw new Error('No plan')
    // As if another tab had staged the opposite at the same moment.
    const opposite: OtherPlans = {
      source: 'google-drive',
      isLoaded: true,
      otherSessions: [],
      session: {
        ...session,
        decisions: {
          [group.id]: {
            retainedFileId: 'd1:x',
            acceptedRecommendation: false,
            excludedFileIds: [KEEP, 's1:Films/a copy.mp4'],
            intent: 'staged',
            stagedAt: NOW,
            groupChanged: false,
          },
        },
      },
    }
    const confirmed = { scanId: cross.scanId, groups: cross.groups.both }
    const build = (otherPlans: readonly OtherPlans[]) =>
      buildDriveCleanupPlan(
        { source: 'cross', session, confirmed, otherPlans },
        'd1',
        'me@example.com',
        new Set(),
      )
    expect(build([])?.groups).toHaveLength(1)
    expect(build([opposite])).toMatchObject({ groups: [], unavailableGroups: 1 })
  })

  it('needs a comparison of this visit, not only a saved plan', async () => {
    const { crossPlans } = await setup()
    const { session } = crossPlans.getState()
    if (!session) throw new Error('No plan')
    const build = (scanId: string) =>
      buildDriveCleanupPlan(
        { source: 'cross', session, confirmed: { scanId, groups: [] } },
        'd1',
        'me@example.com',
        new Set(),
      )
    expect(build('s2+d1')).toBeNull()
    expect(build(session.scanId)).toMatchObject({ groups: [], unavailableGroups: 1 })
  })
})

describe('folders that look synced', () => {
  it.each([
    ['My Drive/Films/a.mp4', true],
    ['My Drive/Backup/Media/Films/a.mp4', true],
    ['My Drive/Other/Films/a.mp4', false],
    ['My Drive/a.mp4', false],
  ])('%s: %s', async (relativePath, expected) => {
    const { crossPlans, cross } = await setup()
    const { session } = crossPlans.getState()
    if (!session) throw new Error('No plan')
    const confirmed = { scanId: cross.scanId, groups: cross.groups.both }
    const plan = buildDriveCleanupPlan(
      { source: 'cross', session, confirmed },
      'd1',
      'me',
      new Set(),
    )
    const [group] = plan?.groups ?? []
    const [file] = group?.candidates ?? []
    if (!group || !file) throw new Error('No group')
    expect(looksSynced(group.master, { ...file, relativePath }, 'Media')).toBe(expected)
  })
})
