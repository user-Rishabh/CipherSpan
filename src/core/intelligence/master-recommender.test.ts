import { describe, expect, it } from 'vitest'

import { assessLocation, assessName } from '@/core/intelligence/evidence-rules'
import { recommendMaster } from '@/core/intelligence/master-recommender'
import type { StagingFile } from '@/types'

const HASH = 'a'.repeat(64)
const JAN = '2026-01-01T00:00:00.000Z'
const JUN = '2026-06-01T00:00:00.000Z'

function file(
  relativePath: string,
  modifiedAt: string | null = JAN,
  overrides: Partial<StagingFile> = {},
): StagingFile {
  return {
    id: relativePath,
    sourceId: 'local',
    sourceKind: 'local',
    name: relativePath.split('/').at(-1) ?? '',
    relativePath,
    sizeBytes: 10,
    modifiedAt,
    hashes: { md5: 'm', sha256: HASH },
    ...overrides,
  }
}

function recommend(...files: StagingFile[]) {
  const result = recommendMaster({
    files,
    sha256: HASH,
    sizeBytes: 10,
    verification: 'verified',
  })
  if (!result) throw new Error('Expected an assessment')
  return result
}

describe('evidence rules', () => {
  it.each([
    'trip (1).mp4',
    'trip - Copy.mp4',
    'trip - Copy (2).mp4',
    'trip_copy2.mp4',
    'Copy of trip.mp4',
    'Copy (3) of trip.mp4',
    "notes (Asha's conflicted copy 2026-01-01).txt",
    'data (1).tar.gz',
  ])('sees "%s" as a copy', (name) => {
    expect(assessName(name)).toMatchObject({ points: -3, description: expect.stringMatching(/copy/) })
  })

  it.each(['report.pdf', 'Movie (2024).mkv', 'copyright.txt', 'photocopy.pdf', 'README', '.env'])(
    'sees nothing wrong with "%s"',
    (name) => {
      expect(assessName(name)).toBeNull()
    },
  )

  it.each(['trip.bak', 'report.docx.tmp', '~$report.docx', 'video.mp4.part'])(
    'sees "%s" as a backup or temporary file',
    (name) => {
      expect(assessName(name)).toMatchObject({ points: -3, description: expect.stringMatching(/backup or temporary/) })
    },
  )

  it.each(['IMG_1234.jpg', 'document.pdf', '20240101_1200.mp4', 'New Text Document.txt'])(
    'sees "%s" as uninformative',
    (name) => {
      expect(assessName(name)).toMatchObject({ points: -1 })
    },
  )

  it.each([
    ['a.txt', 0],
    ['Desktop/a.txt', 0],
    ['Photos/2024/a.txt', 1],
    ['Downloads/a.txt', -2],
    ['Work/temp/a.txt', -2],
    ['Backup/Photos/2024/a.txt', -2],
    ['MyBackup2024/a.txt', -2],
    ['$RECYCLE.BIN/a.txt', -2],
    ['Archive/a.txt', -1],
    ['Old Town/a.txt', 1],
  ])('scores the folder of "%s" as %i', (path, points) => {
    expect(assessLocation(path)?.points ?? 0).toBe(points)
  })
})

describe('recommendMaster', () => {
  it('prefers a named folder over downloads and backups, with reasons', () => {
    const result = recommend(
      file('Backup/trip.mp4'),
      file('Downloads/trip.mp4'),
      file('Videos/trip.mp4'),
    )
    expect(result).toMatchObject({ fileId: 'Videos/trip.mp4', confidence: 'medium', cautions: [] })
    expect(result.reasons).toEqual([
      'It is in a named folder, "Videos".',
      '2 other copies have a less suitable folder.',
    ])
    expect(result.candidates.map(({ fileId, score }) => [fileId, score])).toEqual([
      ['Videos/trip.mp4', 1],
      ['Backup/trip.mp4', -2],
      ['Downloads/trip.mp4', -2],
    ])
  })

  it('gives high confidence only when separate kinds of evidence agree', () => {
    expect(recommend(file('a/trip.mp4'), file('a/trip (1).mp4')).confidence).toBe('medium')
    expect(recommend(file('Videos/x y.mp4'), file('Downloads/x y.mp4')).confidence).toBe('medium')
    expect(recommend(file('a/trip.mp4', JAN), file('a/trip (1).mp4', JUN)).confidence).toBe('high')
    expect(recommend(file('Videos/trip.mp4'), file('Downloads/trip (1).mp4')).confidence).toBe(
      'high',
    )
  })

  it('treats dates as weak evidence and never prefers the latest', () => {
    const result = recommend(file('a/trip.mp4', JUN), file('b/trip.mp4', JAN))
    expect(result).toMatchObject({ fileId: 'b/trip.mp4', confidence: 'low' })
    expect(result.reasons).toEqual(['It has the earliest modified date.'])
  })

  it('does not let a date outweigh a copy name or an unsuitable folder', () => {
    expect(recommend(file('a/trip (1).mp4', JAN), file('a/trip.mp4', JUN)).fileId).toBe(
      'a/trip.mp4',
    )
    expect(recommend(file('Downloads/trip.mp4', JAN), file('Videos/trip.mp4', JUN)).fileId).toBe(
      'Videos/trip.mp4',
    )
  })

  it('recommends nothing when the metadata is identical', () => {
    const result = recommend(file('a/trip.mp4'), file('b/trip.mp4'))
    expect(result).toMatchObject({ fileId: null, confidence: 'none' })
    expect(result.reasons[0]).toMatch(/no reason to prefer/)
    expect(result.candidates).toHaveLength(2)
  })

  it('recommends nothing when the best copies are tied, but still rates the others', () => {
    const result = recommend(file('a/x.mp4'), file('b/x.mp4'), file('Downloads/x.mp4'))
    expect(result).toMatchObject({ fileId: null, confidence: 'none' })
    expect(result.reasons).toEqual(['2 copies are equally suitable, so the choice is yours.'])
    expect(result.candidates[2]?.score).toBe(-2)
  })

  it('treats dates within the precision of the file system as equal', () => {
    const later = new Date(Date.parse(JAN) + 1_500).toISOString()
    expect(recommend(file('a/x', JAN), file('b/x', later)).fileId).toBeNull()
  })

  it('ignores dates and says so when one is missing or unreadable', () => {
    const result = recommend(file('a/x.mp4', null), file('b/x.mp4', JAN), file('c/x.mp4', 'bad'))
    expect(result.fileId).toBeNull()
    expect(result.cautions).toEqual([
      'The modified date is missing for 2 copies, so dates were not compared.',
    ])
    expect(recommend(file('a/x.mp4', null), file('a/x (1).mp4', null)).fileId).toBe('a/x.mp4')
  })

  it('reports conflicting signals and lowers the confidence', () => {
    const agreeing = recommend(file('Videos/x y.mp4'), file('Downloads/x y.mp4'))
    const conflicting = recommend(file('Videos/x y.mp4', JUN), file('Downloads/x y.mp4', JAN))
    expect(agreeing).toMatchObject({ confidence: 'medium', cautions: [] })
    expect(conflicting).toMatchObject({
      fileId: 'Videos/x y.mp4',
      confidence: 'low',
      cautions: ['Another copy has an earlier modified date.'],
    })
  })

  it("names the recommended copy's own weakness", () => {
    const result = recommend(file('Downloads/trip.mp4'), file('Videos/trip.mp4.bak'))
    // Folder favours the backup by three, name favours the download by three.
    expect(result).toMatchObject({ fileId: null, confidence: 'none' })

    const older = recommend(file('Downloads/trip.mp4', JAN), file('Videos/trip.mp4.bak', JUN))
    expect(older).toMatchObject({ fileId: 'Downloads/trip.mp4', confidence: 'low' })
    expect(older.cautions[0]).toMatch(/download or temporary folder, "Downloads", and another/)
  })

  it('does not depend on the order of the files', () => {
    const files = [file('Backup/x.mp4'), file('Videos/x.mp4'), file('Desktop/x (1).mp4', JUN)]
    expect(recommend(...files.toReversed()).fileId).toBe(recommend(...files).fileId)
  })

  it('gives no advice on content that is not verified', () => {
    const base = { sha256: HASH, sizeBytes: 10 }
    const files = [file('a'), file('Downloads/a')]
    expect(recommendMaster({ ...base, files, verification: 'inconsistent' })).toBeNull()
    const other = file('b', JAN, { hashes: { md5: 'm', sha256: 'b'.repeat(64) } })
    expect(
      recommendMaster({ ...base, files: [file('a'), other], verification: 'verified' }),
    ).toBeNull()
  })
})
