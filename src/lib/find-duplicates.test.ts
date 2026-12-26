import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createFindDuplicates, createScanThenFind } from '@/lib/find-duplicates'
import { hashedFiles } from '@/test/staging-fixtures'
import type { FileNode, HashingProgress, ScanProgress } from '@/types'

const checked = hashedFiles({ a: 'x', b: 'x' }, 's1')
const unchecked: readonly FileNode[] = checked.map((file) => ({
  ...file,
  hashStatus: 'pending',
  hashes: null,
}))

describe('createFindDuplicates', () => {
  let scan: { scanId: string | null; files: readonly FileNode[] }
  let check: Pick<HashingProgress, 'scanId' | 'status'>
  const compare = vi.fn(async () => {})
  const checkContents = vi.fn(async (options: { again: boolean }) => void options)
  const planReading = vi.fn()
  const find = createFindDuplicates({
    getScan: () => scan,
    planReading,
    checkContents,
    getCheck: () => check,
    compare,
  })

  beforeEach(() => {
    vi.clearAllMocks()
    scan = { scanId: 's1', files: unchecked }
    check = { scanId: 's1', status: 'completed' }
  })

  it('reads the contents first, then compares', async () => {
    await find()
    expect(checkContents).toHaveBeenCalledWith({ again: false })
    expect(compare).toHaveBeenCalledOnce()
  })

  it('compares at once if everything has been read, unless asked to read again', async () => {
    scan = { scanId: 's1', files: checked }
    await find()
    expect(checkContents).not.toHaveBeenCalled()
    await find(true)
    expect(checkContents).toHaveBeenCalledWith({ again: true })
    expect(compare).toHaveBeenCalledTimes(2)
  })

  it.each(['cancelled', 'failed'] as const)('does not compare after it was %s', async (status) => {
    check = { scanId: 's1', status }
    await find()
    expect(compare).not.toHaveBeenCalled()
  })

  it('compares without reading anything if no file can have a copy', async () => {
    planReading.mockImplementationOnce(() => {
      scan = {
        scanId: 's1',
        files: unchecked.map((file) => ({ ...file, hashStatus: 'unique-size' })),
      }
    })
    await find()
    expect(checkContents).not.toHaveBeenCalled()
    expect(compare).toHaveBeenCalledOnce()
  })

  it('does not compare the files of another scan', async () => {
    checkContents.mockImplementationOnce(async () => {
      scan = { scanId: 's2', files: unchecked }
    })
    await find()
    expect(compare).not.toHaveBeenCalled()
  })

  it('does nothing without files', async () => {
    scan = { scanId: null, files: [] }
    await find()
    expect(checkContents).not.toHaveBeenCalled()
    expect(compare).not.toHaveBeenCalled()
  })
})

describe('createScanThenFind', () => {
  let progress: Pick<ScanProgress, 'scanId' | 'status'>
  const find = vi.fn(async () => {})
  const run = createScanThenFind({ getProgress: () => progress, find })
  const scanTo = (next: typeof progress) => async () => void (progress = next)

  beforeEach(() => {
    vi.clearAllMocks()
    progress = { scanId: 's1', status: 'completed' }
  })

  it('finds duplicates as soon as a scan has finished', async () => {
    await run(scanTo({ scanId: 's2', status: 'completed' }))
    expect(find).toHaveBeenCalledOnce()
  })

  it('does nothing if the folder picker was closed, even with results of an earlier scan', async () => {
    await run(async () => {})
    expect(find).not.toHaveBeenCalled()
  })

  it.each(['cancelled', 'failed'] as const)(
    'does not continue after a scan was %s',
    async (status) => {
      await run(scanTo({ scanId: 's2', status }))
      expect(find).not.toHaveBeenCalled()
    },
  )
})
