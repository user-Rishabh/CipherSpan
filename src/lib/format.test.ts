import { describe, expect, it } from 'vitest'

import { formatBytes, formatDuration } from '@/lib/format'

describe('format', () => {
  it.each([
    [0, '0 bytes'],
    [1, '1 byte'],
    [1023, '1,023 bytes'],
    [1536, '1.5 KB'],
    [1024 * 1024 - 1, '1 MB'],
    [5 * 1024 ** 3, '5 GB'],
  ])('formats %d bytes', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected)
  })

  it.each([
    [400, '0:00'],
    [65_000, '1:05'],
    [3_725_000, '1:02:05'],
  ])('formats %d ms', (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected)
  })
})
