import { createHash, randomBytes } from 'node:crypto'

import { beforeAll, describe, expect, it, vi } from 'vitest'

import {
  createHashers,
  DEFAULT_CHUNK_SIZE,
  getDefaultConcurrency,
  getDeviceReadingProfile,
  hashBlob,
  MOBILE_CHUNK_SIZE,
  type Hashers,
} from '@/core/hashing/hash-utils'

let hashers: Hashers

beforeAll(async () => {
  hashers = await createHashers()
})

/** Whole-content hashes from an implementation unrelated to hash-wasm. */
function reference(data: Uint8Array) {
  return {
    md5: createHash('md5').update(data).digest('hex'),
    sha256: createHash('sha256').update(data).digest('hex'),
  }
}

describe('hashBlob', () => {
  // MD5: RFC 1321, appendix A.5. SHA-256: FIPS 180-4 examples and NIST CAVP.
  it.each([
    [
      '',
      'd41d8cd98f00b204e9800998ecf8427e',
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    ],
    [
      'abc',
      '900150983cd24fb0d6963f7d28e17f72',
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    ],
  ])('matches the published vectors for "%s"', async (text, md5, sha256) => {
    expect(await hashBlob(new Blob([text]), hashers, DEFAULT_CHUNK_SIZE)).toEqual({ md5, sha256 })
  })

  it('matches the published SHA-256 vector for one million "a"s, in chunks', async () => {
    const { md5, sha256 } = await hashBlob(new Blob(['a'.repeat(1_000_000)]), hashers, 65_537)
    expect(sha256).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0')
    expect(md5).toBe('7707d6ae4e027c70eea2a935c2296f21')
  })

  it.each([1, 7, 63, 64, 65, 999, 1000, 1001, 5000])(
    'gives the whole-content hash with a chunk size of %i',
    async (chunkSize) => {
      const data = randomBytes(1000)
      expect(await hashBlob(new Blob([data]), hashers, chunkSize)).toEqual(reference(data))
    },
  )

  it.each([-1, 0, 1])('is correct at the default chunk boundary %i', async (offset) => {
    const data = randomBytes(DEFAULT_CHUNK_SIZE * 2 + offset)
    expect(await hashBlob(new Blob([data]), hashers, DEFAULT_CHUNK_SIZE)).toEqual(reference(data))
  })

  it('depends on content, not on the name or type', async () => {
    const first = new File(['same'], 'a.txt', { type: 'text/plain' })
    const second = new File(['same'], 'b.jpg', { type: 'image/jpeg' })
    const other = new File(['Same'], 'a.txt', { type: 'text/plain' })
    const hash = await hashBlob(first, hashers, 3)
    expect(await hashBlob(first, hashers, 3)).toEqual(hash)
    expect(await hashBlob(second, hashers, 3)).toEqual(hash)
    const different = await hashBlob(other, hashers, 3)
    expect(different.md5).not.toBe(hash.md5)
    expect(different.sha256).not.toBe(hash.sha256)
  })

  it('reads one chunk at a time and never the whole file', async () => {
    const blob = new Blob([randomBytes(250)])
    const whole = vi.spyOn(blob, 'arrayBuffer')
    const slice = vi.spyOn(blob, 'slice')
    const progress: number[] = []
    await hashBlob(blob, hashers, 100, (bytes) => progress.push(bytes))
    expect(whole).not.toHaveBeenCalled()
    expect(slice.mock.calls).toEqual([
      [0, 100],
      [100, 200],
      [200, 250],
    ])
    expect(progress).toEqual([100, 200, 250])
  })

  it('rejects when a chunk comes back short', async () => {
    const blob = new Blob([randomBytes(200)])
    vi.spyOn(blob, 'slice').mockReturnValue(new Blob(['short']))
    await expect(hashBlob(blob, hashers, 100)).rejects.toThrow(/ended before/)
  })

  it('is unaffected by an earlier file that failed part-way', async () => {
    const broken = new Blob([randomBytes(200)])
    const slice = broken.slice.bind(broken)
    vi.spyOn(broken, 'slice').mockImplementation((start, end) => {
      if (start) throw new DOMException('', 'NotReadableError')
      return slice(start, end)
    })
    await expect(hashBlob(broken, hashers, 100)).rejects.toThrow()
    const data = randomBytes(150)
    expect(await hashBlob(new Blob([data]), hashers, 100)).toEqual(reference(data))
  })

  it.each([0, -1, 1.5, Number.NaN])('refuses a chunk size of %d', async (chunkSize) => {
    await expect(hashBlob(new Blob(['a']), hashers, chunkSize)).rejects.toThrow(RangeError)
  })
})

describe('getDefaultConcurrency', () => {
  it.each([
    [undefined, 1],
    [1, 1],
    [2, 1],
    [4, 3],
    [32, 4],
  ])('uses the right number of workers for %s cores', (cores, expected) => {
    expect(getDefaultConcurrency(cores)).toBe(expected)
  })
})

describe('getDeviceReadingProfile', () => {
  it('caps workers, chunk size, and metadata batching on Android Chrome', () => {
    expect(
      getDeviceReadingProfile(8, {
        userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/126.0',
        deviceMemory: 8,
      }),
    ).toEqual({
      concurrency: 2,
      chunkSize: MOBILE_CHUNK_SIZE,
      metadataBatchSize: 16,
    })
  })

  it('uses desktop profile on high-RAM desktop browsers', () => {
    expect(
      getDeviceReadingProfile(8, {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0',
        deviceMemory: 16,
      }),
    ).toEqual({
      concurrency: 4,
      chunkSize: DEFAULT_CHUNK_SIZE,
      metadataBatchSize: 48,
    })
  })
})
