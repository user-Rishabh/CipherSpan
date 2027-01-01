import { describe, expect, it, vi } from 'vitest'

import type { FileHasher } from '@/core/cleanup/cleanup-manager'
import {
  createLocalMasterVerifier,
  type LocalMasterCheck,
  type LocalMasterFiles,
} from '@/core/drive-cleanup/local-master-verifier'
import type { FileNode } from '@/types'

const SHA_A = 'a'.repeat(64)
const SHA_B = 'b'.repeat(64)
const MD5_A = '1'.repeat(32)

function localNode(overrides: Partial<FileNode> = {}): FileNode {
  return {
    id: 'local-1',
    scanId: 'scan-1',
    sourceId: 'local',
    name: 'master.jpg',
    relativePath: 'Photos/master.jpg',
    extension: 'jpg',
    sizeBytes: 10,
    mimeType: 'image/jpeg',
    createdAt: null,
    modifiedAt: '2026-01-01T00:00:00.000Z',
    hashStatus: 'hashed',
    hashes: { sha256: SHA_A, md5: MD5_A },
    hashFailure: null,
    origin: { kind: 'local', handle: {} as FileSystemFileHandle },
    ...overrides,
  }
}

function check(file: FileNode, overrides: Partial<LocalMasterCheck> = {}): LocalMasterCheck {
  return {
    file,
    sizeBytes: 10,
    fingerprint: { algorithm: 'sha256', value: SHA_A },
    ...overrides,
  }
}

function makeFile(content = '0123456789', lastModified = 1_000): File {
  return new File([content], 'master.jpg', { lastModified })
}

describe('createLocalMasterVerifier', () => {
  it('returns master-unreadable when local access is missing or file is not local', async () => {
    const noAccess = createLocalMasterVerifier(null, () => ({
      hash: vi.fn(),
      close: vi.fn(),
    }))
    await expect(
      noAccess.verify(check(localNode()), new AbortController().signal),
    ).resolves.toBe('master-unreadable')

    const access: LocalMasterFiles = {
      isInScannedPlace: vi.fn().mockResolvedValue(true),
      open: vi.fn(),
    }
    const verifier = createLocalMasterVerifier(access, () => ({
      hash: vi.fn(),
      close: vi.fn(),
    }))
    const driveNode = localNode({
      origin: {
        kind: 'google-drive',
        driveFileId: 'd1',
        webViewLink: null,
        thumbnailLink: null,
        parentIds: [],
        checksums: { md5: MD5_A, sha256: SHA_A },
        support: 'comparable',
        ownedByMe: true,
      },
    })
    await expect(
      verifier.verify(check(driveNode), new AbortController().signal),
    ).resolves.toBe('master-unreadable')
  })

  it('returns master-not-found when moved outside scanned folder or missing on disk', async () => {
    const access: LocalMasterFiles = {
      isInScannedPlace: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      open: vi.fn().mockRejectedValue(new DOMException('gone', 'NotFoundError')),
    }
    const verifier = createLocalMasterVerifier(access, () => ({
      hash: vi.fn(),
      close: vi.fn(),
    }))
    await expect(verifier.verify(check(localNode()), new AbortController().signal)).resolves.toBe(
      'master-not-found',
    )
    await expect(verifier.verify(check(localNode()), new AbortController().signal)).resolves.toBe(
      'master-not-found',
    )
  })

  it('rejects size changes and SHA-256 mismatches even when MD5 matches', async () => {
    const diskFile = makeFile('0123456789', 1_000)
    const access: LocalMasterFiles = {
      isInScannedPlace: vi.fn().mockResolvedValue(true),
      open: vi.fn().mockResolvedValue(diskFile),
    }
    const hash = vi.fn().mockResolvedValue({ md5: MD5_A, sha256: SHA_B })
    const verifier = createLocalMasterVerifier(access, () => ({ hash, close: vi.fn() }))

    await expect(
      verifier.verify(check(localNode(), { sizeBytes: 999 }), new AbortController().signal),
    ).resolves.toBe('master-changed')
    expect(hash).not.toHaveBeenCalled()

    await expect(
      verifier.verify(
        check(localNode(), { fingerprint: { algorithm: 'md5', value: MD5_A } }),
        new AbortController().signal,
      ),
    ).resolves.toBe('master-changed')
  })

  it('caches verified metadata for confirm and detects subsequent modification', async () => {
    let current = makeFile('0123456789', 1_000)
    const access: LocalMasterFiles = {
      isInScannedPlace: vi.fn().mockResolvedValue(true),
      open: vi.fn(async () => current),
    }
    const close = vi.fn()
    const hash = vi.fn().mockResolvedValue({ md5: MD5_A, sha256: SHA_A })
    const verifier = createLocalMasterVerifier(access, () => ({ hash, close }))

    const item = check(localNode())
    await expect(verifier.verify(item, new AbortController().signal)).resolves.toBeNull()
    await expect(verifier.verify(item, new AbortController().signal)).resolves.toBeNull()
    expect(hash).toHaveBeenCalledTimes(1)

    await expect(verifier.confirm(item)).resolves.toBeNull()

    current = makeFile('0123456789', 2_000)
    await expect(verifier.confirm(item)).resolves.toBe('master-changed')

    verifier.close()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('throws when aborted during hashing and returns master-unreadable on hash failure', async () => {
    const access: LocalMasterFiles = {
      isInScannedPlace: vi.fn().mockResolvedValue(true),
      open: vi.fn().mockResolvedValue(makeFile()),
    }
    const controller = new AbortController()
    const hasher: FileHasher = {
      hash: vi.fn(
        () =>
          new Promise<never>(() => {
            controller.abort()
          }),
      ),
      close: vi.fn(),
    }
    const verifier = createLocalMasterVerifier(access, () => hasher)
    await expect(verifier.verify(check(localNode()), controller.signal)).rejects.toThrow()

    const failingHasher: FileHasher = {
      hash: vi.fn().mockRejectedValue(new Error('worker died')),
      close: vi.fn(),
    }
    const verifier2 = createLocalMasterVerifier(access, () => failingHasher)
    await expect(verifier2.verify(check(localNode()), new AbortController().signal)).resolves.toBe(
      'master-unreadable',
    )
  })
})
