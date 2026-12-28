import { describe, expect, it } from 'vitest'

import { readDriveEntry } from '@/adapters/google-drive/drive-metadata'
import { detectDriveDuplicates } from '@/core/drive/drive-duplicates'
import { DriveIndex } from '@/core/drive/drive-index'
import { describeGaps, listCoverageGaps } from '@/lib/coverage-gaps'
import { getDriveCoverage, getUncomparedDriveCoverage } from '@/lib/drive-coverage'
import { driveFile } from '@/test/fake-google'

const MD5 = 'a'.repeat(32)
const SHA = 'b'.repeat(64)
const both = { md5Checksum: MD5, sha256Checksum: SHA }
const COMPLETED = { status: 'completed', unreadableEntries: 0 } as const

function cover(
  files: Record<string, Record<string, unknown>>,
  progress: Parameters<typeof getDriveCoverage>[1] = COMPLETED,
) {
  const index = new DriveIndex()
  for (const [id, changes] of Object.entries(files)) {
    const details = { md5Checksum: undefined, sha256Checksum: undefined, ...changes }
    const entry = readDriveEntry(driveFile(id, details))
    if (entry.type === 'file') index.addFile(entry.file)
  }
  const nodes = index.toFileNodes('d1', 'ROOT')
  const result = detectDriveDuplicates('d1', nodes, '2026-12-28T10:00:00.000Z')
  return getDriveCoverage(result, progress)
}

describe('getDriveCoverage', () => {
  it('is incomplete if two files have no kind of checksum in common', () => {
    const coverage = cover({ a: { md5Checksum: MD5 }, b: { sha256Checksum: SHA } })
    expect(coverage).toMatchObject({ compared: 0, uncompared: 2, isComplete: false })
    expect([...coverage.unresolved.values()]).toEqual(['no-common-checksum', 'no-common-checksum'])
  })

  it('counts duplicates and different files as compared', () => {
    expect(cover({ a: both, b: both, c: { ...both, size: '7' } })).toMatchObject({
      compared: 3,
      uncompared: 0,
      isComplete: true,
    })
  })

  it('does not mind Google documents and shortcuts, which have no content', () => {
    const document = { size: undefined, mimeType: 'application/vnd.google-apps.document' }
    const shortcut = { size: undefined, mimeType: 'application/vnd.google-apps.shortcut' }
    expect(cover({ a: both, b: document, c: shortcut })).toMatchObject({
      compared: 1,
      uncompared: 0,
      withoutContent: 2,
      isComplete: true,
    })
  })

  it('is incomplete if the scan stopped early or left files out', () => {
    expect(cover({ a: both }, { status: 'cancelled', unreadableEntries: 0 })).toMatchObject({
      uncompared: 0,
      isComplete: false,
    })
    expect(cover({ a: both }, { status: 'completed', unreadableEntries: 2 })).toMatchObject({
      uncompared: 2,
      isComplete: false,
    })
  })
})

describe('a scan without a comparison', () => {
  const byClass = {
    comparable: 3,
    'no-checksum': 1,
    'google-workspace': 2,
    'unsupported-type': 0,
  }
  const explain = (coverage: ReturnType<typeof getDriveCoverage>) =>
    describeGaps(listCoverageGaps(null, coverage))

  it('is never complete, whatever was found', () => {
    const none = { comparable: 0, 'no-checksum': 0, 'google-workspace': 0, 'unsupported-type': 0 }
    for (const filesByClass of [byClass, none]) {
      expect(
        getUncomparedDriveCoverage({ status: 'cancelled', unreadableEntries: 0, filesByClass }),
      ).toMatchObject({ compared: 0, isCompared: false, isUnfinished: true, isComplete: false })
    }
  })

  it('says that the files found so far are unverified', () => {
    const stopped = getUncomparedDriveCoverage({
      status: 'cancelled',
      unreadableEntries: 0,
      filesByClass: byClass,
    })
    expect(stopped).toMatchObject({ uncompared: 4, withoutContent: 2 })
    expect(explain(stopped)).toBe(
      "Your files in Google Drive haven't been compared, because the scan stopped early. 4 files found by then are still unverified. There may still be copies.",
    )
  })

  it('differs from a comparison of what was found before the stop', () => {
    expect(explain(cover({ a: both }, { status: 'cancelled', unreadableEntries: 0 }))).toBe(
      "1 file in Google Drive was compared. The scan stopped early, so other files in Google Drive haven't been checked. There may still be copies.",
    )
  })
})
