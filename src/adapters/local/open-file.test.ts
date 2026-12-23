import { describe, expect, it } from 'vitest'

import { openLocalFile } from '@/adapters/local/open-file'
import { HashSessionError } from '@/core/hashing/hash-types'
import type { FileNode } from '@/types'

function nodeWith(error: DOMException, permission: PermissionState): FileNode {
  const handle = {
    getFile: () => Promise.reject(error),
    queryPermission: async () => permission,
  }
  return { name: 'a', origin: { kind: 'local', handle } } as unknown as FileNode
}

describe('openLocalFile', () => {
  const denied = new DOMException('', 'NotAllowedError')

  it('ends the session only when site permission was withdrawn', async () => {
    await expect(openLocalFile(nodeWith(denied, 'prompt'))).rejects.toBeInstanceOf(HashSessionError)
    await expect(openLocalFile(nodeWith(denied, 'granted'))).rejects.toBe(denied)
  })

  it('passes other errors on for the single file', async () => {
    const missing = new DOMException('', 'NotFoundError')
    await expect(openLocalFile(nodeWith(missing, 'granted'))).rejects.toBe(missing)
  })
})
