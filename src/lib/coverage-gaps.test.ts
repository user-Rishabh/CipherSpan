import { describe, expect, it } from 'vitest'

import { describeGaps, listCoverageGaps } from '@/lib/coverage-gaps'
import type { DriveCoverage } from '@/lib/drive-coverage'
import type { LocalCoverage } from '@/lib/local-coverage'

function local(overrides: Partial<LocalCoverage> = {}): LocalCoverage {
  return {
    compared: 10,
    failed: 0,
    notReached: 0,
    uncompared: 0,
    unlisted: 0,
    isUnfinished: false,
    isComplete: true,
    ...overrides,
  }
}

function drive(overrides: Partial<DriveCoverage> = {}): DriveCoverage {
  return {
    compared: 10,
    unresolved: new Map(),
    uncompared: 0,
    withoutContent: 0,
    isCompared: true,
    isUnfinished: false,
    isComplete: true,
    ...overrides,
  }
}

describe('listCoverageGaps', () => {
  it('returns nothing when both sources are null or complete', () => {
    expect(listCoverageGaps(null, null)).toEqual([])
    expect(listCoverageGaps(local(), drive())).toEqual([])
  })

  it('records local folder gaps and uncompared Drive gaps', () => {
    const gaps = listCoverageGaps(
      local({ compared: 4, uncompared: 2, unlisted: 1, isUnfinished: true, isComplete: false }),
      drive({ compared: 0, uncompared: 5, isCompared: false, isUnfinished: true, isComplete: false }),
    )
    expect(gaps).toEqual([
      {
        source: 'local',
        compared: 4,
        uncompared: 2,
        isCompared: true,
        isUnfinished: true,
        hasFolders: true,
      },
      {
        source: 'google-drive',
        compared: 0,
        uncompared: 5,
        isCompared: false,
        isUnfinished: true,
        hasFolders: false,
      },
    ])
  })
})

describe('describeGaps', () => {
  it('describes a local scan that stopped early even with zero uncompared files', () => {
    const text = describeGaps(
      listCoverageGaps(local({ compared: 1, uncompared: 0, isUnfinished: true, isComplete: false }), null),
    )
    expect(text).toBe(
      '1 file on this computer was compared, and the scan stopped early. There may still be copies.',
    )
  })

  it('distinguishes folders from files and singular from plural in local gaps', () => {
    const oneFolder = describeGaps(
      listCoverageGaps(
        local({ compared: 0, uncompared: 1, unlisted: 1, isUnfinished: false, isComplete: false }),
        null,
      ),
    )
    expect(oneFolder).toBe(
      "No file on this computer was compared. 1 file or folder couldn't be compared. There may still be copies.",
    )

    const manyFiles = describeGaps(
      listCoverageGaps(
        local({ compared: 3, uncompared: 2, unlisted: 0, isUnfinished: true, isComplete: false }),
        null,
      ),
    )
    expect(manyFiles).toBe(
      "3 files on this computer were compared. The check stopped early, so 2 files weren't compared. There may still be copies.",
    )
  })

  it('describes uncompared and partially compared Google Drive states', () => {
    const notStarted = describeGaps(
      listCoverageGaps(
        null,
        drive({ compared: 0, uncompared: 0, isCompared: false, isUnfinished: false, isComplete: false }),
      ),
    )
    expect(notStarted).toBe(
      "Your files in Google Drive haven't been compared yet. There may still be copies.",
    )

    const stoppedBeforeCompare = describeGaps(
      listCoverageGaps(
        null,
        drive({ compared: 0, uncompared: 1, isCompared: false, isUnfinished: true, isComplete: false }),
      ),
    )
    expect(stoppedBeforeCompare).toBe(
      "Your files in Google Drive haven't been compared, because the scan stopped early. 1 file found by then is still unverified. There may still be copies.",
    )

    const partialCompare = describeGaps(
      listCoverageGaps(
        null,
        drive({ compared: 2, uncompared: 1, isCompared: true, isUnfinished: true, isComplete: false }),
      ),
    )
    expect(partialCompare).toBe(
      "2 files in Google Drive were compared. 1 file couldn't be compared. The scan stopped early, so other files in Google Drive haven't been checked. There may still be copies.",
    )
  })
})
