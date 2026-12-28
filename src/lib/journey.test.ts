import { describe, expect, it } from 'vitest'

import { createSession } from '@/core/staging/staging-session'
import { getNextStep, getPlanProgress } from '@/lib/journey'
import type { SourceFacts } from '@/lib/overview'
import { DETECTED_AT, detection, TWO_GROUPS } from '@/test/staging-fixtures'
import type { StagingDecision, StagingSession } from '@/types'

const facts = (values: Partial<SourceFacts> = {}): SourceFacts => ({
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
  ...values,
})
const drive = (values: Partial<SourceFacts> = {}) => facts({ kind: 'google-drive', ...values })
const compared = { filesListed: 5, duplicateGroups: 2, openGroups: 2, copiesToRemove: 0 }

describe('getNextStep', () => {
  it('starts with a place to scan', () => {
    expect(getNextStep([facts(), drive()], null)).toMatchObject({ step: 'connect' })
    // An empty folder has nothing to compare.
    expect(getNextStep([facts({ filesListed: 0 }), drive()], null).step).toBe('connect')
  })

  it('leads through finding, reviewing and removing', () => {
    expect(getNextStep([facts({ filesListed: 5 }), drive()], null)).toMatchObject({
      kind: 'find',
      source: 'local',
    })
    expect(getNextStep([facts(), drive(compared)], null)).toMatchObject({
      kind: 'review',
      source: 'google-drive',
    })
    expect(
      getNextStep([facts({ ...compared, openGroups: 1, copiesToRemove: 1 }), drive()], null),
    ).toMatchObject({ kind: 'remove', source: 'local' })
  })

  it('never offers to remove files that were not scanned on this visit', () => {
    const saved = facts({ ...compared, copiesToRemove: 3, savedPlanDate: DETECTED_AT })
    expect(getNextStep([saved, drive()], null)).toMatchObject({ kind: 'scan-again' })
  })

  it('tells a finished review from a scan without duplicates', () => {
    expect(getNextStep([facts({ ...compared, openGroups: 0 }), drive()], null).kind).toBe('done')
    expect(
      getNextStep([facts({ filesListed: 5, duplicateGroups: 0, openGroups: 0 }), drive()], null)
        .kind,
    ).toBe('no-duplicates')
  })

  it('does not say that there are no duplicates if not every file could be compared', () => {
    const local = facts({ filesListed: 5, duplicateGroups: 0, openGroups: 0 })
    const unsure = { filesListed: 5, duplicateGroups: 0, openGroups: 0, isIncomplete: true }
    expect(getNextStep([local, drive(unsure)], null).kind).toBe('incomplete')
    expect(getNextStep([facts(unsure), drive()], null).kind).toBe('incomplete')
  })

  it('asks for a new scan if the scan of a folder stopped early', () => {
    const stopped = facts({ filesListed: 5, wasStopped: true })
    expect(getNextStep([stopped, drive()], null)).toMatchObject({
      kind: 'scan-stopped',
      source: 'local',
    })
  })

  it('does not take a stopped Drive scan for a Drive without duplicates', () => {
    const local = facts({ filesListed: 5, duplicateGroups: 0, openGroups: 0 })
    for (const filesListed of [0, 5]) {
      const stopped = drive({ filesListed, wasStopped: true, isIncomplete: true })
      expect(getNextStep([local, stopped], null)).toMatchObject({
        kind: 'scan-stopped',
        source: 'google-drive',
      })
    }
  })

  it('includes the comparison of both places', () => {
    const done = [facts({ ...compared, openGroups: 0 }), drive({ ...compared, openGroups: 0 })]
    expect(getNextStep(done, { openGroups: 1, copiesToRemove: 0 })).toMatchObject({
      kind: 'review',
      source: 'cross',
    })
    expect(getNextStep(done, { openGroups: 1, copiesToRemove: 2 })).toMatchObject({
      kind: 'remove',
      source: 'cross',
    })
  })
})

describe('getPlanProgress', () => {
  const NONE: ReadonlySet<string> = new Set()
  const base = createSession(detection(TWO_GROUPS, 's1'), 'Photos', DETECTED_AT, undefined)
  const [first] = base.groups
  if (!first) throw new Error('The fixture has no groups')
  const decide = (values: Partial<StagingDecision>): StagingSession => ({
    ...base,
    decisions: {
      [first.id]: {
        retainedFileId: first.files[0]?.id ?? null,
        acceptedRecommendation: false,
        excludedFileIds: [],
        intent: 'open',
        stagedAt: null,
        groupChanged: false,
        ...values,
      },
    },
  })

  it('keeps a group open until its copies are on the removal list', () => {
    expect(getPlanProgress('local', base, NONE)).toEqual({ openGroups: 2, copiesToRemove: 0 })
    expect(getPlanProgress('local', decide({}), NONE).openGroups).toBe(2)
    expect(getPlanProgress('local', decide({ intent: 'excluded' }), NONE).openGroups).toBe(1)
  })

  it('counts marked copies that are still there and can be removed', () => {
    const staged = decide({ intent: 'staged', stagedAt: DETECTED_AT })
    const marked = first.files.length - 1
    expect(getPlanProgress('local', staged, NONE)).toEqual({
      openGroups: 1,
      copiesToRemove: marked,
    })
    const removed = new Set([first.files[1]?.id ?? ''])
    expect(getPlanProgress('local', staged, removed).copiesToRemove).toBe(marked - 1)
    // In a comparison with Google Drive, files on this computer always stay.
    expect(getPlanProgress('cross', staged, NONE).copiesToRemove).toBe(0)
  })

  it('leaves out Drive files that belong to someone else', () => {
    const staged = decide({ intent: 'staged', stagedAt: DETECTED_AT })
    const withOwner = (ownedByMe: boolean): StagingSession => ({
      ...staged,
      groups: staged.groups.map((group) => ({
        ...group,
        files: group.files.map((file) => ({
          ...file,
          sourceKind: 'google-drive' as const,
          drive: { fileId: file.id, webViewLink: null, ownedByMe },
        })),
      })),
    })
    expect(getPlanProgress('google-drive', withOwner(true), NONE).copiesToRemove).toBe(
      first.files.length - 1,
    )
    expect(getPlanProgress('google-drive', withOwner(false), NONE).copiesToRemove).toBe(0)
  })
})
