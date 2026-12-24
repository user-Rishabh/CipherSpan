import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DriveClient } from '@/adapters/google-drive/drive-client'
import { readDriveEntry } from '@/adapters/google-drive/drive-metadata'
import { createDriveTrash } from '@/adapters/google-drive/drive-trash'
import { DriveCleanupManager } from '@/core/drive-cleanup/drive-cleanup-manager'
import { buildDriveCleanupPlan } from '@/core/drive-cleanup/drive-cleanup-plan'
import type { DriveCleanupApproval } from '@/core/drive-cleanup/drive-cleanup-types'
import { detectDriveDuplicates } from '@/core/drive/drive-duplicates'
import { DriveIndex } from '@/core/drive/drive-index'
import { StagingManager } from '@/core/staging/staging-manager'
import { Database, DRIVE_DATABASE_NAME } from '@/storage/database'
import { IndexedDbDriveCleanupStore } from '@/storage/indexed-db-drive-cleanup-store'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { apiError, driveFile, json, TOKEN } from '@/test/fake-google'

vi.stubGlobal('IDBKeyRange', IDBKeyRange)

const NOW = '2026-12-25T10:00:00.000Z'

type Raw = Record<string, unknown>
type Reply = Response | Promise<Response | null> | null
type Handler = (fileId: string, method: string) => Reply

function raw(id: string, content = '1', changes: Raw = {}): Raw {
  return {
    ...driveFile(id, {
      md5Checksum: content.repeat(32),
      sha256Checksum: content.repeat(64),
      ...changes,
    }),
    capabilities: { canTrash: true },
  }
}

/** A Drive that exists only in memory. It refuses everything except reading and trashing. */
function createMemoryDrive(files: readonly Raw[]) {
  const state = new Map(files.map((file) => [String(file.id), { ...file }]))
  const calls: { method: string; id: string }[] = []
  const hook: { before?: Handler; after?: Handler } = {}

  const fetcher = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const method = init.method ?? 'GET'
    const id = decodeURIComponent(url.pathname.split('/files/')[1] ?? '')
    calls.push({ method, id })
    expect(new Headers(init.headers).get('Authorization')).toBe(`Bearer ${TOKEN}`)
    const early = await hook.before?.(id, method)
    if (early) return early
    init.signal?.throwIfAborted()
    const file = state.get(id)
    if (!file) return apiError(404, 'notFound')
    if (method === 'PATCH') {
      expect(JSON.parse(String(init.body))).toEqual({ trashed: true })
      expect(url.searchParams.has('supportsAllDrives')).toBe(false)
      if (file.driveId) return apiError(404, 'notFound')
      file.trashed = true
    } else if (method !== 'GET') {
      throw new Error(`Forbidden method ${method}`)
    }
    return (await hook.after?.(id, method)) ?? json(file)
  }
  return {
    state,
    calls,
    hook,
    fetcher: fetcher as typeof fetch,
    patch: (id: string, changes: Raw) => state.set(id, { ...state.get(id), ...changes }),
    trashed: () => [...state.values()].filter((file) => file.trashed).map((file) => file.id),
    patches: () => calls.filter(({ method }) => method === 'PATCH').map(({ id }) => id),
  }
}

const THREE = [raw('a'), raw('b'), raw('c')]
const TWO_GROUPS = [...THREE, raw('x', '2', { size: '5' }), raw('y', '2', { size: '5' })]

let factory: IDBFactory

beforeEach(() => {
  factory = new IDBFactory()
})
afterEach(() => {
  vi.useRealTimers()
})

/** Scans, compares and stages every group, keeping its first file. */
async function setup(files: readonly Raw[] = THREE) {
  const drive = createMemoryDrive(files)
  const index = new DriveIndex()
  for (const value of files) {
    const entry = readDriveEntry(value)
    if (entry.type === 'file') index.addFile(entry.file)
  }
  const detection = detectDriveDuplicates('s1', index.toFileNodes('s1', 'ROOT'), NOW)
  const database = new Database(() => factory, DRIVE_DATABASE_NAME)
  const staging = new StagingManager(new IndexedDbStagingStore(database))
  await staging.syncDetection(detection, 'me@example.com')
  for (const group of staging.getState().session?.groups ?? []) {
    staging.retain(group.id, group.files[0]?.id ?? '')
    staging.stage(group.id)
  }

  const tokens = { isValid: true, getAccessToken: () => TOKEN, rejectToken: vi.fn() }
  const store = new IndexedDbDriveCleanupStore(database)
  const open = () => {
    const manager: DriveCleanupManager = new DriveCleanupManager({
      getPlan: () => {
        const { session } = staging.getState()
        const { trashedIds } = manager.getState()
        return session && buildDriveCleanupPlan(session, detection, 'me@example.com', trashedIds)
      },
      getAccess: () =>
        tokens.isValid
          ? createDriveTrash(new DriveClient(tokens, drive.fetcher), tokens, drive.fetcher)
          : null,
      store,
      runExclusively: async (task) => {
        await task()
        return true
      },
    })
    return manager
  }
  const manager = open()
  const approve = (...ids: string[]): DriveCleanupApproval => {
    manager.select(
      ids.map((id) => `s1:${id}`),
      true,
    )
    const approval = manager.prepareApproval()
    if (!approval) throw new Error('Nothing to approve')
    return { ...approval, approvedAt: NOW }
  }
  const run = async (...ids: string[]) => {
    await manager.start(approve(...ids))
    return report()
  }
  const report = () => {
    const { report } = manager.getState()
    if (!report) throw new Error(`No report: ${manager.getState().startError}`)
    return {
      ...report,
      results: Object.fromEntries(
        report.files.map(({ fileId, outcome, reason }) => [fileId, reason ?? outcome]),
      ),
    }
  }
  return { drive, staging, detection, tokens, store, manager, open, approve, run, report }
}

describe('moving files to the trash', () => {
  it('moves approved files, and only those, after checking them and the master', async () => {
    const { drive, run } = await setup()
    const report = await run('b')
    expect(report.results).toEqual({ b: 'trashed' })
    expect(drive.trashed()).toEqual(['b'])
    expect(drive.calls).toEqual([
      { method: 'GET', id: 'a' },
      { method: 'GET', id: 'b' },
      { method: 'PATCH', id: 'b' },
    ])
    expect(drive.state.size).toBe(3)
  })

  it('handles several groups and never touches a master', async () => {
    const { drive, run } = await setup(TWO_GROUPS)
    const { results, status } = await run('b', 'c', 'y')
    expect(results).toEqual({ b: 'trashed', c: 'trashed', y: 'trashed' })
    expect(status).toBe('completed')
    expect(drive.trashed().sort()).toEqual(['b', 'c', 'y'])
  })

  it('works on at most three files at once', async () => {
    const files = Array.from({ length: 8 }, (_, group) => {
      const size = String(100 + group)
      return [raw(`m${group}`, '1', { size }), raw(`n${group}`, '1', { size })]
    }).flat()
    const { drive, run, manager } = await setup(files)
    let most = 0
    drive.hook.before = async () => {
      most = Math.max(most, manager.getState().progress?.current.length ?? 0)
      await new Promise((resolve) => setTimeout(resolve, 1))
      return null
    }
    const { totals } = await run(...Array.from({ length: 8 }, (_, group) => `n${group}`))
    expect(totals.trashedFiles).toBe(8)
    expect(most).toBe(3)
  })

  it('works for files matched by MD5', async () => {
    const none = { sha256Checksum: undefined }
    const { run } = await setup([raw('a', '1', none), raw('b', '1', none)])
    expect((await run('b')).results).toEqual({ b: 'trashed' })
  })
})

describe('approval', () => {
  it('does nothing without the final approval', async () => {
    const { drive, manager } = await setup()
    manager.select(['s1:b', 's1:c'], true)
    expect(manager.prepareApproval()?.files).toHaveLength(2)
    expect(drive.calls).toEqual([])
  })

  it('selects nothing on its own, and never a master or an unknown file', async () => {
    const { manager } = await setup()
    expect(manager.prepareApproval()).toBeNull()
    manager.select(['s1:a', 's1:zzz'], true)
    expect(manager.prepareApproval()).toBeNull()
  })

  it.each([
    ['a master', (id: string) => id.replace('s1:b', 's1:a')],
    ['an unknown file', (id: string) => id.replace('s1:b', 's1:q')],
  ])('refuses a forged approval for %s', async (_, forge) => {
    const { drive, manager, approve } = await setup()
    const approval = approve('b')
    const files = approval.files.map((file) => ({ ...file, id: forge(file.id) }))
    await manager.start({ ...approval, files })
    expect(manager.getState().startError).toContain('changed')
    expect(drive.calls).toEqual([])
  })

  it('refuses an approval that names a file twice or belongs to another scan', async () => {
    const { drive, manager, approve } = await setup()
    const approval = approve('b')
    await manager.start({ ...approval, files: [...approval.files, ...approval.files] })
    await manager.start({ ...approval, scanId: 's0' })
    expect(drive.calls).toEqual([])
  })

  it('lapses when another master is chosen or the group is unstaged', async () => {
    const { drive, staging, manager, approve } = await setup()
    const approval = approve('b')
    const groupId = staging.getState().session?.groups[0]?.id ?? ''
    staging.retain(groupId, 's1:c')
    await manager.start(approval)
    staging.stage(groupId)
    await manager.start(approval)
    expect(drive.calls).toEqual([])
    expect(manager.prepareApproval()).toBeNull()
  })

  it('is checked again before each file', async () => {
    const { drive, staging, run } = await setup()
    drive.hook.after = (id, method) => {
      if (id === 'b' && method === 'PATCH') {
        staging.unstage(staging.getState().session?.groups[0]?.id ?? '')
      }
      return null
    }
    expect((await run('b', 'c')).results).toEqual({ b: 'trashed', c: 'not-approved' })
  })

  it('needs cleanup access', async () => {
    const { drive, manager, tokens, approve } = await setup()
    tokens.isValid = false
    await manager.start(approve('b'))
    expect(manager.getState().startError).toContain('not on')
    expect(drive.calls).toEqual([])
  })

  it('does not offer files of other people', async () => {
    const { manager } = await setup([raw('a'), raw('b', '1', { ownedByMe: false }), raw('c')])
    manager.select(['s1:b', 's1:c'], true)
    expect(manager.prepareApproval()?.files.map(({ id }) => id)).toEqual(['s1:c'])
  })

  it('ignores a saved plan that belongs to another scan', async () => {
    const { staging, detection } = await setup()
    const { session } = staging.getState()
    if (!session) throw new Error('No session')
    const other = { ...detection, scanId: 's2' }
    expect(buildDriveCleanupPlan(session, other, 'me', new Set())).toBeNull()
    const empty = { ...detection, groups: [] }
    expect(buildDriveCleanupPlan(session, empty, 'me', new Set())).toMatchObject({
      groups: [],
      unavailableGroups: 1,
    })
  })
})

describe('checks before each file', () => {
  it.each<[string, string, Raw | null, string]>([
    ['size', 'b', { size: '1025' }, 'size-changed'],
    ['size missing', 'b', { size: undefined }, 'size-changed'],
    ['SHA-256', 'b', { sha256Checksum: '9'.repeat(64) }, 'checksum-changed'],
    ['MD5 only', 'b', { md5Checksum: '9'.repeat(32) }, 'checksum-changed'],
    ['checksum missing', 'b', { sha256Checksum: undefined }, 'checksum-missing'],
    ['already trashed', 'b', { trashed: true }, 'already-trashed'],
    ['missing', 'b', null, 'not-found'],
    ['type', 'b', { mimeType: 'application/vnd.google-apps.document' }, 'type-changed'],
    ['owner', 'b', { ownedByMe: false }, 'not-owner'],
    ['shared drive', 'b', { driveId: 'D1', ownedByMe: undefined }, 'shared-drive'],
    ['capability', 'b', { capabilities: { canTrash: false } }, 'cannot-trash'],
    ['capability unknown', 'b', { capabilities: undefined }, 'cannot-trash'],
    ['master missing', 'a', null, 'master-not-found'],
    ['master trashed', 'a', { trashed: true }, 'master-trashed'],
    ['master size', 'a', { size: '9' }, 'master-changed'],
    ['master content', 'a', { sha256Checksum: '9'.repeat(64) }, 'master-changed'],
    ['master checksum missing', 'a', { sha256Checksum: undefined }, 'master-unverifiable'],
  ])('skips the file: %s', async (_, id, changes, reason) => {
    const { drive, run } = await setup([raw('a'), raw('b')])
    if (changes) drive.patch(id, changes)
    else drive.state.delete(id)
    const { files, totals } = await run('b')
    expect(files[0]).toMatchObject({ outcome: 'skipped', reason, attempts: 0 })
    expect(totals).toMatchObject({ skippedFiles: 1, trashedFiles: 0, trashedBytes: 0 })
    expect(drive.patches()).toEqual([])
  })

  it('does not rely on names', async () => {
    const { drive, run } = await setup([raw('a'), raw('b')])
    drive.patch('b', { name: 'renamed.pdf', parents: ['elsewhere'] })
    expect((await run('b')).results).toEqual({ b: 'trashed' })
  })

  it('never builds an address from an unusual ID', async () => {
    const { drive, run } = await setup([raw('a'), raw('b/../../about')])
    expect((await run('b/../../about')).files[0]).toMatchObject({ outcome: 'failed' })
    expect(drive.patches()).toEqual([])
  })
})

describe('problems while moving', () => {
  it('goes on after Google refuses one file', async () => {
    const { drive, run } = await setup(TWO_GROUPS)
    drive.hook.before = (id, method) =>
      id === 'b' && method === 'PATCH' ? apiError(403, 'insufficientFilePermissions') : null
    const { results, status, totals } = await run('b', 'c', 'y')
    expect(results).toEqual({ b: 'permission-denied', c: 'trashed', y: 'trashed' })
    expect(status).toBe('completed')
    expect(totals).toMatchObject({ approvedFiles: 3, trashedFiles: 2, failedFiles: 1 })
    expect(drive.patches().filter((id) => id === 'b')).toHaveLength(1)
  })

  it('stops when cleanup access is withdrawn', async () => {
    const { drive, run, tokens } = await setup()
    drive.hook.before = (_, method) => (method === 'PATCH' ? apiError(401, 'authError') : null)
    const { results, status, stopMessage } = await run('b', 'c')
    expect(results).toEqual({ b: 'sign-in-expired', c: 'not-processed' })
    expect(status).toBe('stopped')
    expect(stopMessage).toContain('withdrawn')
    expect(tokens.rejectToken).toHaveBeenCalledWith(TOKEN)
    expect(drive.trashed()).toEqual([])
  })

  it('checks everything again before it repeats a request after a rate limit', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { drive, manager, approve, report } = await setupWithTimers()
    let isFirst = true
    drive.hook.before = (_, method) => {
      if (method !== 'PATCH' || !isFirst) return null
      isFirst = false
      return apiError(429, 'rateLimitExceeded')
    }
    await finish(manager.start(approve('b')))
    expect(report().files[0]).toMatchObject({ outcome: 'trashed', attempts: 2 })
    expect(drive.calls.map(({ method, id }) => `${method} ${id}`)).toEqual([
      ...['GET a', 'GET b', 'PATCH b'],
      'GET b',
      ...['GET a', 'GET b', 'PATCH b'],
    ])
  })

  it('does not repeat a request if the file changed meanwhile', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { drive, manager, approve, report } = await setupWithTimers()
    drive.hook.before = (id, method) => {
      if (method !== 'PATCH') return null
      drive.patch(id, { sha256Checksum: '9'.repeat(64) })
      return apiError(503, 'backendError')
    }
    await finish(manager.start(approve('b')))
    expect(report().results).toEqual({ b: 'checksum-changed' })
    expect(drive.patches()).toHaveLength(1)
  })

  it('gives up after three attempts and stops the cleanup', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { drive, manager, approve, report } = await setupWithTimers()
    drive.hook.before = (_, method) =>
      method === 'PATCH' ? apiError(429, 'rateLimitExceeded') : null
    await finish(manager.start(approve('b', 'c')))
    expect(report().results).toEqual({ b: 'rate-limited', c: 'not-processed' })
    expect(report().status).toBe('stopped')
    expect(drive.patches()).toEqual(['b', 'b', 'b'])
  })

  it('recognizes a move whose answer was lost, without asking again', async () => {
    const { drive, run } = await setup()
    drive.hook.after = (_, method) =>
      method === 'PATCH' ? Promise.reject(new TypeError('Failed to fetch')) : null
    const { results } = await run('b')
    expect(results).toEqual({ b: 'trashed' })
    expect(drive.patches()).toEqual(['b'])
  })

  it('admits that it does not know, and does not offer the file again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { drive, manager, approve, report } = await setupWithTimers()
    let isOffline = false
    drive.hook.before = (_, method) => {
      if (method === 'PATCH') isOffline = true
      return isOffline ? Promise.reject(new TypeError('Failed to fetch')) : null
    }
    await finish(manager.start(approve('b', 'c')))
    const { files, totals, status } = report()
    expect(files.map(({ outcome }) => outcome)).toEqual(['unknown', 'not-processed'])
    expect(totals).toMatchObject({ trashedFiles: 0, trashedBytes: 0, unknownFiles: 1 })
    expect(status).toBe('stopped')
    manager.dismissReport()
    manager.select(['s1:b'], true)
    expect(manager.prepareApproval()).toBeNull()
  })

  it('does not believe an answer that does not confirm the move', async () => {
    const { drive, run } = await setup([raw('a'), raw('b')])
    drive.hook.before = (id, method) => {
      if (method !== 'PATCH') return null
      drive.patch(id, { trashed: true })
      return json({ id: 'other', trashed: true })
    }
    // The state afterwards decides, not the answer.
    expect((await run('b')).files[0]).toMatchObject({ outcome: 'trashed', attempts: 1 })
    expect(drive.calls.at(-1)).toEqual({ method: 'GET', id: 'b' })
  })

  async function setupWithTimers() {
    // The database needs real time to set up.
    vi.useRealTimers()
    const result = await setup()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    return result
  }

  async function finish(done: Promise<void>) {
    let isDone = false
    void done.then(() => {
      isDone = true
    })
    while (!isDone) {
      await vi.advanceTimersByTimeAsync(1_000)
      await new Promise((resolve) => setImmediate(resolve))
    }
  }
})

describe('cancelling', () => {
  it('finishes the current request and leaves the rest alone', async () => {
    const { drive, manager, run } = await setup()
    drive.hook.before = (_, method) => {
      if (method === 'PATCH') manager.cancel()
      return null
    }
    const { results, status } = await run('b', 'c')
    expect(results).toEqual({ b: 'trashed', c: 'not-processed' })
    expect(status).toBe('cancelled')
    expect(drive.patches()).toEqual(['b'])
  })

  it('does not send a request after a cancel during the check', async () => {
    const { drive, manager, run } = await setup()
    drive.hook.before = (id) => {
      if (id === 'b') manager.cancel()
      return null
    }
    expect((await run('b')).results).toEqual({ b: 'not-processed' })
    expect(drive.patches()).toEqual([])
  })

  it('notices a cancel that arrives with the last answer before the request', async () => {
    const { drive, manager, run } = await setup()
    drive.hook.after = (id) => {
      if (id === 'b') manager.cancel()
      return null
    }
    expect((await run('b')).results).toEqual({ b: 'not-processed' })
    expect(drive.patches()).toEqual([])
  })
})

describe('repeated execution', () => {
  it('refuses a master that a cleanup has moved to the trash', async () => {
    const { drive, staging, manager, run } = await setup()
    await run('b')
    manager.dismissReport()
    const groupId = staging.getState().session?.groups[0]?.id ?? ''
    staging.retain(groupId, 's1:b')
    staging.stage(groupId)
    manager.select(['s1:a', 's1:c'], true)
    expect(manager.prepareApproval()).toBeNull()
    expect(drive.trashed()).toEqual(['b'])
  })

  it('uses an approval once and does not offer trashed files again', async () => {
    const { drive, manager, approve, open } = await setup()
    const approval = approve('b')
    await Promise.all([manager.start(approval), manager.start(approval)])
    await manager.start(approval)
    expect(drive.patches()).toEqual(['b'])

    manager.dismissReport()
    manager.select(['s1:b'], true)
    expect(manager.prepareApproval()).toBeNull()

    const reloaded = open()
    await reloaded.load()
    reloaded.select(['s1:b'], true)
    expect(reloaded.prepareApproval()).toBeNull()
  })

  it('does not run while another tab does', async () => {
    const { drive, approve, store } = await setup()
    const approval = approve('b')
    const { staging, detection } = await setup()
    const manager = new DriveCleanupManager({
      getPlan: () => {
        const { session } = staging.getState()
        return session && buildDriveCleanupPlan(session, detection, 'me', new Set())
      },
      getAccess: () => ({ read: vi.fn(), moveToTrash: vi.fn() }),
      store,
      runExclusively: async () => false,
    })
    const files = approval.files.map((file) => ({
      ...file,
      approvalKey: `${staging.getState().session?.decisions[file.groupId]?.stagedAt}|s1:a`,
    }))
    await manager.start({ ...approval, files })
    expect(manager.getState()).toMatchObject({ status: 'idle', progress: null })
    expect(manager.getState().startError).toContain('Another tab')
    expect(drive.calls).toEqual([])
  })
})

describe('report', () => {
  it('states what happened, and that nothing was deleted permanently', async () => {
    const { drive, run } = await setup(TWO_GROUPS)
    drive.patch('c', { size: '7' })
    const report = await run('b', 'c', 'y')
    expect(report).toMatchObject({
      schema: 'cipherspan-drive-cleanup-report',
      account: 'me@example.com',
      status: 'completed',
      approval: { approvedAt: NOW, fileCount: 3, totalBytes: 2 * 1024 + 5 },
      totals: {
        approvedFiles: 3,
        trashedFiles: 2,
        skippedFiles: 1,
        failedFiles: 0,
        unknownFiles: 0,
        notProcessedFiles: 0,
        permanentlyDeletedFiles: 0,
        estimatedRecoveryBytes: 2 * 1024 + 5,
        trashedBytes: 1024 + 5,
      },
    })
    expect(report.masters.map(({ fileId }) => fileId).sort()).toEqual(['a', 'x'])
    expect(report.files[0]).toMatchObject({
      fileId: 'b',
      relativePath: 'My Drive/b.pdf',
      masterFileId: 'a',
      fingerprint: { algorithm: 'sha256', value: '1'.repeat(64) },
      outcome: 'trashed',
    })
    expect(report.notice).toContain('did not permanently delete')
    expect(JSON.stringify(report)).not.toContain(TOKEN)
  })

  it('is saved, and shows a cleanup that was cut off', async () => {
    const { drive, manager, approve, store } = await setup()
    // The page dies while the request is on its way.
    drive.hook.before = (_, method) =>
      method === 'PATCH' ? new Promise<Response>(() => undefined) : null
    void manager.start(approve('b', 'c'))
    await vi.waitFor(() => expect(drive.patches()).toEqual(['b']))
    const [report] = await store.load()
    expect(report?.status).toBe('interrupted')
    expect(report?.files.map(({ outcome }) => outcome)).toEqual(['unknown', 'not-processed'])
  })

  it('moves nothing if the record cannot be saved', async () => {
    const { drive, manager, store, approve } = await setup()
    vi.spyOn(store, 'saveFiles').mockRejectedValue(new Error('full'))
    await manager.start(approve('b'))
    expect(manager.getState().startError).toContain('nothing was moved')
    expect(drive.calls).toEqual([])
  })

  it('stops before the next request if the record cannot be saved any more', async () => {
    const { drive, manager, store, approve, report } = await setup()
    const save = store.saveFiles.bind(store)
    let count = 0
    vi.spyOn(store, 'saveFiles').mockImplementation((...args) =>
      (count += 1) > 1 ? Promise.reject(new Error('full')) : save(...args),
    )
    await manager.start(approve('b', 'c'))
    expect(drive.patches()).toEqual([])
    expect(report()).toMatchObject({ status: 'stopped' })
    expect(report().results).toEqual({ b: 'not-processed', c: 'not-processed' })
  })
})
