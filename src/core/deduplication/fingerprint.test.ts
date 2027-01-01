import { describe, expect, it } from 'vitest'

import { getFingerprint, getGroupChecks, isMd5 } from '@/core/deduplication/fingerprint'
import type { StagingFile, StagingGroup } from '@/types'

const SHA_A = 'a'.repeat(64)
const SHA_B = 'b'.repeat(64)
const MD5_A = '1'.repeat(32)

function file(
  id: string,
  sourceKind: StagingFile['sourceKind'],
  hashes: { sha256: string; md5: string },
  sizeBytes = 100,
): StagingFile {
  return {
    id,
    name: `${id}.bin`,
    relativePath: `Folder/${id}.bin`,
    sourceId: sourceKind === 'local' ? 'local' : 'google-drive',
    sourceKind,
    sizeBytes,
    modifiedAt: '2026-01-01T00:00:00.000Z',
    hashes,
  }
}

function group(
  files: readonly StagingFile[],
  overrides: Partial<Pick<StagingGroup, 'sha256' | 'fingerprint' | 'sizeBytes'>> = {},
): Pick<StagingGroup, 'sha256' | 'fingerprint' | 'files' | 'sizeBytes'> {
  return {
    sha256: SHA_A,
    sizeBytes: 100,
    files,
    ...overrides,
  }
}

describe('isMd5', () => {
  it.each([
    [MD5_A, true],
    ['0123456789abcdef0123456789abcdef', true],
    ['0123456789ABCDEF0123456789ABCDEF', false],
    ['1'.repeat(31), false],
    ['1'.repeat(33), false],
    ['g'.repeat(32), false],
    ['', false],
  ])('validates %s -> %s', (value, expected) => {
    expect(isMd5(value)).toBe(expected)
  })
})

describe('getFingerprint', () => {
  it('defaults to sha256 when no explicit fingerprint is set', () => {
    expect(getFingerprint({ sha256: SHA_A })).toEqual({ algorithm: 'sha256', value: SHA_A })
  })

  it('returns the explicit fingerprint when present', () => {
    expect(
      getFingerprint({ sha256: '', fingerprint: { algorithm: 'md5', value: MD5_A } }),
    ).toEqual({ algorithm: 'md5', value: MD5_A })
  })
})

describe('getGroupChecks', () => {
  it('accepts a local SHA-256 group when all files match size and SHA-256', () => {
    const checks = getGroupChecks(
      group([
        file('l1', 'local', { sha256: SHA_A, md5: MD5_A }),
        file('l2', 'local', { sha256: SHA_A, md5: MD5_A }),
      ]),
    )
    expect(checks).toEqual({ hasValidHashes: true, isIdentical: true })
  })

  it('rejects a local-only group matched by MD5', () => {
    const checks = getGroupChecks(
      group(
        [
          file('l1', 'local', { sha256: SHA_A, md5: MD5_A }),
          file('l2', 'local', { sha256: SHA_A, md5: MD5_A }),
        ],
        { sha256: '', fingerprint: { algorithm: 'md5', value: MD5_A } },
      ),
    )
    expect(checks).toEqual({ hasValidHashes: false, isIdentical: true })
  })

  it('accepts an MD5 group when a Drive file lacks SHA-256 and local files still have SHA-256', () => {
    const checks = getGroupChecks(
      group(
        [
          file('l1', 'local', { sha256: SHA_A, md5: MD5_A }),
          file('d1', 'google-drive', { sha256: '', md5: MD5_A }),
        ],
        { sha256: '', fingerprint: { algorithm: 'md5', value: MD5_A } },
      ),
    )
    expect(checks).toEqual({ hasValidHashes: true, isIdentical: true })
  })

  it('rejects an MD5 group when files have contradictory SHA-256 hashes', () => {
    const checks = getGroupChecks(
      group(
        [
          file('l1', 'local', { sha256: SHA_A, md5: MD5_A }),
          file('d1', 'google-drive', { sha256: '', md5: MD5_A }),
          file('d2', 'google-drive', { sha256: SHA_B, md5: MD5_A }),
        ],
        { sha256: '', fingerprint: { algorithm: 'md5', value: MD5_A } },
      ),
    )
    expect(checks).toEqual({ hasValidHashes: true, isIdentical: false })
  })

  it('marks isIdentical false when any file has a different size', () => {
    const checks = getGroupChecks(
      group([
        file('l1', 'local', { sha256: SHA_A, md5: MD5_A }, 100),
        file('l2', 'local', { sha256: SHA_A, md5: MD5_A }, 101),
      ]),
    )
    expect(checks).toEqual({ hasValidHashes: true, isIdentical: false })
  })
})
