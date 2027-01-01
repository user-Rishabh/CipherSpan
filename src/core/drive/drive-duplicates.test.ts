import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { readDriveEntry } from '@/adapters/google-drive/drive-metadata'
import { buildCleanupPlan } from '@/core/cleanup/cleanup-plan'
import { DriveDuplicateDetector } from '@/core/drive/drive-duplicate-detector'
import { detectDriveDuplicates } from '@/core/drive/drive-duplicates'
import { DriveIndex } from '@/core/drive/drive-index'
import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import { StagingManager } from '@/core/staging/staging-manager'
import { getStagingStatus } from '@/core/staging/staging-validator'
import { DRIVE_DATABASE_NAME } from '@/storage/database'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { createTestDatabase } from '@/test/test-database'
import { driveFile } from '@/test/fake-google'
import { detection as localDetection } from '@/test/staging-fixtures'
import type { FileNode } from '@/types'

vi.stubGlobal('IDBKeyRange', IDBKeyRange)

const NOW = '2026-12-25T10:00:00.000Z'
const md5 = (digit: string) => digit.repeat(32)
const sha = (digit: string) => digit.repeat(64)

/** A file whose content is stood for by one hexadecimal digit. */
function raw(id: string, content: string, changes: Record<string, unknown> = {}) {
  return driveFile(id, { md5Checksum: md5(content), sha256Checksum: sha(content), ...changes })
}

/** Turns API answers into files the way a real scan does. */
function scan(entries: readonly unknown[], scanId = 'd1'): FileNode[] {
  const index = new DriveIndex()
  for (const value of entries) {
    const entry = readDriveEntry(value)
    if (entry.type === 'file') index.addFile(entry.file)
  }
  return index.toFileNodes(scanId, 'ROOT')
}

const detect = (entries: readonly unknown[], scanId = 'd1') =>
  detectDriveDuplicates(scanId, scan(entries, scanId), NOW)

const summarize = ({ groups, unverified }: ReturnType<typeof detect>) => ({
  groups: groups.map((group) => [
    group.fingerprint.algorithm,
    group.files.map((file) => file.id.slice(3)),
  ]),
  unverified: Object.fromEntries(unverified.map(({ file, reason }) => [file.id.slice(3), reason])),
})

const NO_MD5 = { md5Checksum: undefined }
const NO_SHA = { sha256Checksum: undefined }

describe('matching', () => {
  it('finds identical files whatever they are called', () => {
    const { groups, totals } = detect([
      raw('a', '1', { name: 'trip.mp4' }),
      raw('b', '1', { name: 'holiday.mov' }),
      raw('c', '1'),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({
      id: `d1:1024:sha256:${sha('1')}`,
      fingerprint: { algorithm: 'sha256', value: sha('1') },
      fileCount: 3,
      recoverableBytes: 2 * 1024,
      verification: 'verified',
    })
    expect(totals).toEqual({
      groupCount: 1,
      matchedFiles: 3,
      redundantCopies: 2,
      redundantBytes: 2048,
      notDuplicates: 0,
      workspaceFiles: 0,
      unverifiedFiles: 0,
    })
  })

  it('does not match equal names with different content', () => {
    const result = detect([raw('a', '1', { name: 'x.pdf' }), raw('b', '2', { name: 'x.pdf' })])
    expect(result.groups).toEqual([])
    expect(result.totals.notDuplicates).toBe(2)
  })

  it('does not match different sizes, even with equal checksums', () => {
    const result = detect([raw('a', '1'), raw('b', '1', { size: '1025' })])
    expect(result.groups).toEqual([])
    expect(result.totals.notDuplicates).toBe(2)
  })

  it('finds several groups and adds up (N - 1) x S', () => {
    const { groups, totals } = detect([
      raw('a', '1'),
      raw('b', '1'),
      raw('c', '2'),
      raw('d', '2'),
      raw('e', '2'),
      raw('f', '3', { size: '5' }),
      raw('g', '3', { size: '5' }),
      raw('h', '4'),
    ])
    expect(groups.map(({ recoverableBytes }) => recoverableBytes)).toEqual([1024, 2048, 5])
    expect(totals).toMatchObject({ redundantBytes: 3077, redundantCopies: 4, notDuplicates: 1 })
  })

  it('counts empty files as duplicates that waste nothing', () => {
    const { totals } = detect([raw('a', '1', { size: '0' }), raw('b', '1', { size: '0' })])
    expect(totals).toMatchObject({ groupCount: 1, redundantBytes: 0 })
  })

  it('never matches a file with itself or with a local file', () => {
    const [file] = scan([raw('a', '1')])
    if (!file) throw new Error('No file')
    const local = localDetection({ x: 'data', y: 'data' }).source
    const result = detectDriveDuplicates('d1', [file, { ...file }, ...local], NOW)
    expect(result.groups).toEqual([])
    expect(result.totals.notDuplicates).toBe(1)
  })

  it('leaves its input untouched and repeats itself exactly', () => {
    const files = scan([raw('a', '1'), raw('b', '1')])
    const before = structuredClone(files)
    const first = detectDriveDuplicates('d1', files, NOW)
    expect(detectDriveDuplicates('d1', files, NOW)).toEqual(first)
    expect(files).toEqual(before)
  })

  it('handles 100,000 files of one size', () => {
    const entries = Array.from({ length: 100_000 }, (_, index) => {
      const digest = Math.floor(index / 2).toString(16)
      return raw(`f${index}`, '0', {
        md5Checksum: digest.padStart(32, '0'),
        sha256Checksum: digest.padStart(64, '0'),
      })
    })
    const files = scan(entries)
    const start = performance.now()
    expect(detectDriveDuplicates('d1', files, NOW).totals.groupCount).toBe(50_000)
    expect(performance.now() - start).toBeLessThan(5_000)
  }, 15_000)
})

describe('incomplete checksums', () => {
  it('matches by MD5 when that is all Google gives', () => {
    expect(summarize(detect([raw('a', '1', NO_SHA), raw('b', '1', NO_SHA)]))).toEqual({
      groups: [['md5', ['a', 'b']]],
      unverified: {},
    })
  })

  it('matches by SHA-256 alone', () => {
    expect(summarize(detect([raw('a', '1', NO_MD5), raw('b', '1', NO_MD5)])).groups).toEqual([
      ['sha256', ['a', 'b']],
    ])
  })

  it('falls back to MD5 for a group in which one file has nothing else', () => {
    const { groups } = detect([raw('a', '1'), raw('b', '1'), raw('c', '1', NO_SHA)])
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ fileCount: 3, sha256: '', fingerprint: { algorithm: 'md5' } })
  })

  it('never compares MD5 with SHA-256', () => {
    expect(summarize(detect([raw('a', '1', NO_SHA), raw('b', '1', NO_MD5)]))).toEqual({
      groups: [],
      unverified: { a: 'no-common-checksum', b: 'no-common-checksum' },
    })
  })

  it('does not extend an MD5 match to a file without an MD5', () => {
    const files = [raw('a', '1'), raw('b', '1', NO_MD5), raw('c', '1', NO_SHA)]
    expect(summarize(detect(files))).toEqual({
      groups: [['sha256', ['a', 'b']]],
      unverified: { c: 'no-common-checksum' },
    })
  })

  it('leaves files of the same size open when one has no checksum', () => {
    const bare = raw('b', '1', { ...NO_MD5, ...NO_SHA })
    expect(summarize(detect([raw('a', '1'), bare]))).toEqual({
      groups: [],
      unverified: { a: 'no-common-checksum', b: 'no-checksum' },
    })
    // With a size of its own, it cannot be a copy of anything.
    expect(detect([raw('a', '1', { size: '7' }), bare]).totals.notDuplicates).toBe(2)
  })

  it('reports files without a size', () => {
    expect(
      summarize(detect([raw('a', '1', { size: undefined }), raw('b', '1')])).unverified,
    ).toEqual({ a: 'no-size' })
  })

  it('does not trust checksums that contradict each other', () => {
    const sameSha = [raw('a', '1'), raw('b', '1', { md5Checksum: md5('2') })]
    expect(summarize(detect(sameSha))).toEqual({
      groups: [],
      unverified: { a: 'contradictory', b: 'contradictory' },
    })
    // Two contents share one MD5, so the third file could be either of them.
    const sameMd5 = [raw('a', '1'), raw('b', '2', { md5Checksum: md5('1') }), raw('c', '1', NO_SHA)]
    expect(summarize(detect(sameMd5))).toEqual({ groups: [], unverified: { c: 'contradictory' } })
  })

  it('keeps Workspace files apart, even if they look identical', () => {
    const type = (name: string) => ({ mimeType: `application/vnd.google-apps.${name}` })
    const result = detect([
      raw('a', '1', type('document')),
      raw('b', '1', type('document')),
      raw('c', '1', type('spreadsheet')),
      raw('d', '1', type('shortcut')),
    ])
    expect(result.groups).toEqual([])
    expect(result.totals).toMatchObject({ workspaceFiles: 3, unverifiedFiles: 1, notDuplicates: 0 })
  })

  it('puts every file in exactly one class', () => {
    const variants = [{}, NO_MD5, NO_SHA, { ...NO_MD5, ...NO_SHA }, { size: undefined }]
    const entries = ['1', '2', '3'].flatMap((content) =>
      variants.flatMap((changes, index) =>
        [0, 1].map((copy) =>
          raw(`${content}${index}${copy}`, content, {
            size: String(100 + ((index + copy) % 2)),
            ...changes,
          }),
        ),
      ),
    )
    const { totals } = detect(entries)
    const { matchedFiles, notDuplicates, workspaceFiles, unverifiedFiles } = totals
    expect(matchedFiles + notDuplicates + workspaceFiles + unverifiedFiles).toBe(entries.length)
  })
})

describe('detector', () => {
  it('drops a run that was cleared meanwhile', async () => {
    const onFinish = vi.fn()
    const detector = new DriveDuplicateDetector(onFinish)
    const done = detector.detect('d1', scan([raw('a', '1'), raw('b', '1')]))
    expect(detector.getState().status).toBe('detecting')
    detector.clear()
    await done
    expect(detector.getState().status).toBe('idle')
    expect(onFinish).not.toHaveBeenCalled()
  })
})

describe('staging', () => {
  let factory: IDBFactory
  beforeEach(() => {
    factory = new IDBFactory()
  })

  const open = (name?: string) =>
    new StagingManager(new IndexedDbStagingStore(createTestDatabase(() => factory, name)))
  const session = (manager: StagingManager) => {
    const { session } = manager.getState()
    if (!session) throw new Error('No session')
    return session
  }
  const first = (manager: StagingManager) => {
    const [group] = session(manager).groups
    if (!group) throw new Error('No group')
    return { group, status: getStagingStatus(group, session(manager).decisions[group.id]) }
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 30))
  const THREE = [raw('a', '1'), raw('b', '1'), raw('c', '1')]

  it.each([
    ['SHA-256', {}],
    ['MD5', NO_SHA],
  ])('lets the user choose, change, exclude and undo after a %s match', async (_, changes) => {
    const manager = open(DRIVE_DATABASE_NAME)
    await manager.syncDetection(
      detect(['a', 'b', 'c'].map((id) => raw(id, '1', changes))),
      'me@example.com',
    )
    const { id } = first(manager).group
    expect(first(manager).status).toBe('unreviewed')
    expect(manager.stage(id)).toBe(false)

    manager.retain(id, 'd1:a')
    expect(manager.stage(id)).toBe(true)
    expect(calculateStagingTotals(session(manager))).toMatchObject({
      filesMarked: 2,
      stagedBytes: 2048,
    })
    manager.retain(id, 'd1:b')
    expect(first(manager).status).toBe('ready')
    manager.setFileExcluded(id, 'd1:c', true)
    manager.stage(id)
    expect(calculateStagingTotals(session(manager)).filesMarked).toBe(1)
    manager.unstage(id)
    expect(first(manager).status).toBe('ready')
    manager.reset(id)
    expect(first(manager).status).toBe('unreviewed')
  })

  it('refuses a group whose files do not all have the shared MD5', async () => {
    const manager = open()
    const result = detect([raw('a', '1', NO_SHA), raw('b', '1', NO_SHA)])
    const [group] = result.groups
    if (!group) throw new Error('No group')
    const wrong = { ...group, fingerprint: { algorithm: 'md5', value: md5('2') } } as const
    await manager.syncDetection({ scanId: 'd1', groups: [wrong] }, 'x')
    expect(first(manager).status).toBe('needs-attention')
    expect(first(manager).group.recommendation).toBeNull()
  })

  it('keeps Drive file IDs and links, and survives a reload', async () => {
    const manager = open(DRIVE_DATABASE_NAME)
    await manager.syncDetection(detect(THREE), 'me@example.com')
    manager.retain(first(manager).group.id, 'd1:b')
    await flush()
    const restored = open(DRIVE_DATABASE_NAME)
    await restored.load()
    expect(first(restored).status).toBe('ready')
    expect(first(restored).group.files[0]?.drive).toEqual({
      fileId: 'a',
      webViewLink: 'https://drive.google.com/file/d/a/view',
      ownedByMe: true,
    })
  })

  it('keeps Drive plans and local plans apart', async () => {
    const drive = open(DRIVE_DATABASE_NAME)
    const local = open()
    await drive.syncDetection(detect(THREE), 'me@example.com')
    await local.syncDetection(localDetection({ x: 'data', y: 'data' }), 'Photos')
    drive.retain(first(drive).group.id, 'd1:a')
    local.retain(first(local).group.id, 's1:x')
    await flush()
    const [driveAgain, localAgain] = [open(DRIVE_DATABASE_NAME), open()]
    await Promise.all([driveAgain.load(), localAgain.load()])
    expect(session(driveAgain).rootName).toBe('me@example.com')
    expect(session(localAgain).rootName).toBe('Photos')
    expect(driveAgain.getState().otherSessions).toEqual([])
    expect(localAgain.getState().otherSessions).toEqual([])
  })

  it('offers nothing for deletion, even if a staged Drive plan reached the cleanup', async () => {
    const manager = open()
    await manager.syncDetection(detect(THREE), 'me@example.com')
    manager.retain(first(manager).group.id, 'd1:a')
    manager.stage(first(manager).group.id)
    const localFiles = localDetection({ x: 'data', y: 'data' }).source
    expect(buildCleanupPlan(session(manager), localFiles, new Set()).groups).toEqual([])
  })

  it('reuses decisions after another scan by file ID, not by path', async () => {
    const manager = open()
    // Three files with the same name in the same folder, which Drive allows.
    const twins = ['a', 'b', 'c'].map((id) => raw(id, '1', { name: 'same.pdf' }))
    await manager.syncDetection(detect(twins, 'd1'), 'x')
    manager.retain(first(manager).group.id, 'd1:c')
    await manager.syncDetection(detect(twins, 'd2'), 'x')
    expect(first(manager).status).toBe('unreviewed')
    manager.reuseDecisions('d1')
    const { group } = first(manager)
    expect(session(manager).decisions[group.id]?.retainedFileId).toBe('d2:c')

    // A moved file is still the same file, but another file in its place is not.
    const others = ['a', 'b', 'z'].map((id) => raw(id, '1', { name: 'same.pdf' }))
    await manager.syncDetection(detect(others, 'd3'), 'x')
    manager.reuseDecisions('d2')
    expect(first(manager).status).toBe('unreviewed')
  })

  it('does not mix up groups of one size that were matched by MD5', async () => {
    const manager = open()
    const files = (contents: string) =>
      [...contents].map((content, index) => raw(`f${index}`, content, NO_SHA))
    await manager.syncDetection(detect(files('1122'), 'd1'), 'x')
    for (const group of session(manager).groups) manager.retain(group.id, group.files[1]?.id ?? '')
    await manager.syncDetection(detect(files('1122'), 'd2'), 'x')
    manager.reuseDecisions('d1')
    expect(
      session(manager).groups.map(({ id }) => session(manager).decisions[id]?.retainedFileId),
    ).toEqual(['d2:f1', 'd2:f3'])
  })

  it('recommends by names and folders, and warns about files of others', async () => {
    const manager = open()
    await manager.syncDetection(
      detect([
        raw('a', '1', { name: 'trip (1).pdf' }),
        raw('b', '1', { name: 'trip.pdf', ownedByMe: false }),
      ]),
      'x',
    )
    const { recommendation } = first(manager).group
    expect(recommendation?.fileId).toBe('d1:b')
    expect(recommendation?.cautions.join()).toContain('belongs to someone else')
    // "My Drive" is not a folder the user chose, so it is no evidence.
    expect(JSON.stringify(recommendation)).not.toContain('My Drive')
    expect(session(manager).decisions).toEqual({})
  })
})
