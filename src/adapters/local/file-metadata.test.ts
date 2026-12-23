import { describe, expect, it } from 'vitest'

import { getExtension } from '@/adapters/local/file-metadata'

describe('getExtension', () => {
  it.each([
    ['report.pdf', 'pdf'],
    ['PHOTO.JPG', 'jpg'],
    ['archive.tar.gz', 'gz'],
    ['README', null],
    ['.gitignore', null],
    ['.config.json', 'json'],
    ['trailing.', null],
  ])('%s → %s', (name, expected) => {
    expect(getExtension(name)).toBe(expected)
  })
})
