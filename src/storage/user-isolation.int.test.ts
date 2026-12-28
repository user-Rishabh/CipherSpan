import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CleanupManager } from '@/core/cleanup/cleanup-manager'
import { createReport } from '@/core/cleanup/cleanup-report'
import { DriveCleanupManager } from '@/core/drive-cleanup/drive-cleanup-manager'
import { createDriveReport } from '@/core/drive-cleanup/drive-cleanup-report'
import { createLocalMasterVerifier } from '@/core/drive-cleanup/local-master-verifier'
import { StagingManager } from '@/core/staging/staging-manager'
import { createReportExport } from '@/lib/report-export'
import {
  Database,
  DATABASE_NAME,
  DRIVE_DATABASE_NAME,
  getDatabaseName,
  STORES,
  toPromise,
} from '@/storage/database'
import { IndexedDbCleanupStore } from '@/storage/indexed-db-cleanup-store'
import { IndexedDbDriveCleanupStore } from '@/storage/indexed-db-drive-cleanup-store'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { moveRecords } from '@/storage/ownership'
import { detection } from '@/test/staging-fixtures'
import type {
  CleanupFileRecord,
  CleanupSession,
  DriveCleanupFileRecord,
  DriveCleanupSession,
} from '@/types'

vi.stubGlobal('IDBKeyRange', IDBKeyRange)

const X = 'google:1001'
const Y = 'google:2002'
const NOW = '2026-12-26T10:00:00.000Z'

const session = (ownerId: string, sessionId: string): CleanupSession => ({
  ownerId,
  sessionId,
  scanId: 's1',
  rootName: `Folder of ${ownerId}`,
  status: 'completed',
  stopMessage: null,
  startedAt: NOW,
  finishedAt: NOW,
  approval: { approvedAt: NOW, fileCount: 1, totalBytes: 4 },
  retainedFiles: [],
})

const file = (name: string): CleanupFileRecord => ({
  fileId: `s1:${name}`,
  groupId: 'g1',
  order: 0,
  name,
  relativePath: `Private/${name}`,
  sizeBytes: 4,
  sha256: 'a'.repeat(64),
  retainedPath: 'Private/kept.txt',
  outcome: 'deleted',
  reason: null,
  temporaryName: null,
  finishedAt: NOW,
})

const driveSession = (ownerId: string, sessionId: string): DriveCleanupSession => ({
  ownerId,
  sessionId,
  scanId: 'd1',
  account: `${ownerId}@example.com`,
  status: 'completed',
  stopMessage: null,
  startedAt: NOW,
  finishedAt: NOW,
  approval: { approvedAt: NOW, fileCount: 1, totalBytes: 4 },
  masters: [],
})

const driveRecord = (name: string): DriveCleanupFileRecord => ({
  fileId: `id-${name}`,
  scanFileId: `d1:${name}`,
  groupId: 'g1',
  order: 0,
  name,
  relativePath: `My Drive/${name}`,
  sizeBytes: 4,
  fingerprint: { algorithm: 'md5', value: 'b'.repeat(32) },
  masterFileId: 'm',
  masterPath: 'My Drive/kept.txt',
  outcome: 'trashed',
  reason: null,
  attempts: 1,
  finishedAt: NOW,
})

let factory: IDBFactory

beforeEach(() => {
  factory = new IDBFactory()
})

/** The parts of the app that keep data, in one browser and with one owner at a time. */
function openBrowser() {
  let ownerId: string | null = null
  const getOwnerId = () => ownerId
  const database = new Database(() => factory, DATABASE_NAME, getOwnerId)
  const driveDatabase = new Database(() => factory, DRIVE_DATABASE_NAME, getOwnerId)
  const stores = {
    local: new IndexedDbCleanupStore(database),
    drive: new IndexedDbDriveCleanupStore(driveDatabase),
    staging: new IndexedDbStagingStore(database),
  }
  const local = new CleanupManager({
    getOwnerId,
    getPlan: () => null,
    getAccess: () => null,
    createHasher: () => ({ hash: vi.fn(), close: () => undefined }),
    store: stores.local,
  })
  const drive = new DriveCleanupManager({
    getOwnerId,
    getPlan: () => null,
    getAccess: () => null,
    createLocalVerifier: () => createLocalMasterVerifier(null, vi.fn()),
    store: stores.drive,
    runExclusively: async () => false,
  })
  const staging = new StagingManager(stores.staging)
  const managers = [local, drive, staging]
  const setOwner = (next: string | null) => {
    ownerId = next
    for (const manager of managers) manager.forget()
  }
  return {
    stores,
    local,
    drive,
    staging,
    setOwner,
    signIn: async (next: string) => {
      setOwner(next)
      await Promise.all(managers.map((manager) => manager.load()))
    },
    signOut: () => setOwner(null),
    /** Everything a page could show, as text. */
    read: () => JSON.stringify(managers.map((manager) => manager.getState())),
  }
}

type Browser = ReturnType<typeof openBrowser>

async function createHistory({ stores, staging }: Browser, ownerId: string, name: string) {
  await stores.local.saveSession(session(ownerId, `local-${name}`))
  await stores.local.saveFiles(`local-${name}`, [file(`${name}.txt`)])
  await stores.drive.saveSession(driveSession(ownerId, `drive-${name}`))
  await stores.drive.saveFiles(`drive-${name}`, [driveRecord(`${name}.pdf`)])
  await staging.syncDetection(detection({ [`${name}-1`]: 'x', [`${name}-2`]: 'x' }), name)
}

describe('two accounts in one browser', () => {
  it('shows each user only their own records, also after signing in again', async () => {
    const browser = openBrowser()
    await browser.signIn(X)
    await createHistory(browser, X, 'xavier')
    await browser.signIn(X)
    expect(browser.read()).toContain('xavier.txt')

    browser.signOut()
    expect(browser.read()).not.toContain('xavier')

    await browser.signIn(Y)
    expect(browser.local.getState().pastReports).toEqual([])
    expect(browser.drive.getState().pastReports).toEqual([])
    expect(browser.staging.getState()).toMatchObject({ session: null, otherSessions: [] })
    expect(browser.read()).not.toContain('xavier')
    await createHistory(browser, Y, 'yasmin')

    browser.signOut()
    await browser.signIn(X)
    expect(browser.local.getState().pastReports.map((report) => report.sessionId)).toEqual([
      'local-xavier',
    ])
    expect(browser.drive.getState().pastReports.map((report) => report.sessionId)).toEqual([
      'drive-xavier',
    ])
    expect(browser.staging.getState().session?.rootName).toBe('xavier')
    expect(browser.read()).not.toContain('yasmin')
  })

  it('drops an answer that arrives after the user has changed', async () => {
    const browser = openBrowser()
    await browser.signIn(X)
    await createHistory(browser, X, 'xavier')

    // X signs in again, and Y takes over while the records of X are still being read.
    const first = browser.signIn(X)
    const second = browser.signIn(Y)
    const seen: string[] = []
    const watch = [browser.local, browser.drive, browser.staging].map((manager) =>
      manager.subscribe(() => seen.push(browser.read())),
    )
    await Promise.all([first, second])
    await new Promise((resolve) => setTimeout(resolve, 5))
    watch.forEach((stop) => stop())
    expect([...seen, browser.read()].join()).not.toContain('xavier')
    expect(browser.staging.getState().isLoaded).toBe(true)
  })

  it('does not add a comparison of the earlier user to the plans of the next', async () => {
    const browser = openBrowser()
    browser.setOwner(X)
    const late = browser.staging.syncDetection(detection({ a: 'x', b: 'x' }), 'xavier')
    await browser.signIn(Y)
    await late
    expect(browser.read()).not.toContain('xavier')
    await browser.signIn(Y)
    expect(browser.staging.getState().session).toBeNull()
  })

  it('cannot change or delete a record of someone else, even with its ID', async () => {
    const browser = openBrowser()
    await browser.signIn(X)
    await createHistory(browser, X, 'xavier')
    await browser.signIn(Y)

    await browser.local.deleteReport('local-xavier')
    await browser.drive.deleteReport('drive-xavier')
    await expect(browser.stores.local.deleteSession('local-xavier')).rejects.toThrow()
    await expect(browser.stores.drive.deleteSession('drive-xavier')).rejects.toThrow()
    await expect(browser.stores.local.saveFiles('local-xavier', [file('y')])).rejects.toThrow()
    await expect(
      browser.stores.drive.saveFiles('drive-xavier', [driveRecord('y')]),
    ).rejects.toThrow()
    await expect(browser.stores.local.saveSession(session(X, 'new'))).rejects.toThrow()
    await expect(browser.stores.drive.saveSession(driveSession(X, 'new'))).rejects.toThrow()
    await browser.stores.staging.deleteSession('s1')

    await browser.signIn(X)
    expect(browser.local.getState().pastReports[0]?.files).toHaveLength(1)
    expect(browser.drive.getState().pastReports[0]?.files).toHaveLength(1)
    expect(browser.staging.getState().session?.rootName).toBe('xavier')
  })

  it('reads and writes nothing while nobody is signed in', async () => {
    const { stores, local, drive } = openBrowser()
    await expect(stores.local.load()).rejects.toThrow('Nobody is signed in')
    await expect(stores.drive.load()).rejects.toThrow('Nobody is signed in')
    await expect(stores.staging.load()).rejects.toThrow('Nobody is signed in')
    await expect(stores.local.saveSession(session(X, 'a'))).rejects.toThrow()
    const approval = { approvedAt: NOW, scanId: 's1', files: [], totalBytes: 0 }
    await local.start(approval)
    await drive.start(approval)
    expect(local.getState().startError).toContain('signed out')
    expect(drive.getState().startError).toContain('signed out')
    expect(await factory.databases()).toEqual([])
  })

  it('keeps a database for each user, with the owner on every record', async () => {
    const browser = openBrowser()
    await browser.signIn(X)
    await createHistory(browser, X, 'xavier')
    await browser.signIn(Y)
    await createHistory(browser, Y, 'yasmin')
    const names = (await factory.databases()).map(({ name }) => name).sort()
    expect(names).toEqual(
      [DATABASE_NAME, DRIVE_DATABASE_NAME]
        .flatMap((name) => [getDatabaseName(name, X), getDatabaseName(name, Y)])
        .sort(),
    )
    for (const [ownerId, other] of [
      [X, 'yasmin'],
      [Y, 'xavier'],
    ] as const) {
      for (const base of [DATABASE_NAME, DRIVE_DATABASE_NAME]) {
        const rows = await readRaw(getDatabaseName(base, ownerId))
        expect(rows.length).toBeGreaterThan(0)
        expect(rows.every((row) => row.ownerId === ownerId)).toBe(true)
        expect(JSON.stringify(rows)).not.toContain(other)
      }
    }
  })

  it('does not trust a record in the right database that names another owner', async () => {
    const browser = openBrowser()
    await browser.signIn(Y)
    await createHistory(browser, Y, 'yasmin')
    const database = await toPromise(factory.open(getDatabaseName(DATABASE_NAME, Y)))
    const writing = database.transaction(
      [STORES.cleanupSessions, STORES.stagingSessions],
      'readwrite',
    )
    writing.objectStore(STORES.cleanupSessions).put(session(X, 'smuggled'))
    writing
      .objectStore(STORES.stagingSessions)
      .put({ schemaVersion: 1, scanId: 'smuggled', createdAt: NOW, groups: [], ownerId: X })
    writing.commit()
    database.close()
    await browser.signIn(Y)
    expect(browser.read()).not.toContain('smuggled')
  })

  it('shows records from before there were owners to nobody', async () => {
    const old = await toPromise(factory.open(DATABASE_NAME, 1))
    old.close()
    const browser = openBrowser()
    await browser.signIn(X)
    const { ownerId: _owner, ...unowned } = session(X, 'unowned')
    expect(_owner).toBe(X)
    const database = await toPromise(factory.open(getDatabaseName(DATABASE_NAME, X)))
    const writing = database.transaction(STORES.cleanupSessions, 'readwrite')
    writing.objectStore(STORES.cleanupSessions).put(unowned)
    writing.commit()
    database.close()
    await browser.signIn(X)
    expect(browser.local.getState().pastReports).toEqual([])
  })

  async function readRaw(name: string): Promise<{ ownerId?: unknown }[]> {
    const database = await toPromise(factory.open(name))
    const names = [...database.objectStoreNames]
    const reading = database.transaction(names, 'readonly')
    const rows = await Promise.all(
      names.map((store) => toPromise<{ ownerId?: unknown }[]>(reading.objectStore(store).getAll())),
    )
    database.close()
    return rows.flat()
  }
})

describe('going on with an account', () => {
  const GUEST = 'guest:0f0e0d0c-0000-4000-8000-000000000000'

  it('hands the records of the guest to the account and leaves none behind', async () => {
    const browser = openBrowser()
    await browser.signIn(X)
    await createHistory(browser, X, 'xavier')
    await browser.signIn(GUEST)
    expect(browser.read()).not.toContain('xavier')
    await browser.stores.local.saveSession(session(GUEST, 'as-guest'))
    await browser.stores.local.saveFiles('as-guest', [file('guest.txt')])
    await moveRecords(
      factory,
      getDatabaseName(DATABASE_NAME, GUEST),
      getDatabaseName(DATABASE_NAME, X),
      X,
    )
    await browser.signIn(X)
    const reports = browser.local.getState().pastReports
    expect(reports.map((report) => [report.sessionId, report.ownerId]).sort()).toEqual([
      ['as-guest', X],
      ['local-xavier', X],
    ])
    expect(reports.every(({ files }) => files.length === 1)).toBe(true)
    const names = (await factory.databases()).map(({ name }) => name)
    expect(names).not.toContain(getDatabaseName(DATABASE_NAME, GUEST))
  })
})

describe('exports', () => {
  const local = createReport(session(X, 'local'), [file('xavier.txt')])
  const drive = createDriveReport(driveSession(X, 'drive'), [driveRecord('xavier.pdf')])

  it.each(['json', 'csv'] as const)('refuses %s for anyone but the owner', (format) => {
    for (const report of [local, drive]) {
      expect(createReportExport(report, format, Y)).toBeNull()
      expect(createReportExport(report, format, null)).toBeNull()
      expect(createReportExport(report, format, X)).toContain('xavier')
    }
  })

  it('leaves out the internal ID of the owner', () => {
    expect(JSON.parse(createReportExport(local, 'json', X) ?? '')).not.toHaveProperty('ownerId')
  })

  it('writes one row for each file, and disarms formulas', () => {
    const report = createReport(session(X, 'local'), [
      { ...file('=HYPERLINK("http://evil")'), relativePath: 'a, "b".txt' },
    ])
    const lines = (createReportExport(report, 'csv', X) ?? '').split('\r\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('"File name","Location","File ID","Duplicate group"')
    expect(lines[1]).toContain(`"'=HYPERLINK(""http://evil"")","a, ""b"".txt"`)
  })
})
