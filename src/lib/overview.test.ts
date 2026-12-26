import { describe, expect, it } from 'vitest'

import { createSession } from '@/core/staging/staging-session'
import { getSourceFacts, getStorageByType, sumKnown } from '@/lib/overview'
import { DETECTED_AT, detection, hashedFiles, TWO_GROUPS } from '@/test/staging-fixtures'

const NONE: ReadonlySet<string> = new Set()

const session = (scanId = 's1') =>
  createSession(detection(TWO_GROUPS, scanId), 'Photos', DETECTED_AT, undefined)

describe('getSourceFacts', () => {
  it('knows nothing without data, instead of claiming zero', () => {
    const facts = getSourceFacts({
      kind: 'local',
      files: null,
      detection: null,
      session: null,
      removedIds: NONE,
    })
    expect(facts).toEqual({
      kind: 'local',
      filesListed: null,
      bytesListed: null,
      duplicateGroups: null,
      extraCopies: null,
      redundantBytes: null,
      reviewedGroups: null,
      stagedBytes: null,
      openGroups: null,
      copiesToRemove: null,
      savedPlanDate: null,
    })
  })

  it('reports an empty scan as zero files, but duplicates as unknown', () => {
    const facts = getSourceFacts({
      kind: 'local',
      files: [],
      detection: null,
      session: null,
      removedIds: NONE,
    })
    expect(facts).toMatchObject({ filesListed: 0, bytesListed: 0, duplicateGroups: null })
  })

  it('falls back to a saved plan and says from when it is', () => {
    const facts = getSourceFacts({
      kind: 'local',
      files: null,
      detection: null,
      session: session(),
      removedIds: NONE,
    })
    expect(facts).toMatchObject({
      duplicateGroups: 2,
      redundantBytes: 24,
      reviewedGroups: 0,
      savedPlanDate: DETECTED_AT,
    })
  })

  it('no longer counts files that a cleanup has removed', () => {
    const facts = getSourceFacts({
      kind: 'local',
      files: null,
      detection: null,
      session: session(),
      removedIds: new Set(['s1:b/one.txt', 's1:unknown']),
    })
    expect(facts).toMatchObject({ redundantBytes: 14, duplicateGroups: 2 })
  })

  it('does not mix a new scan with an older plan', () => {
    const files = hashedFiles({ a: 'x' }, 's2')
    const scanned = getSourceFacts({
      kind: 'local',
      files,
      detection: null,
      session: session(),
      removedIds: NONE,
    })
    expect(scanned).toMatchObject({ duplicateGroups: null, stagedBytes: null })
    const compared = getSourceFacts({
      kind: 'local',
      files,
      detection: { scanId: 's2', groupCount: 0, extraCopies: 0, redundantBytes: 0 },
      session: session(),
      removedIds: NONE,
    })
    expect(compared).toMatchObject({
      duplicateGroups: 0,
      reviewedGroups: null,
      savedPlanDate: null,
    })
  })
})

describe('sumKnown', () => {
  it('ignores unknown values, but never turns only unknown ones into zero', () => {
    expect(sumKnown([null, 5, 2])).toBe(7)
    expect(sumKnown([0, null])).toBe(0)
    expect(sumKnown([null, null])).toBeNull()
  })
})

describe('getStorageByType', () => {
  it('groups by extension, leaves out files without a size, and puts the rest last', () => {
    const files = hashedFiles({ 'a.jpg': '12345', 'b.xyz': '1234567890', 'c.pdf': '1', d: '1' })
    const typed = files.map((file) => ({
      ...file,
      extension: file.name.includes('.') ? (file.name.split('.').at(-1) ?? null) : null,
    }))
    const [first] = typed
    if (!first) throw new Error('No file')
    const shares = getStorageByType([...typed, { ...first, sizeBytes: null }])
    expect(shares).toEqual([
      { label: 'Images', files: 1, bytes: 5 },
      { label: 'Documents', files: 1, bytes: 1 },
      { label: 'Other', files: 2, bytes: 11 },
    ])
  })
})
