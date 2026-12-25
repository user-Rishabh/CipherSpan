import { createHash } from 'node:crypto'

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { describe, expect, it, vi } from 'vitest'

import { readDriveEntry } from '@/adapters/google-drive/drive-metadata'
import { buildCleanupPlan } from '@/core/cleanup/cleanup-plan'
import { CrossMatchManager } from '@/core/cross-environment/cross-match-manager'
import {
  getMatchAlgorithms,
  matchAcrossEnvironments,
  splitCopies,
} from '@/core/cross-environment/cross-matcher'
import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import { detectDriveDuplicates } from '@/core/drive/drive-duplicates'
import { DriveIndex } from '@/core/drive/drive-index'
import type { OtherPlans } from '@/core/staging/staging-conflicts'
import { StagingManager } from '@/core/staging/staging-manager'
import type { PlanSource } from '@/core/staging/staging-types'
import { checkGroup, getStagingStatus } from '@/core/staging/staging-validator'
import { CROSS_DATABASE_NAME } from '@/storage/database'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { createTestDatabase } from '@/test/test-database'
import { driveFile } from '@/test/fake-google'
import { hashedFiles } from '@/test/staging-fixtures'
import type { FileNode, HashFailureReason } from '@/types'

vi.stubGlobal('IDBKeyRange', IDBKeyRange)

const NOW = '2026-12-26T10:00:00.000Z'
const digest = (algorithm: string, content: string) =>
  createHash(algorithm).update(content).digest('hex')

/** What Google reports for a file with this content. */
function remote(id: string, content: string, changes: Record<string, unknown> = {}) {
  return driveFile(id, {
    size: String(content.length),
    md5Checksum: digest('md5', content),
    sha256Checksum: digest('sha256', content),
    ...changes,
  })
}

const NO_SHA = { sha256Checksum: undefined }
const NO_MD5 = { md5Checksum: undefined }
const NO_CHECKSUM = { ...NO_SHA, ...NO_MD5 }

/** Turns API answers into files the way a real scan does. */
function driveScan(entries: readonly unknown[], scanId = 'd1'): FileNode[] {
  const index = new DriveIndex()
  for (const value of entries) {
    const entry = readDriveEntry(value)
    if (entry.type === 'file') index.addFile(entry.file)
  }
  return index.toFileNodes(scanId, 'ROOT')
}

function unhashed(files: readonly FileNode[], failure: HashFailureReason | null = null) {
  return files.map((file): FileNode => ({
    ...file,
    hashes: null,
    hashStatus: failure ? 'failed' : 'pending',
    hashFailure: failure,
  }))
}

function match(localFiles: readonly FileNode[], entries: readonly unknown[], scans = ['s1', 'd1']) {
  const [localScanId = '', driveScanId = ''] = scans
  return matchAcrossEnvironments(
    { localScanId, localFiles, driveScanId, driveFiles: driveScan(entries, driveScanId) },
    NOW,
  )
}

const names = (files: readonly FileNode[] | undefined) => files?.map(({ name }) => name)

describe('matching across environments', () => {
  it('matches identical content under different names, by SHA-256', () => {
    const { groups, totals, unverified } = match(hashedFiles({ 'Trips/IMG_1.jpg': 'photo' }), [
      remote('a', 'photo', { name: 'Holiday.jpeg', mimeType: 'image/jpeg' }),
    ])
    expect(groups.both).toHaveLength(1)
    expect(groups.both[0]).toMatchObject({
      id: `s1+d1:5:sha256:${digest('sha256', 'photo')}`,
      fingerprint: { algorithm: 'sha256', value: digest('sha256', 'photo') },
      sizeBytes: 5,
      fileCount: 2,
      recoverableBytes: 5,
      verification: 'verified',
    })
    // Local first, each with its own identity and source.
    expect(groups.both[0]?.files.map(({ id, sourceId }) => [id, sourceId])).toEqual([
      ['s1:Trips/IMG_1.jpg', 'local'],
      ['d1:a', 'google-drive'],
    ])
    expect(unverified).toEqual([])
    expect(totals).toEqual({
      groupCount: 1,
      localCopies: 1,
      driveCopies: 1,
      recoverableBytes: 5,
      localWithoutDriveCopy: 0,
      driveWithoutLocalCopy: 0,
      unsupportedFiles: 0,
    })
  })

  it.each([
    ['the same size', 'other'],
    ['another size', 'much longer'],
  ])('does not match equal names with different content of %s', (_, content) => {
    const { groups, totals, unverified } = match(hashedFiles({ 'a.pdf': 'photo' }), [
      remote('a', content, { name: 'a.pdf' }),
    ])
    expect(groups.both).toEqual([])
    expect(unverified).toEqual([])
    expect(totals).toMatchObject({ localWithoutDriveCopy: 1, driveWithoutLocalCopy: 1 })
  })

  it('does not match different sizes, even if the checksums were equal', () => {
    const { groups } = match(hashedFiles({ a: 'photo' }), [remote('a', 'photo', { size: '6' })])
    expect(groups.both).toEqual([])
  })

  it('puts all copies from both sides in one group, and never repeats a file', () => {
    const local = hashedFiles({ b: 'same', a: 'same', c: 'else' })
    const entries = [remote('x', 'same'), remote('y', 'same'), remote('z', 'else')]
    const { groups, totals } = match([...local, ...local], [...entries, ...entries])
    expect(groups.both.map(({ files }) => names(files))).toEqual([
      ['a', 'b', 'x.pdf', 'y.pdf'],
      ['c', 'z.pdf'],
    ])
    const ids = groups.both.flatMap(({ files }) => files.map(({ id }) => id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(totals).toMatchObject({ localCopies: 3, driveCopies: 3, recoverableBytes: 3 * 4 + 4 })
    const split = splitCopies(groups.both[0]?.files ?? [])
    expect([split.local.length, split['google-drive'].length]).toEqual([2, 2])
  })

  it('tells duplicates in one place from duplicates in both', () => {
    const { groups, totals } = match(
      hashedFiles({ a1: 'aaaa', a2: 'aaaa', b1: 'bbbb', b2: 'bbbb', only: 'cccc' }),
      [remote('b', 'bbbb'), remote('d1', 'dddd'), remote('d2', 'dddd')],
    )
    expect(groups.both.map(({ files }) => names(files))).toEqual([['b1', 'b2', 'b.pdf']])
    expect(groups['local-only'].map(({ files }) => names(files))).toEqual([['a1', 'a2']])
    expect(groups['drive-only'].map(({ files }) => names(files))).toEqual([['d1.pdf', 'd2.pdf']])
    expect(totals).toMatchObject({ localWithoutDriveCopy: 3, driveWithoutLocalCopy: 2 })
    // Only what is in both places counts towards the recovery shown here.
    expect(totals.recoverableBytes).toBe(8)
  })

  it('agrees with the separate detections of each side', () => {
    const local = hashedFiles({ a1: 'aaaa', a2: 'aaaa', x: 'xxxx' })
    const drive = driveScan([remote('d1', 'dddd'), remote('d2', 'dddd'), remote('y', 'yyyy')])
    const { groups } = matchAcrossEnvironments(
      { localScanId: 's1', localFiles: local, driveScanId: 'd1', driveFiles: drive },
      NOW,
    )
    const content = (list: readonly { files: readonly FileNode[] }[]) =>
      list.map(({ files }) => files.map(({ id }) => id))
    expect(content(groups['local-only'])).toEqual(
      content(detectDuplicates('s1', local, NOW).groups),
    )
    expect(content(groups['drive-only'])).toEqual(
      content(detectDriveDuplicates('d1', drive, NOW).groups),
    )
  })
})

describe('checksum compatibility', () => {
  it('uses MD5 only when Google gives no SHA-256, and says so', () => {
    const { groups } = match(hashedFiles({ a: 'photo' }), [remote('a', 'photo', NO_SHA)])
    expect(groups.both[0]?.fingerprint).toEqual({
      algorithm: 'md5',
      value: digest('md5', 'photo'),
    })
    expect(getMatchAlgorithms(groups.both[0]?.files ?? [])).toEqual(['md5'])
  })

  it('uses SHA-256 when Google gives no MD5', () => {
    const { groups } = match(hashedFiles({ a: 'photo' }), [remote('a', 'photo', NO_MD5)])
    expect(groups.both[0]?.fingerprint.algorithm).toBe('sha256')
    expect(getMatchAlgorithms(groups.both[0]?.files ?? [])).toEqual(['sha256'])
  })

  it('names both algorithms when the Drive copies differ in what they offer', () => {
    const { groups } = match(hashedFiles({ a: 'photo' }), [
      remote('a', 'photo'),
      remote('b', 'photo', NO_SHA),
    ])
    expect(groups.both).toHaveLength(1)
    expect(groups.both[0]?.fileCount).toBe(3)
    expect(getMatchAlgorithms(groups.both[0]?.files ?? [])).toEqual(['sha256', 'md5'])
  })

  it('never compares an MD5 with a SHA-256', () => {
    const local = hashedFiles({ a: 'photo' })
    const { md5 = '', sha256 = '' } = local[0]?.hashes ?? {}
    // Values that could only match if one algorithm were read as the other.
    const swapped = driveScan([remote('a', 'photo')]).map((file): FileNode => {
      if (file.origin.kind !== 'google-drive') return file
      return { ...file, origin: { ...file.origin, checksums: { md5: sha256, sha256: md5 } } }
    })
    const input = { localScanId: 's1', localFiles: local, driveScanId: 'd1', driveFiles: swapped }
    expect(matchAcrossEnvironments(input, NOW).groups.both).toEqual([])
  })

  it('does not confirm a SHA-256 match whose MD5 values contradict it', () => {
    const { groups, unverified } = match(hashedFiles({ a: 'photo' }), [
      remote('a', 'photo', { md5Checksum: 'f'.repeat(32) }),
    ])
    expect(groups.both).toEqual([])
    expect(unverified.map(({ reason }) => reason)).toEqual(['contradictory', 'contradictory'])
  })

  it('does not choose between two local files that share the MD5 of a Drive file', () => {
    const [a, b] = hashedFiles({ a: 'photo', b: 'other' })
    if (!a?.hashes || !b?.hashes) throw new Error('The fixture has no hashes')
    const forged = { ...b, hashes: { ...b.hashes, md5: a.hashes.md5 } }
    const { groups, unverified } = match([a, forged], [remote('x', 'photo', NO_SHA)])
    expect(groups.both).toEqual([])
    expect(unverified).toMatchObject([{ file: { name: 'x.pdf' }, reason: 'contradictory' }])
  })
})

describe('files that cannot be verified', () => {
  it('calls a Drive file without checksums unverified, and counts what it might match', () => {
    const { groups, unverified, totals } = match(hashedFiles({ a: 'photo', b: 'other' }), [
      remote('a', 'photo', { ...NO_CHECKSUM, name: 'a' }),
    ])
    expect(groups.both).toEqual([])
    expect(unverified).toMatchObject([
      { file: { id: 'd1:a' }, reason: 'no-checksum', sameSizeCount: 2 },
    ])
    // It might be a copy of either one, so neither is reported as missing from Drive.
    expect(totals.localWithoutDriveCopy).toBe(0)
  })

  it.each([
    [null, 'not-hashed'],
    ['permission-denied', 'hash-failed'],
    ['not-found', 'hash-failed'],
  ] as const)('calls a local file unverified when hashing ended with %s', (failure, reason) => {
    const { groups, unverified, totals } = match(unhashed(hashedFiles({ a: 'photo' }), failure), [
      remote('a', 'photo'),
    ])
    expect(groups.both).toEqual([])
    expect(unverified).toMatchObject([{ file: { id: 's1:a' }, reason, sameSizeCount: 1 }])
    expect(totals.driveWithoutLocalCopy).toBe(0)
  })

  it('ignores hashes left over from before a file failed or changed', () => {
    const stale = hashedFiles({ a: 'photo' }).map((file): FileNode => ({
      ...file,
      hashStatus: 'failed',
      hashFailure: 'changed',
    }))
    const { groups, unverified } = match(stale, [remote('a', 'photo')])
    expect(groups.both).toEqual([])
    expect(unverified).toMatchObject([{ reason: 'hash-failed' }])
  })

  it('needs no checksum to rule out a match when no size is the same', () => {
    const { unverified, totals } = match(unhashed(hashedFiles({ a: 'photo' })), [
      remote('a', 'longer content', NO_CHECKSUM),
    ])
    expect(unverified).toEqual([])
    expect(totals).toMatchObject({ localWithoutDriveCopy: 1, driveWithoutLocalCopy: 1 })
  })

  it('counts files without comparable content as unsupported', () => {
    const { groups, unverified, totals } = match(hashedFiles({ a: 'photo' }), [
      driveFile('doc', {
        ...NO_CHECKSUM,
        mimeType: 'application/vnd.google-apps.document',
        size: '5',
      }),
      driveFile('link', {
        ...NO_CHECKSUM,
        mimeType: 'application/vnd.google-apps.shortcut',
        size: undefined,
      }),
      remote('nosize', 'photo', { size: undefined }),
    ])
    expect(groups.both).toEqual([])
    expect(unverified).toEqual([])
    expect(totals.unsupportedFiles).toBe(3)
  })

  it('works with an empty side', () => {
    expect(match([], [remote('a', 'x')]).groups.both).toEqual([])
    expect(match(hashedFiles({ a: 'x' }), []).groups.both).toEqual([])
  })
})

describe('CrossMatchManager', () => {
  const input = () => ({
    localScanId: 's1',
    localFiles: hashedFiles({ a: 'photo' }),
    driveScanId: 'd1',
    driveFiles: driveScan([remote('a', 'photo')]),
  })

  it('gives the same groups when repeated, in any order, without changing its input', async () => {
    const onFinish = vi.fn()
    const manager = new CrossMatchManager(onFinish)
    const files = input()
    const before = structuredClone(files.driveFiles)
    await Promise.all([manager.match(files), manager.match(files)])
    expect(onFinish).toHaveBeenCalledTimes(1)
    await manager.match({ ...files, driveFiles: files.driveFiles.toReversed() })
    const [[first], [second]] = onFinish.mock.calls as [
      [{ groups: unknown }],
      [{ groups: unknown }],
    ]
    const withoutTime = (value: unknown) =>
      JSON.stringify(value).replace(/"detectedAt":"[^"]+"/g, '')
    expect(withoutTime(second.groups)).toBe(withoutTime(first.groups))
    expect(files.driveFiles).toEqual(before)
  })

  it('does not bring back a result that was cleared meanwhile', async () => {
    const onFinish = vi.fn()
    const manager = new CrossMatchManager(onFinish)
    const run = manager.match(input())
    manager.clear()
    await run
    expect(manager.getState().status).toBe('idle')
    expect(onFinish).not.toHaveBeenCalled()
  })

  it('reports a failure without a result', async () => {
    const manager = new CrossMatchManager(() => {
      throw new Error('broken')
    })
    await manager.match(input())
    expect(manager.getState()).toEqual({ status: 'failed' })
  })
})

/** The three plans of the app, wired together as in the app. */
async function createPlans() {
  const managers = {} as Record<PlanSource, StagingManager>
  const sources: readonly PlanSource[] = ['local', 'google-drive', 'cross']
  const factory = new IDBFactory()
  const create = (source: PlanSource) =>
    new StagingManager(
      new IndexedDbStagingStore(createTestDatabase(() => factory, `plans-${source}`)),
      () =>
        sources
          .filter((other) => other !== source)
          .map((other): OtherPlans => ({ source: other, ...managers[other].getState() })),
    )
  for (const source of sources) managers[source] = create(source)
  await Promise.all(sources.map((source) => managers[source].load()))
  return managers
}

describe('staging', () => {
  const local = hashedFiles({ 'Docs/a.pdf': 'same', 'Docs/a (1).pdf': 'same' })
  const entries = [remote('x', 'same'), remote('y', 'same')]
  const LOCAL_A = 's1:Docs/a.pdf'
  const LOCAL_COPY = 's1:Docs/a (1).pdf'

  async function setUp() {
    const plans = await createPlans()
    const result = match(local, entries)
    const input = { scanId: result.scanId, groups: result.groups.both }
    await plans.cross.syncDetection(input, 'Docs')
    await plans.local.syncDetection(detectDuplicates('s1', local, NOW), 'Docs')
    await plans['google-drive'].syncDetection(
      detectDriveDuplicates('d1', driveScan(entries), NOW),
      'a@example.com',
    )
    const idOf = (source: PlanSource) => plans[source].getState().session?.groups[0]?.id ?? ''
    const statusOf = (source: PlanSource) => {
      const { session } = plans[source].getState()
      const [group] = session?.groups ?? []
      return group && getStagingStatus(group, session?.decisions[group.id])
    }
    return { plans, input, idOf, statusOf }
  }

  it('starts with a recommendation but without any decision', async () => {
    const { plans } = await setUp()
    const { session } = plans.cross.getState()
    expect(session?.decisions).toEqual({})
    expect(session?.groups[0]?.files.map(({ id }) => id)).toEqual([
      LOCAL_COPY,
      LOCAL_A,
      'd1:x',
      'd1:y',
    ])
    expect(session?.groups[0]?.recommendation?.candidates).toHaveLength(4)
  })

  it('keeps the chosen master and exclusions when the same scans are compared again', async () => {
    const { plans, input, idOf, statusOf } = await setUp()
    const id = idOf('cross')
    plans.cross.retain(id, 'd1:x')
    plans.cross.setFileExcluded(id, 'd1:y', true)
    expect(plans.cross.stage(id)).toBe(true)
    await plans.cross.syncDetection(input, 'Docs')
    expect(statusOf('cross')).toBe('staged')
    expect(plans.cross.getState().session?.decisions[id]).toMatchObject({
      retainedFileId: 'd1:x',
      acceptedRecommendation: false,
      excludedFileIds: ['d1:y'],
    })
    expect(plans.cross.getState().session?.groups).toHaveLength(1)
    expect(plans.cross.getState().otherSessions).toEqual([])
  })

  it('offers decisions for a new scan, but asks for approval again', async () => {
    const { plans, idOf } = await setUp()
    plans.cross.retain(idOf('cross'), 'd1:x')
    plans.cross.stage(idOf('cross'))

    const again = match(
      hashedFiles({ 'Docs/a.pdf': 'same', 'Docs/a (1).pdf': 'same' }, 's2'),
      entries,
      ['s2', 'd2'],
    )
    await plans.cross.syncDetection({ scanId: again.scanId, groups: again.groups.both }, 'Docs')
    expect(plans.cross.getState().session?.decisions).toEqual({})
    plans.cross.reuseDecisions('s1+d1')
    expect(Object.values(plans.cross.getState().session?.decisions ?? {})).toMatchObject([
      { retainedFileId: 'd2:x', intent: 'open' },
    ])
  })

  it('asks again when a copy appeared or disappeared', async () => {
    const { plans, idOf, statusOf } = await setUp()
    plans.cross.retain(idOf('cross'), 'd1:x')
    plans.cross.stage(idOf('cross'))
    const fewer = match(local.slice(0, 1), entries)
    await plans.cross.syncDetection({ scanId: fewer.scanId, groups: fewer.groups.both }, 'Docs')
    expect(statusOf('cross')).toBe('needs-attention')
  })

  it('accepts a match by MD5, but not one between local files only', async () => {
    const { groups } = match(local, [remote('x', 'same', NO_SHA)])
    const plans = await createPlans()
    await plans.cross.syncDetection({ scanId: 's1+d1', groups: groups.both }, 'Docs')
    const [group] = plans.cross.getState().session?.groups ?? []
    if (!group) throw new Error('No group')
    expect(checkGroup(group)).toEqual([])
    const files = group.files.filter(({ sourceKind }) => sourceKind === 'local')
    expect(checkGroup({ ...group, files })).toContain('incomplete-hash')
    const [first, ...rest] = group.files
    if (!first) throw new Error('No file')
    const forged = { ...first, hashes: { ...first.hashes, sha256: 'e'.repeat(64) } }
    expect(checkGroup({ ...group, files: [forged, ...rest] })).toContain('content-mismatch')
  })

  it('refuses to propose a file for removal in two plans', async () => {
    const { plans, idOf, statusOf } = await setUp()
    plans.local.retain(idOf('local'), LOCAL_A)
    expect(plans.local.stage(idOf('local'))).toBe(true)

    const id = idOf('cross')
    plans.cross.retain(id, 'd1:x')
    expect(plans.cross.stage(id)).toBe(false)
    plans.cross.stageAllReady()
    expect(statusOf('cross')).toBe('ready')

    // Without the files of the other plan there is nothing left to disagree about.
    plans.cross.setFileExcluded(id, LOCAL_A, true)
    plans.cross.setFileExcluded(id, LOCAL_COPY, true)
    expect(plans.cross.stage(id)).toBe(true)
  })

  it('never lets two plans together remove every copy', async () => {
    const { plans, idOf } = await setUp()
    // Keeps a Drive file and removes the local ones.
    plans.cross.retain(idOf('cross'), 'd1:x')
    plans.cross.setFileExcluded(idOf('cross'), 'd1:y', true)
    expect(plans.cross.stage(idOf('cross'))).toBe(true)
    // The Drive plan must not remove the file that the other plan relies on.
    const drive = plans['google-drive']
    drive.retain(idOf('google-drive'), 'd1:y')
    expect(drive.stage(idOf('google-drive'))).toBe(false)
    drive.retain(idOf('google-drive'), 'd1:x')
    expect(drive.stage(idOf('google-drive'))).toBe(true)

    plans.cross.unstage(idOf('cross'))
    drive.unstage(idOf('google-drive'))
    drive.retain(idOf('google-drive'), 'd1:y')
    expect(drive.stage(idOf('google-drive'))).toBe(true)
  })

  it('refuses to keep a file that another plan removes', async () => {
    const { plans, idOf } = await setUp()
    plans.local.retain(idOf('local'), LOCAL_A)
    plans.local.stage(idOf('local'))
    const id = idOf('cross')
    plans.cross.retain(id, LOCAL_COPY)
    plans.cross.setFileExcluded(id, LOCAL_A, true)
    expect(plans.cross.stage(id)).toBe(false)
  })

  it('does not stage before the other plans have been read', async () => {
    const result = match(local, entries)
    const unread: OtherPlans = {
      source: 'local',
      isLoaded: false,
      session: null,
      otherSessions: [],
    }
    const store = new IndexedDbStagingStore(
      createTestDatabase(() => new IDBFactory(), CROSS_DATABASE_NAME),
    )
    const manager = new StagingManager(store, () => [unread])
    await manager.syncDetection({ scanId: result.scanId, groups: result.groups.both }, 'Docs')
    const id = manager.getState().session?.groups[0]?.id ?? ''
    manager.retain(id, 'd1:x')
    expect(manager.stage(id)).toBe(false)
  })

  it('gives the cleanup of local files nothing to delete', async () => {
    const { plans, idOf } = await setUp()
    plans.cross.retain(idOf('cross'), 'd1:x')
    plans.cross.stage(idOf('cross'))
    const { session } = plans.cross.getState()
    if (!session) throw new Error('No plan')
    // Even if it were handed this plan by mistake, no file belongs to its scan.
    expect(buildCleanupPlan(session, local, new Set()).groups).toEqual([])
  })
})
