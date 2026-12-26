import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { generateManifest } from '@/core/staging/manifest-generator'
import { validateManifest } from '@/core/staging/manifest-validator'
import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import { StagingManager } from '@/core/staging/staging-manager'
import { findReusableDecisions, OPEN_DECISION } from '@/core/staging/staging-session'
import type { StagingStore } from '@/core/staging/staging-types'
import { getStagingStatus, validateForStaging } from '@/core/staging/staging-validator'
import { filterReviewItems, listReviewItems } from '@/lib/review-list'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { createTestDatabase } from '@/test/test-database'
import { detection, DETECTED_AT, TWO_GROUPS } from '@/test/staging-fixtures'
import type { StagingGroup, StagingSession } from '@/types'

vi.stubGlobal('IDBKeyRange', IDBKeyRange)

let factory: IDBFactory

beforeEach(() => {
  factory = new IDBFactory()
})

const openManager = () =>
  new StagingManager(new IndexedDbStagingStore(createTestDatabase(() => factory)))

async function setup(contents: Record<string, string> = TWO_GROUPS, scanId = 's1') {
  const manager = openManager()
  await manager.syncDetection(detection(contents, scanId), 'Photos')
  return inspect(manager)
}

function inspect(manager: StagingManager) {
  const session = (): StagingSession => {
    const { session } = manager.getState()
    if (!session) throw new Error('No session')
    return session
  }
  const group = (index: number): StagingGroup => {
    const found = session().groups[index]
    if (!found) throw new Error('No group')
    return found
  }
  return {
    manager,
    session,
    group,
    id: (index: number) => group(index).id,
    decision: (index: number) => session().decisions[group(index).id],
    status: (index: number) => getStagingStatus(group(index), session().decisions[group(index).id]),
    totals: () => calculateStagingTotals(session()),
  }
}

/** Waits until writes that are still in flight have reached the database. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 30))

describe('review workflow', () => {
  it('starts with every group unreviewed and nothing selected', async () => {
    const { session, status, totals } = await setup()
    expect(session().decisions).toEqual({})
    expect([status(0), status(1)]).toEqual(['unreviewed', 'unreviewed'])
    expect(totals()).toEqual({
      groups: 2,
      reviewedGroups: 0,
      stagedGroups: 0,
      filesMarked: 0,
      potentialBytes: 2 * 10 + 4,
      stagedBytes: 0,
    })
  })

  it('goes from review to staged and back', async () => {
    const { manager, id, status, decision, totals } = await setup()
    manager.startReview(id(0))
    expect(status(0)).toBe('under-review')
    manager.retain(id(0), 's1:a/one.txt')
    expect(status(0)).toBe('ready')
    expect(totals()).toMatchObject({ reviewedGroups: 1, stagedGroups: 0, stagedBytes: 0 })

    expect(manager.stage(id(0))).toBe(true)
    expect(status(0)).toBe('staged')
    expect(totals()).toMatchObject({ stagedGroups: 1, filesMarked: 2, stagedBytes: 20 })

    manager.unstage(id(0))
    expect(status(0)).toBe('ready')
    expect(decision(0)).toMatchObject({ retainedFileId: 's1:a/one.txt', stagedAt: null })
    manager.reset(id(0))
    expect(status(0)).toBe('unreviewed')
  })

  it('refuses to stage a group without a retained copy', async () => {
    const { manager, id, status, group, decision } = await setup()
    expect(manager.stage(id(0))).toBe(false)
    manager.startReview(id(0))
    expect(manager.stage(id(0))).toBe(false)
    expect(status(0)).toBe('under-review')
    expect(validateForStaging(group(0), decision(0))).toEqual(['no-retained-file'])
  })

  it('withdraws approval when the retained copy or an exclusion changes', async () => {
    const { manager, id, status, decision } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.stage(id(0))
    manager.retain(id(0), 's1:b/one.txt')
    expect(status(0)).toBe('ready')
    expect(decision(0)?.retainedFileId).toBe('s1:b/one.txt')

    manager.stage(id(0))
    manager.setFileExcluded(id(0), 's1:c/copy.txt', true)
    expect(status(0)).toBe('ready')
  })

  it('never counts or proposes an excluded file', async () => {
    const { manager, id, status, totals } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.setFileExcluded(id(0), 's1:c/copy.txt', true)
    manager.stage(id(0))
    expect(totals()).toMatchObject({ filesMarked: 1, stagedBytes: 10, potentialBytes: 10 + 4 })

    manager.setFileExcluded(id(0), 's1:b/one.txt', true)
    expect(status(0)).toBe('needs-attention')
    expect(manager.stage(id(0))).toBe(false)
    expect(totals()).toMatchObject({ filesMarked: 0, stagedBytes: 0, potentialBytes: 4 })

    manager.setFileExcluded(id(0), 's1:b/one.txt', false)
    expect(status(0)).toBe('ready')
  })

  it('keeps retained and excluded files apart', async () => {
    const { manager, id, decision } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.setFileExcluded(id(0), 's1:a/one.txt', true)
    expect(decision(0)?.excludedFileIds).toEqual([])
    manager.setFileExcluded(id(0), 's1:b/one.txt', true)
    manager.retain(id(0), 's1:b/one.txt')
    expect(decision(0)).toMatchObject({ retainedFileId: 's1:b/one.txt', excludedFileIds: [] })
  })

  it('ignores files and groups it does not know', async () => {
    const { manager, id, session } = await setup()
    manager.retain(id(0), 's1:x.bin')
    manager.setFileExcluded(id(0), 'unknown', true)
    manager.retain('unknown', 's1:x.bin')
    expect(manager.stage('unknown')).toBe(false)
    expect(session().decisions).toEqual({})
  })

  it('excludes and includes a whole group', async () => {
    const { manager, id, status, totals } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.stage(id(0))
    manager.setGroupExcluded(id(0), true)
    expect(status(0)).toBe('excluded')
    expect(manager.stage(id(0))).toBe(false)
    expect(totals()).toMatchObject({ reviewedGroups: 1, stagedBytes: 0, potentialBytes: 4 })
    manager.setGroupExcluded(id(0), false)
    expect(status(0)).toBe('ready')
  })

  it('stages only the ready groups at once', async () => {
    const { manager, id, status, totals } = await setup()
    manager.startReview(id(0))
    manager.retain(id(1), 's1:x.bin')
    manager.stageAllReady()
    expect([status(0), status(1)]).toEqual(['under-review', 'staged'])
    expect(totals()).toMatchObject({ stagedGroups: 1, filesMarked: 1, stagedBytes: 4 })
  })
})

describe('recommendations', () => {
  const FILES = {
    'Videos/trip.mp4': 'film',
    'Downloads/trip (1).mp4': 'film',
    'Desk/t.bak': 'film',
  }
  const BEST = 's1:Videos/trip.mp4'

  it('never selects, stages or changes anything by itself', async () => {
    const { group, session, status, totals } = await setup(FILES)
    expect(group(0).recommendation?.fileId).toBe(BEST)
    expect(session().decisions).toEqual({})
    expect(status(0)).toBe('unreviewed')
    expect(totals()).toMatchObject({ reviewedGroups: 0, stagedGroups: 0, stagedBytes: 0 })
  })

  it('selects the copy when accepted, but does not stage the group', async () => {
    const { manager, id, status, decision, totals } = await setup(FILES)
    manager.acceptRecommendation(id(0))
    expect(decision(0)).toMatchObject({
      retainedFileId: BEST,
      acceptedRecommendation: true,
      intent: 'open',
    })
    expect(status(0)).toBe('ready')
    expect(totals().filesMarked).toBe(0)
  })

  it('lets the user override it, exclude files and change their mind', async () => {
    const { manager, id, status, decision } = await setup(FILES)
    manager.acceptRecommendation(id(0))
    manager.stage(id(0))
    manager.retain(id(0), 's1:Desk/t.bak')
    expect(status(0)).toBe('ready')
    expect(decision(0)).toMatchObject({
      retainedFileId: 's1:Desk/t.bak',
      acceptedRecommendation: false,
    })
    manager.setFileExcluded(id(0), BEST, true)
    expect(decision(0)?.excludedFileIds).toEqual([BEST])
    manager.acceptRecommendation(id(0))
    expect(decision(0)).toMatchObject({ retainedFileId: BEST, excludedFileIds: [] })
  })

  it('does not withdraw approval when the recommended copy is already kept', async () => {
    const { manager, id, status, decision } = await setup(FILES)
    manager.retain(id(0), BEST)
    manager.stage(id(0))
    manager.acceptRecommendation(id(0))
    expect(status(0)).toBe('staged')
    expect(decision(0)?.acceptedRecommendation).toBe(false)
  })

  it('does nothing without a recommendation, or for an excluded group', async () => {
    const tied = await setup({ 'a/x': 'film', 'b/x': 'film' })
    tied.manager.acceptRecommendation(tied.id(0))
    expect(tied.session().decisions).toEqual({})
    const { manager, id, status } = await setup(FILES)
    manager.setGroupExcluded(id(0), true)
    manager.acceptRecommendation(id(0))
    expect(status(0)).toBe('excluded')
  })

  it('upgrades a plan saved before recommendations, leaving its decisions alone', async () => {
    const { session, id } = await setup(FILES)
    const stagedAt = '2026-12-23T18:30:00.000Z'
    const saved = {
      ...session(),
      groups: session().groups.map((group) => ({ ...group, recommendation: null })),
      decisions: {
        // Exactly what version 0.5.0 stored, without the newer field.
        [id(0)]: {
          retainedFileId: 's1:Desk/t.bak',
          excludedFileIds: [],
          intent: 'staged',
          stagedAt,
          groupChanged: false,
        },
      },
    } as unknown as StagingSession
    await new IndexedDbStagingStore(createTestDatabase(() => factory)).saveSession(saved)

    const reopened = openManager()
    await reopened.load()
    const plan = inspect(reopened)
    expect(plan.group(0).recommendation?.fileId).toBe(BEST)
    expect(plan.status(0)).toBe('staged')
    expect(plan.decision(0)).toEqual({
      ...OPEN_DECISION,
      retainedFileId: 's1:Desk/t.bak',
      intent: 'staged',
      stagedAt,
    })
  })

  it('keeps a manual choice when the same scan is compared again', async () => {
    const { manager, id, decision, status } = await setup(FILES)
    manager.retain(id(0), 's1:Desk/t.bak')
    manager.stage(id(0))
    await manager.syncDetection(detection(FILES), 'Photos')
    expect(status(0)).toBe('staged')
    expect(decision(0)?.retainedFileId).toBe('s1:Desk/t.bak')
  })

  it('records in the manifest how the copy was chosen', async () => {
    const { manager, id, session } = await setup(FILES)
    const selection = () => {
      const manifest = generateManifest(session(), DETECTED_AT, true)
      expect(validateManifest(JSON.parse(JSON.stringify(manifest)))).toEqual([])
      return manifest.groups[0]?.selection
    }
    manager.acceptRecommendation(id(0))
    expect(selection()).toMatchObject({
      method: 'accepted-recommendation',
      recommendation: { fileId: BEST, confidence: 'medium' },
    })
    manager.retain(id(0), 's1:Desk/t.bak')
    expect(selection()).toMatchObject({
      method: 'user',
      reason: expect.stringMatching(/different/),
    })
  })
})

describe('validation', () => {
  it('reports every kind of invalid group, and never treats it as staged', async () => {
    const { group } = await setup()
    const good = group(0)
    const [first, ...others] = good.files
    if (!first) throw new Error('No file')
    const staged = { ...OPEN_DECISION, retainedFileId: first.id, intent: 'staged' as const }
    const cases: [Partial<StagingGroup>, string][] = [
      [{ files: [first] }, 'too-few-files'],
      [{ files: [first, first] }, 'repeated-file'],
      [{ files: [{ ...first, hashes: { md5: '', sha256: '' } }, ...others] }, 'incomplete-hash'],
      [{ files: [{ ...first, sizeBytes: 11 }, ...others] }, 'content-mismatch'],
      [{ sha256: 'f'.repeat(64) }, 'content-mismatch'],
      [{ verification: 'inconsistent' }, 'contradictory-hashes'],
      [{ files: [...others] }, 'retained-file-missing'],
    ]
    expect(getStagingStatus(good, staged)).toBe('staged')
    for (const [change, issue] of cases) {
      const broken = { ...good, ...change }
      expect(validateForStaging(broken, staged)).toContain(issue)
      expect(getStagingStatus(broken, staged)).toBe('needs-attention')
    }
    const conflicting = { ...staged, excludedFileIds: [first.id] }
    expect(validateForStaging(good, conflicting)).toEqual(['retained-file-excluded'])
  })
})

describe('persistence', () => {
  it('restores the plan and its decisions after a reload', async () => {
    const { manager, id, session } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.stage(id(0))
    manager.startReview(id(1))
    manager.reset(id(1))
    const before = session()
    await flush()

    const reopened = openManager()
    await reopened.load()
    expect(reopened.getState().session).toEqual(before)
    expect(inspect(reopened).totals()).toMatchObject({ stagedGroups: 1, stagedBytes: 20 })
  })

  it('stores no file handles', async () => {
    const { session } = await setup()
    expect(JSON.stringify(session())).not.toMatch(/handle|origin/)
  })

  it('deletes a plan and its decisions for good', async () => {
    const { manager, id } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.deleteSession('s1')
    expect(manager.getState().session).toBeNull()
    await flush()
    expect(await new IndexedDbStagingStore(createTestDatabase(() => factory)).load()).toEqual([])

    await manager.syncDetection(detection(TWO_GROUPS), 'Photos')
    expect(manager.getState().session?.decisions).toEqual({})
  })

  it('ignores saved plans of an unknown version', async () => {
    const { session } = await setup()
    const store = new IndexedDbStagingStore(createTestDatabase(() => factory))
    await store.saveSession({ ...session(), scanId: 'new', schemaVersion: 2 as 1 })
    expect((await store.load()).map(({ scanId }) => scanId)).toEqual(['s1'])
  })

  it('stays usable and says so when the browser cannot save', async () => {
    const fail = () => Promise.reject(new Error('blocked'))
    const store: StagingStore = {
      load: fail,
      saveSession: fail,
      saveDecisions: fail,
      deleteSession: fail,
    }
    const { manager, id, status } = inspect(new StagingManager(store))
    await manager.syncDetection(detection(TWO_GROUPS), 'Photos')
    manager.retain(id(0), 's1:a/one.txt')
    expect(status(0)).toBe('ready')
    expect(manager.getState()).toMatchObject({ isLoaded: true, isPersistent: false })
  })
})

describe('later scans', () => {
  it('keeps decisions when the same scan gives the same groups', async () => {
    const { manager, id, status } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.stage(id(0))
    await manager.syncDetection(detection(TWO_GROUPS), 'Photos')
    expect(status(0)).toBe('staged')
  })

  it('withdraws approval when a group gains a file the user has not seen', async () => {
    const { manager, id, status, totals } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.stage(id(0))
    await manager.syncDetection(detection({ ...TWO_GROUPS, 'd/new.txt': '0123456789' }), 'Photos')
    expect(status(0)).toBe('needs-attention')
    expect(manager.stage(id(0))).toBe(false)
    expect(totals().stagedBytes).toBe(0)
    manager.retain(id(0), 's1:d/new.txt')
    expect(status(0)).toBe('ready')
  })

  it('keeps an earlier plan apart from a new scan, and across a reload', async () => {
    const { manager, id, session } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    await manager.syncDetection(detection(TWO_GROUPS, 's2'), 'Photos')
    expect(session().scanId).toBe('s2')
    expect(session().decisions).toEqual({})
    expect(manager.getState().otherSessions.map(({ scanId }) => scanId)).toEqual(['s1'])

    manager.openSession('s1')
    expect(session().scanId).toBe('s1')
    await flush()
    const reopened = openManager()
    await reopened.load()
    const { session: restored, otherSessions } = reopened.getState()
    const earlier = [restored, ...otherSessions].find((plan) => plan?.scanId === 's1')
    expect(Object.values(earlier?.decisions ?? {})).toHaveLength(1)
  })

  it('drops an earlier plan that has no decisions', async () => {
    const { manager, id } = await setup()
    manager.startReview(id(0))
    await manager.syncDetection(detection(TWO_GROUPS, 's2'), 'Photos')
    expect(manager.getState().otherSessions).toEqual([])
    await flush()
    expect(await new IndexedDbStagingStore(createTestDatabase(() => factory)).load()).toHaveLength(
      1,
    )
  })

  it('reuses matching decisions on request, but not the approval', async () => {
    const { manager, id, status, decision, session } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.setFileExcluded(id(0), 's1:c/copy.txt', true)
    manager.stage(id(0))
    manager.setGroupExcluded(id(1), true)
    await manager.syncDetection(detection(TWO_GROUPS, 's2'), 'Photos')
    expect([status(0), status(1)]).toEqual(['unreviewed', 'unreviewed'])

    manager.reuseDecisions('s1')
    expect([status(0), status(1)]).toEqual(['ready', 'excluded'])
    expect(decision(0)).toMatchObject({
      retainedFileId: 's2:a/one.txt',
      excludedFileIds: ['s2:c/copy.txt'],
      stagedAt: null,
    })
    const [source] = manager.getState().otherSessions
    expect(source && findReusableDecisions(session(), source)).toEqual([])
  })

  it('does not reuse decisions when content or paths differ', async () => {
    const { manager, id, session } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    manager.retain(id(1), 's1:x.bin')
    const changed = {
      'a/one.txt': '9876543210',
      'b/one.txt': '9876543210',
      'x.bin': 'data',
      'moved/y.bin': 'data',
    }
    await manager.syncDetection(detection(changed, 's2'), 'Photos')
    manager.reuseDecisions('s1')
    expect(session().decisions).toEqual({})
  })

  it('handles a later scan without duplicates', async () => {
    const { manager, id } = await setup()
    manager.retain(id(0), 's1:a/one.txt')
    await manager.syncDetection(detection({ a: '1', b: '22' }, 's2'), 'Other')
    expect(manager.getState().session).toBeNull()
    expect(manager.getState().otherSessions).toHaveLength(1)
  })
})

describe('manifest', () => {
  const AT = '2026-12-23T19:00:00.000Z'

  async function stagedPlan() {
    const plan = await setup({ ...TWO_GROUPS, p: 'zz', q: 'zz', u: 'k', v: 'k' })
    const find = (path: string) =>
      plan.session().groups.find((g) => g.files.some((f) => f.relativePath === path))?.id ?? ''
    plan.manager.retain(find('a/one.txt'), 's1:b/one.txt')
    plan.manager.setFileExcluded(find('a/one.txt'), 's1:c/copy.txt', true)
    plan.manager.stage(find('a/one.txt'))
    plan.manager.retain(find('x.bin'), 's1:x.bin')
    plan.manager.setGroupExcluded(find('p'), true)
    return plan
  }

  /** The parsed file, as a later reader would see it. */
  function exported(session: StagingSession) {
    return JSON.parse(JSON.stringify(generateManifest(session, AT, true)))
  }

  it('describes staged, ready and excluded groups, and leaves out unreviewed ones', async () => {
    const { session } = await stagedPlan()
    const manifest = exported(session())
    expect(validateManifest(manifest)).toEqual([])
    expect(manifest).toMatchObject({
      schemaVersion: 2,
      documentType: 'cleanup-plan',
      authorizesDeletion: false,
      revalidation: { required: true },
      totals: {
        groups: 4,
        unreviewedGroups: 1,
        stagedGroups: 1,
        removalCandidates: 1,
        stagedBytes: 10,
      },
    })
    expect(manifest.notice).toMatch(/does not authorize/)

    const [staged, ready, excluded] = manifest.groups
    expect(staged).toMatchObject({
      scanId: 's1',
      stagingStatus: 'staged',
      userApproval: { approved: true, approvedAt: expect.any(String) },
      selection: { method: 'user', recommendation: { engineVersion: 1 } },
      retainedFile: { relativePath: 'b/one.txt', source: 'local' },
      removalCandidates: [
        {
          relativePath: 'a/one.txt',
          sizeBytes: 10,
          sha256: staged.sha256,
          md5: expect.any(String),
        },
      ],
      excludedFiles: [{ relativePath: 'c/copy.txt' }],
      undecidedFiles: [],
    })
    expect(ready).toMatchObject({
      stagingStatus: 'ready',
      userApproval: { approved: false, approvedAt: null },
      removalCandidates: [],
      undecidedFiles: [{ relativePath: 'y.bin' }],
    })
    expect(excluded).toMatchObject({
      stagingStatus: 'excluded',
      retainedFile: null,
      removalCandidates: [],
    })
    expect(excluded.excludedFiles).toHaveLength(2)
  })

  it('rejects a manifest that was damaged or made unsafe', async () => {
    const { session } = await stagedPlan()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- edits untyped JSON
    const damage: [string, (manifest: any) => void][] = [
      ['authorizes deletion', (m) => (m.authorizesDeletion = true)],
      ['wrong version', (m) => (m.schemaVersion = 1)],
      ['no revalidation', (m) => (m.revalidation.required = false)],
      ['no retained file', (m) => (m.groups[0].retainedFile = null)],
      [
        'retained file also removed',
        (m) => m.groups[0].removalCandidates.push(m.groups[0].retainedFile),
      ],
      [
        'excluded file also removed',
        (m) => m.groups[0].removalCandidates.push(m.groups[0].excludedFiles[0]),
      ],
      ['different content', (m) => (m.groups[0].removalCandidates[0].sha256 = 'a'.repeat(64))],
      ['different size', (m) => (m.groups[0].removalCandidates[0].sizeBytes = 11)],
      ['bad hash', (m) => (m.groups[0].sha256 = 'abc')],
      ['no approval', (m) => (m.groups[0].userApproval.approved = false)],
      ['unapproved removal', (m) => (m.groups[1].removalCandidates = m.groups[1].undecidedFiles)],
      ['repeated group', (m) => m.groups.push(m.groups[0])],
      ['wrong total', (m) => (m.totals.stagedBytes = 999)],
      ['missing path', (m) => delete m.groups[0].retainedFile.relativePath],
      [
        'unknown recommended file',
        (m) =>
          (m.groups[0].selection.recommendation = {
            ...m.groups[0].selection.recommendation,
            confidence: 'high',
            fileId: 'x',
          }),
      ],
      ['method without a file', (m) => (m.groups[2].selection.method = 'user')],
      ['no groups', (m) => delete m.groups],
    ]
    for (const [name, apply] of damage) {
      const manifest = exported(session())
      apply(manifest)
      expect(validateManifest(manifest), name).not.toEqual([])
    }
    for (const value of [null, [], 'text', {}]) expect(validateManifest(value)).not.toEqual([])
  })
})

describe('staging list', () => {
  it('filters by status but keeps open groups listed', async () => {
    const { manager, session, id } = await setup()
    manager.retain(id(1), 's1:x.bin')
    const context = { source: 'local', rootName: 'Photos', removedIds: new Set<string>() } as const
    const items = listReviewItems([{ source: 'local', session: session(), context }])
    const list = (status: 'ready' | 'all', pinned: string[] = [], query = '') =>
      filterReviewItems(items, query, status, new Set(pinned.map((id) => `local:${id}`))).map(
        ({ group }) => group.id,
      )
    expect(list('all')).toEqual([id(0), id(1)])
    expect(list('ready')).toEqual([id(1)])
    expect(list('ready', [id(0)])).toEqual([id(0), id(1)])
    expect(list('all', [], 'copy')).toEqual([id(0)])
  })
})
