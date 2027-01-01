import { createHash } from 'node:crypto'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createLocalCleanupAccess } from '@/adapters/local/local-cleanup-access'
import { deleteSingleVerifiedFile } from '@/core/cleanup/manual-delete'
import { FakeDisk, stubFileHandleApi } from '@/test/fake-disk'
import { hashedFiles } from '@/test/staging-fixtures'

function hashOf(content: string) {
  return {
    md5: createHash('md5').update(content).digest('hex'),
    sha256: createHash('sha256').update(content).digest('hex'),
  }
}

describe('deleteSingleVerifiedFile', () => {
  beforeEach(() => {
    stubFileHandleApi(['move', 'remove'])
  })

  it('deletes the chosen file after verifying identity and SHA-256 while keeping the other', async () => {
    const contents = {
      'Photos/a.png': 'image-a-bytes',
      'Photos/a.jpg': 'image-b-bytes',
    }
    const disk = new FakeDisk(contents)
    const [fileA, fileB] = disk.attach(hashedFiles(contents))
    if (!fileA || !fileB) throw new Error('Missing test files')

    const result = await deleteSingleVerifiedFile({
      file: fileB,
      other: fileA,
      access: createLocalCleanupAccess(disk.root()),
      hashFile: async (f) => hashOf(await f.text()),
    })

    expect(result).toEqual({ status: 'deleted', fileId: fileB.id })
    expect(disk.files.has('Photos/a.jpg')).toBe(false)
    expect(disk.files.has('Photos/a.png')).toBe(true)
  })

  it('rejects deletion if the file contents changed since scanning', async () => {
    const contents = {
      'Photos/a.png': 'image-a-bytes',
      'Photos/a.jpg': 'image-b-bytes',
    }
    const disk = new FakeDisk(contents)
    const [fileA, fileB] = disk.attach(hashedFiles(contents))
    if (!fileA || !fileB) throw new Error('Missing test files')

    disk.write('Photos/a.jpg', 'EDITED-BYTES!')

    const result = await deleteSingleVerifiedFile({
      file: fileB,
      other: fileA,
      access: createLocalCleanupAccess(disk.root()),
      hashFile: async (f) => hashOf(await f.text()),
    })

    expect(result).toEqual({ status: 'rejected', reason: 'changed' })
    expect(disk.files.has('Photos/a.jpg')).toBe(true)
  })

  it('refuses to delete if the two files refer to the same entry', async () => {
    const contents = { 'Photos/a.png': 'image-a-bytes' }
    const disk = new FakeDisk(contents)
    const [fileA] = disk.attach(hashedFiles(contents))
    if (!fileA) throw new Error('Missing test file')

    const result = await deleteSingleVerifiedFile({
      file: fileA,
      other: fileA,
      access: createLocalCleanupAccess(disk.root()),
      hashFile: vi.fn(),
    })

    expect(result).toEqual({ status: 'rejected', reason: 'same-file' })
    expect(disk.files.has('Photos/a.png')).toBe(true)
  })
})
