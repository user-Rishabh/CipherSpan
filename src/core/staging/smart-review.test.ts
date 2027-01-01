import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import {
  addReviewTotals,
  calculateReviewTotals,
  getRecoverableBytes,
  listSelectedFiles,
  needsReview,
  type ReviewContext,
} from '@/core/staging/smart-review'
import type { OtherPlans } from '@/core/staging/staging-conflicts'
import { StagingManager } from '@/core/staging/staging-manager'
import type { PlanSource } from '@/core/staging/staging-types'
import { getStagingStatus } from '@/core/staging/staging-validator'
import { Database, DATABASE_NAME } from '@/storage/database'
import { IndexedDbStagingStore } from '@/storage/indexed-db-staging-store'
import { hashedFiles, DETECTED_AT } from '@/test/staging-fixtures'
import type { DuplicateGroup, FileNode, StagingSession } from '@/types'

vi.stubGlobal('IDBKeyRange', IDBKeyRange)

/**
 * beach: a clear best copy and two extra ones. cat: two copies that only differ by folder name, which says nothing.
 */
const FILES = {
  'Holiday/beach.jpg': 'sand and sea',
  'Downloads/beach (1).jpg': 'sand and sea',
  'Downloads/beach copy.jpg': 'sand and sea',
  'A/cat.jpg': 'meow',
  'B/cat.jpg': 'meow',
}
const BEST = 's1:Holiday/beach.jpg'
const EXTRA = ['s1:Downloads/beach (1).jpg', 's1:Downloads/beach copy.jpg'] as const

const LOCAL: ReviewContext = { source: 'local', rootName: 'Photos', removedIds: new Set() }

let factory: IDBFactory
let owner: string | null

beforeEach(() => {
  factory = new IDBFactory()
  owner = 'google:1001'
})

const flush = () => new Promise((resolve) => setTimeout(resolve, 30))

function open(others: () => readonly OtherPlans[] = () => []) {
  const store = new IndexedDbStagingStore(
    new Database(
      () => factory,
      DATABASE_NAME,
      () => owner,
    ),
  )
  return inspect(new StagingManager(store, others))
}

function inspect(manager: StagingManager) {
  const session = (): StagingSession => {
    const { session } = manager.getState()
    if (!session) throw new Error('No session')
    return session
  }
  const find = (name: string) => {
    const group = session().groups.find(({ files }) => files.some((file) => file.name === name))
    if (!group) throw new Error(`No group with ${name}`)
    return group
  }
  return {
    manager,
    session,
    find,
    decision: (name: string) => session().decisions[find(name).id],
    status: (name: string) => getStagingStatus(find(name), session().decisions[find(name).id]),
    selected: (context = LOCAL) =>
      session()
        .groups.flatMap((group) => listSelectedFiles(group, session().decisions[group.id], context))
        .map(({ id }) => id)
        .sort(),
    totals: (context = LOCAL) => calculateReviewTotals(session(), context),
  }
}

async function setup(files: Record<string, string> = FILES, others?: () => readonly OtherPlans[]) {
  const plan = open(others)
  await plan.manager.syncDetection(
    detectDuplicates('s1', hashedFiles(files), DETECTED_AT),
    'Photos',
  )
  return plan
}

/** The same group in Google Drive, or with the given files moved there. */
function toDrive(node: FileNode, path: string, ownedByMe: boolean | null = true): FileNode {
  return {
    ...node,
    relativePath: path,
    name: path.split('/').at(-1) ?? '',
    origin: {
      kind: 'google-drive',
      driveFileId: `drive-${path}`,
      webViewLink: null,
      thumbnailLink: null,
      parentIds: [],
      checksums: node.hashes ?? { md5: null, sha256: null },
      support: 'comparable',
      ownedByMe,
    },
  }
}

async function setupMixed(change: (node: FileNode) => FileNode, files = FILES) {
  const plan = open()
  const { groups } = detectDuplicates('s1', hashedFiles(files), DETECTED_AT)
  const mixed: DuplicateGroup[] = groups.map((group) => ({
    ...group,
    files: group.files.map(change) as unknown as DuplicateGroup['files'],
  }))
  await plan.manager.syncDetection({ scanId: 's1', groups: mixed }, 'Photos')
  return plan
}

describe('accepting all recommendations', () => {
  it('chooses the copy to keep, but selects nothing', async () => {
    const { manager, decision, status, selected } = await setup()
    expect(manager.acceptAllRecommendations(LOCAL)).toMatchObject({ groups: 1 })
    expect(decision('beach.jpg')).toMatchObject({
      retainedFileId: BEST,
      acceptedRecommendation: true,
      intent: 'open',
    })
    expect(status('beach.jpg')).toBe('ready')
    expect(selected()).toEqual([])
  })

  it('leaves groups without a clear suggestion to the user', async () => {
    const { manager, decision, find, session } = await setup()
    expect(find('cat.jpg').recommendation?.confidence).toBe('none')
    manager.acceptAllRecommendations(LOCAL)
    manager.stageAllEligible(LOCAL)
    expect(decision('cat.jpg')).toBeUndefined()
    expect(needsReview(find('cat.jpg'), session().decisions[find('cat.jpg').id], LOCAL)).toBe(true)
  })

  it('leaves out weak suggestions', async () => {
    // Only a generic name speaks against one copy, which is a lead of a single point.
    const { manager, find } = await setup({ 'A/beach.jpg': 'x', 'A/IMG_1234.jpg': 'x' })
    expect(find('beach.jpg').recommendation?.confidence).toBe('low')
    expect(manager.acceptAllRecommendations(LOCAL).groups).toBe(0)
  })

  it('preserves what the user has chosen', async () => {
    const { manager, find, decision } = await setup()
    manager.retain(find('beach.jpg').id, EXTRA[0])
    manager.acceptAllRecommendations(LOCAL)
    expect(decision('beach.jpg')).toMatchObject({
      retainedFileId: EXTRA[0],
      acceptedRecommendation: false,
    })
  })

  it('leaves excluded and changed groups alone', async () => {
    const { manager, find, status, session } = await setup()
    manager.setGroupExcluded(find('beach.jpg').id, true)
    // Each on its own, so that one can't hide a mistake of the other.
    manager.stageAllEligible(LOCAL)
    expect(status('beach.jpg')).toBe('excluded')
    manager.acceptAllRecommendations(LOCAL)
    expect(status('beach.jpg')).toBe('excluded')

    manager.setGroupExcluded(find('beach.jpg').id, false)
    manager.retain(find('beach.jpg').id, BEST)
    await manager.syncDetection(
      detectDuplicates(
        's1',
        hashedFiles({ ...FILES, 'New/beach.jpg': 'sand and sea' }),
        DETECTED_AT,
      ),
      'Photos',
    )
    const id = find('beach.jpg').id
    expect(session().decisions[id]?.groupChanged).toBe(true)
    manager.stageAllEligible(LOCAL)
    expect(session().decisions[id]?.retainedFileId).toBeNull()
  })

  it('never advises on a group that is not verified', async () => {
    const { manager, session } = await setupMixed((node) => node)
    const broken = {
      ...session(),
      groups: session().groups.map((group) => ({
        ...group,
        verification: 'inconsistent' as const,
      })),
    }
    const totals = calculateReviewTotals(broken, LOCAL)
    expect(totals).toMatchObject({ confidentGroups: 0, reviewGroups: 2, recoverableBytes: 0 })
    expect(manager.getState().session).not.toBeNull()
  })
})

describe('selecting all eligible duplicates', () => {
  it('selects every extra copy and never the copy to keep', async () => {
    const { manager, selected, status } = await setup()
    expect(manager.stageAllEligible(LOCAL)).toEqual({ groups: 1, files: 2, conflicts: 0 })
    expect(selected()).toEqual([...EXTRA])
    expect(status('beach.jpg')).toBe('staged')
  })

  it('uses the copy that the user keeps instead of the suggested one', async () => {
    const { manager, find, selected } = await setup()
    manager.retain(find('beach.jpg').id, EXTRA[0])
    manager.retain(find('cat.jpg').id, 's1:B/cat.jpg')
    manager.stageAllEligible(LOCAL)
    expect(selected()).toEqual(['s1:A/cat.jpg', EXTRA[1], BEST].sort())
  })

  it('does not select a file again that the user took out', async () => {
    const { manager, find, selected } = await setup()
    manager.stageAllEligible(LOCAL)
    manager.setFileStaged(find('beach.jpg').id, EXTRA[0], false, LOCAL)
    manager.stageAllEligible(LOCAL)
    expect(selected()).toEqual([EXTRA[1]])
    manager.unstageAll()
    expect(selected()).toEqual([])
    manager.stageAllEligible(LOCAL)
    expect(selected()).toEqual([EXTRA[1]])
  })

  it('clears the selection but keeps the choices', async () => {
    const { manager, selected, decision, status } = await setup()
    manager.stageAllEligible(LOCAL)
    manager.unstageAll()
    expect(selected()).toEqual([])
    expect(status('beach.jpg')).toBe('ready')
    expect(decision('beach.jpg')).toMatchObject({ retainedFileId: BEST, stagedAt: null })
  })

  it('leaves out files that are gone, and groups whose kept copy is gone', async () => {
    const { manager, selected } = await setup()
    const oneGone = { ...LOCAL, removedIds: new Set([EXTRA[0]]) }
    expect(manager.stageAllEligible(oneGone).files).toBe(1)
    expect(selected(oneGone)).toEqual([EXTRA[1]])
    manager.unstageAll()
    expect(manager.stageAllEligible({ ...LOCAL, removedIds: new Set([BEST]) }).files).toBe(0)
    expect(manager.stageAllEligible({ ...LOCAL, removedIds: new Set(EXTRA) }).groups).toBe(0)
  })

  it('selects a large number of groups in one write', async () => {
    const files: Record<string, string> = {}
    for (let index = 0; index < 1500; index += 1) {
      files[`Album/photo of trip ${index}a.jpg`] = `content ${index}`
      files[`Downloads/photo of trip ${index}a (1).jpg`] = `content ${index}`
    }
    const { manager, selected } = await setup(files)
    const write = vi.spyOn(IndexedDbStagingStore.prototype, 'saveDecisions')
    expect(manager.stageAllEligible(LOCAL)).toMatchObject({ groups: 1500, files: 1500 })
    expect(write).toHaveBeenCalledOnce()
    write.mockRestore()
    expect(selected().every((id) => id.includes('Downloads/'))).toBe(true)
  })

  it('skips unverified and excluded groups and never overrides existing staged selections', async () => {
    const { manager, find, selected, status } = await setup()
    const cat = find('cat.jpg')
    manager.setFileStaged(cat.id, 's1:B/cat.jpg', true, LOCAL)
    manager.setGroupExcluded(find('beach.jpg').id, true)
    expect(manager.stageAllEligible(LOCAL)).toEqual({ groups: 0, files: 0, conflicts: 0 })
    expect(status('beach.jpg')).toBe('excluded')
    expect(selected()).toEqual(['s1:B/cat.jpg'])
  })

  it('auto-selects tied verified groups when includeTied is enabled while preserving one copy', async () => {
    const { manager, find, selected, decision } = await setup()
    expect(manager.stageAllEligible(LOCAL, { includeTied: true })).toEqual({
      groups: 2,
      files: 3,
      conflicts: 0,
    })
    expect(selected()).toEqual(['s1:B/cat.jpg', ...EXTRA])
    expect(decision('cat.jpg')?.retainedFileId).toBe('s1:A/cat.jpg')
    expect(decision('cat.jpg')?.acceptedRecommendation).toBe(false)

    manager.setGroupExcluded(find('cat.jpg').id, true)
    manager.unstageAll()
    expect(manager.stageAllEligible(LOCAL, { includeTied: true })).toEqual({
      groups: 1,
      files: 2,
      conflicts: 0,
    })
  })
})

describe('Google Drive and both places', () => {
  const drive: ReviewContext = { ...LOCAL, source: 'google-drive' }
  const cross: ReviewContext = { ...LOCAL, source: 'cross' }

  it('selects own Drive files and leaves files of other people', async () => {
    const plan = await setupMixed((node) =>
      toDrive(node, `My Drive/${node.relativePath}`, !node.name.includes('(1)')),
    )
    expect(plan.manager.stageAllEligible(drive).files).toBe(1)
    expect(plan.selected(drive)).toEqual([EXTRA[1]])
    // The other person's copy is protected, so it can't slip into a cleanup later.
    expect(plan.decision('beach.jpg')?.excludedFileIds).toEqual([EXTRA[0]])
    expect(plan.totals(drive).selectedBytes).toBe('sand and sea'.length)
  })

  it('never selects files of this computer in a comparison', async () => {
    const plan = await setupMixed((node) =>
      node.name === 'beach copy.jpg' ? toDrive(node, 'My Drive/Old/beach copy.jpg') : node,
    )
    plan.manager.stageAllEligible(cross)
    expect(plan.selected(cross)).toEqual([EXTRA[1]])
    expect(plan.manager.setFileStaged(plan.find('beach.jpg').id, EXTRA[0], true, cross)).toBe(false)
  })

  it('auto-selects Drive copies in tied cross-environment groups by keeping the local copy', async () => {
    const plan = await setupMixed((node) =>
      node.relativePath === 'A/cat.jpg' ? toDrive(node, 'My Drive/Archive/cat.jpg') : node,
    )
    const result = plan.manager.stageAllEligible(cross, { includeTied: true })
    expect(result.files).toBe(1)
    expect(plan.decision('cat.jpg')?.retainedFileId).toBe('s1:B/cat.jpg')
    expect(plan.selected(cross)).toEqual(['s1:A/cat.jpg'])
  })

  it('leaves out a Drive file that may be the synced twin of a local one', async () => {
    const plan = await setupMixed((node) =>
      node.id === EXTRA[1] ? toDrive(node, 'My Drive/Photos/Holiday/beach.jpg') : node,
    )
    expect(plan.manager.stageAllEligible(cross).files).toBe(0)
    expect(needsReview(plan.find('beach.jpg'), undefined, cross)).toBe(true)
    plan.manager.retain(plan.find('beach.jpg').id, BEST)
    expect(plan.manager.stageAllEligible(cross).files).toBe(0)
  })

  it('does not use a file that another review relies on', async () => {
    const other = await setup()
    other.manager.retain(other.find('beach.jpg').id, EXTRA[0])
    other.manager.stage(other.find('beach.jpg').id)
    const others = [
      { source: 'google-drive' as PlanSource, ...other.manager.getState(), isLoaded: true },
    ]
    factory = new IDBFactory()
    const plan = await setup(FILES, () => others)
    expect(plan.manager.stageAllEligible(LOCAL)).toEqual({ groups: 0, files: 0, conflicts: 1 })
    expect(plan.manager.setFileStaged(plan.find('beach.jpg').id, EXTRA[0], true, LOCAL)).toBe(false)
    expect(plan.selected()).toEqual([])
  })

  it('waits until the other reviews are known', async () => {
    const plan = await setup(FILES, () => [
      { source: 'cross', isLoaded: false, session: null, otherSessions: [] },
    ])
    expect(plan.manager.stageAllEligible(LOCAL).files).toBe(0)
  })
})

describe('changing single files', () => {
  it('selects one copy and protects the others', async () => {
    const { manager, find, selected, decision } = await setup()
    const { id } = find('beach.jpg')
    expect(manager.setFileStaged(id, EXTRA[0], true, LOCAL)).toBe(true)
    expect(selected()).toEqual([EXTRA[0]])
    expect(decision('beach.jpg')?.retainedFileId).toBe(BEST)
    expect(manager.setFileStaged(id, EXTRA[1], true, LOCAL)).toBe(true)
    expect(selected()).toEqual([...EXTRA])
  })

  it('never lets the last copy go', async () => {
    const { manager, find, selected, decision } = await setup()
    const { id } = find('beach.jpg')
    manager.stageAllEligible(LOCAL)
    expect(manager.setFileStaged(id, BEST, true, LOCAL)).toBe(false)
    expect(selected()).toEqual([...EXTRA])
    expect(decision('beach.jpg')?.retainedFileId).toBe(BEST)
  })

  it('keeps another copy when the suggested one goes', async () => {
    const { manager, find, selected, decision } = await setup()
    const { id } = find('beach.jpg')
    expect(manager.setFileStaged(id, BEST, true, LOCAL)).toBe(true)
    expect(selected()).toEqual([BEST])
    expect(decision('beach.jpg')).toMatchObject({
      retainedFileId: EXTRA[0],
      acceptedRecommendation: false,
    })
    // Two copies are kept now, so the one that stands for the group may go as well.
    expect(manager.setFileStaged(id, EXTRA[0], true, LOCAL)).toBe(true)
    expect(decision('beach.jpg')?.retainedFileId).toBe(EXTRA[1])
    expect(manager.setFileStaged(id, EXTRA[1], true, LOCAL)).toBe(false)
  })

  it('works without a suggestion, from either side', async () => {
    const { manager, find, selected, decision } = await setup()
    const { id } = find('cat.jpg')
    expect(manager.setFileStaged(id, 's1:A/cat.jpg', true, LOCAL)).toBe(true)
    expect(selected()).toEqual(['s1:A/cat.jpg'])
    expect(decision('cat.jpg')?.retainedFileId).toBe('s1:B/cat.jpg')
    manager.reset(id)
    // The first copy to be kept marks the others.
    expect(manager.setFileStaged(id, 's1:A/cat.jpg', false, LOCAL)).toBe(true)
    expect(selected()).toEqual(['s1:B/cat.jpg'])
    expect(decision('cat.jpg')?.retainedFileId).toBe('s1:A/cat.jpg')
  })

  it('selects the extra copies of one group, but not without a clear choice', async () => {
    const { manager, find, selected, status } = await setup()
    expect(manager.stageGroup(find('cat.jpg').id, LOCAL)).toBe(false)
    const { id } = find('beach.jpg')
    expect(manager.stageGroup(id, LOCAL)).toBe(true)
    expect(selected()).toEqual([...EXTRA])
    manager.setGroupExcluded(id, true)
    expect(selected()).toEqual([])
    expect(manager.stageGroup(id, LOCAL)).toBe(true)
    expect(status('beach.jpg')).toBe('staged')
  })

  it('keeps the whole group once nothing is selected, and can bring it back', async () => {
    const { manager, find, status, decision, selected } = await setup()
    const { id } = find('beach.jpg')
    manager.stageAllEligible(LOCAL)
    for (const file of EXTRA) manager.setFileStaged(id, file, false, LOCAL)
    expect(status('beach.jpg')).toBe('excluded')
    manager.stageAllEligible(LOCAL)
    expect(selected()).toEqual([])

    manager.setGroupExcluded(id, false)
    expect(decision('beach.jpg')).toMatchObject({ retainedFileId: BEST, intent: 'open' })
    expect(status('beach.jpg')).toBe('ready')
  })

  it('withdraws the selection when another copy is kept', async () => {
    const { manager, find, selected } = await setup()
    manager.stageAllEligible(LOCAL)
    manager.retain(find('beach.jpg').id, EXTRA[0])
    expect(selected()).toEqual([])
  })
})

describe('totals', () => {
  const SIZE = 'sand and sea'.length

  it('describes the plan as it is', async () => {
    const { manager, find, totals } = await setup()
    expect(totals()).toEqual({
      groups: 2,
      copies: 3,
      recoverableBytes: 2 * SIZE + 4,
      confidentGroups: 1,
      acceptableGroups: 1,
      reviewGroups: 1,
      filesSelected: 0,
      selectedBytes: 0,
    })
    manager.stageAllEligible(LOCAL)
    manager.setFileStaged(find('beach.jpg').id, EXTRA[0], false, LOCAL)
    manager.setGroupExcluded(find('cat.jpg').id, true)
    expect(totals()).toMatchObject({
      recoverableBytes: 2 * SIZE,
      acceptableGroups: 0,
      reviewGroups: 0,
      filesSelected: 1,
      selectedBytes: SIZE,
    })
  })

  it('leaves out what has been removed', async () => {
    const { totals } = await setup()
    expect(totals({ ...LOCAL, removedIds: new Set(EXTRA) })).toMatchObject({ groups: 1, copies: 1 })
  })

  it('counts only what can be removed besides the suggested copy', async () => {
    const context: ReviewContext = { ...LOCAL, source: 'google-drive' }
    const mine = await setupMixed((node) => toDrive(node, node.relativePath))
    expect(getRecoverableBytes(mine.find('beach.jpg'), undefined, context)).toBe(2 * SIZE)
    const shared = await setupMixed((node) =>
      toDrive(node, node.relativePath, node.id !== EXTRA[0]),
    )
    expect(getRecoverableBytes(shared.find('beach.jpg'), undefined, context)).toBe(SIZE)
    // No copy stands out, and one of the two can't be removed anyway.
    const tied = await setupMixed((node) =>
      toDrive(node, node.relativePath, node.id !== 's1:A/cat.jpg'),
    )
    expect(getRecoverableBytes(tied.find('cat.jpg'), undefined, context)).toBe(4)
  })

  it('adds up several plans', async () => {
    const { totals } = await setup()
    expect(addReviewTotals([totals(), totals()])).toMatchObject({ groups: 4, copies: 6 })
    expect(addReviewTotals([])).toMatchObject({ groups: 0, filesSelected: 0 })
  })
})

describe('saving', () => {
  it('restores a bulk selection for the same user only', async () => {
    const x = await setup()
    x.manager.stageAllEligible(LOCAL)
    await flush()

    owner = 'google:2002'
    const y = open()
    await y.manager.load()
    expect(y.manager.getState().session).toBeNull()

    owner = 'google:1001'
    const again = open()
    await again.manager.load()
    expect(again.selected()).toEqual([...EXTRA])
  })

  it('says so when a bulk selection could not be saved', async () => {
    const { manager } = await setup()
    await flush()
    owner = null
    manager.stageAllEligible(LOCAL)
    await flush()
    expect(manager.getState().isPersistent).toBe(false)
  })
})
