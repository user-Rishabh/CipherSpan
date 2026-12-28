import { describe, expect, it } from 'vitest'

import { describeGaps, listCoverageGaps } from '@/lib/coverage-gaps'
import { getLocalCoverage } from '@/lib/local-coverage'
import type { FileNode } from '@/types'

const HASHES = { md5: 'a'.repeat(32), sha256: 'b'.repeat(64) }

/** Files with these states. Nothing else about them counts. */
const files = (...states: FileNode['hashStatus'][]) =>
  states.map(
    (hashStatus, index) =>
      ({
        id: String(index),
        sizeBytes: 5,
        hashStatus,
        hashes: hashStatus === 'hashed' ? HASHES : null,
      }) as FileNode,
  )
const NO_ERRORS = { errorCount: 0 }

describe('getLocalCoverage', () => {
  it('is complete if every file was compared, by its content or its size', () => {
    expect(
      getLocalCoverage(files('hashed', 'hashed', 'unique-size'), 'completed', NO_ERRORS),
    ).toMatchObject({ compared: 3, uncompared: 0, isUnfinished: false, isComplete: true })
  })

  it('is incomplete if a file could not be read', () => {
    expect(getLocalCoverage(files('hashed', 'failed'), 'completed', NO_ERRORS)).toMatchObject({
      compared: 1,
      failed: 1,
      uncompared: 1,
      isUnfinished: false,
      isComplete: false,
    })
  })

  it('is incomplete if something could not be listed', () => {
    expect(getLocalCoverage(files('hashed'), 'completed', { errorCount: 2 })).toMatchObject({
      compared: 1,
      unlisted: 2,
      uncompared: 2,
      isComplete: false,
    })
  })

  it('is unfinished if the check was stopped', () => {
    expect(
      getLocalCoverage(files('hashed', 'cancelled', 'pending'), 'completed', NO_ERRORS),
    ).toMatchObject({ compared: 1, notReached: 2, isUnfinished: true, isComplete: false })
  })

  it('is never complete after a scan that ended early, even if every known file was read', () => {
    for (const status of ['cancelled', 'failed'] as const) {
      expect(getLocalCoverage(files('hashed'), status, NO_ERRORS)).toMatchObject({
        uncompared: 0,
        isUnfinished: true,
        isComplete: false,
      })
    }
  })
})

describe('describeGaps', () => {
  const describeLocal = (...input: Parameters<typeof getLocalCoverage>) =>
    describeGaps(listCoverageGaps(getLocalCoverage(...input), null))

  it('has nothing to say about a complete check', () => {
    expect(
      listCoverageGaps(getLocalCoverage(files('hashed'), 'completed', NO_ERRORS), null),
    ).toEqual([])
  })

  it('gives both numbers, and draws no conclusion about the rest', () => {
    expect(describeLocal(files('hashed', 'hashed', 'failed'), 'completed', NO_ERRORS)).toBe(
      "2 files on this computer were compared. 1 file couldn't be compared. There may still be copies.",
    )
    expect(describeLocal(files('hashed'), 'completed', { errorCount: 2 })).toBe(
      "1 file on this computer was compared. 2 files or folders couldn't be compared. There may still be copies.",
    )
  })

  it('tells an early stop from files that could not be read', () => {
    expect(describeLocal(files('pending', 'pending'), 'cancelled', NO_ERRORS)).toBe(
      "No file on this computer was compared. The check stopped early, so 2 files weren't compared. There may still be copies.",
    )
  })

  it('names both places', () => {
    const local = getLocalCoverage(files('hashed', 'failed'), 'completed', NO_ERRORS)
    const drive = {
      compared: 3,
      uncompared: 2,
      unresolved: new Map(),
      withoutContent: 0,
      isCompared: true,
      isUnfinished: false,
      isComplete: false,
    }
    expect(describeGaps(listCoverageGaps(local, drive))).toBe(
      "1 file on this computer was compared. 1 file couldn't be compared. 3 files in Google Drive were compared. 2 files couldn't be compared. There may still be copies.",
    )
  })
})
