import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createFindDuplicates } from '@/lib/find-duplicates'
import { hashedFiles } from '@/test/staging-fixtures'
import type { FileNode, HashingProgress } from '@/types'

const checked = hashedFiles({ a: 'x', b: 'x' }, 's1')
const unchecked: readonly FileNode[] = checked.map((file) => ({
  ...file,
  hashStatus: 'pending',
  hashes: null,
}))

describe('createFindDuplicates', () => {
  let scan: { scanId: string | null; files: readonly FileNode[] }
  let check: Pick<HashingProgress, 'scanId' | 'status'>
  const compare = vi.fn()
  const checkContents = vi.fn(async (options: { again: boolean }) => void options)
  const find = createFindDuplicates({
    getScan: () => scan,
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
