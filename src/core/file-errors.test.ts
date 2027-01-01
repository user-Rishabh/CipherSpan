import { describe, expect, it } from 'vitest'

import { classifyFileError } from '@/core/file-errors'
import { getExtension } from '@/core/file-names'

describe('classifyFileError', () => {
  it('classifies permission errors from Error and DOMException', () => {
    expect(classifyFileError(new DOMException('denied', 'NotAllowedError'))).toBe(
      'permission-denied',
    )
    expect(classifyFileError(new DOMException('blocked', 'SecurityError'))).toBe(
      'permission-denied',
    )
    expect(classifyFileError(Object.assign(new Error('denied'), { name: 'NotAllowedError' }))).toBe(
      'permission-denied',
    )
  })

  it('classifies missing files as not-found', () => {
    expect(classifyFileError(new DOMException('missing', 'NotFoundError'))).toBe('not-found')
  })

  it('falls back to unreadable for unknown errors and non-error values', () => {
    expect(classifyFileError(new DOMException('aborted', 'AbortError'))).toBe('unreadable')
    expect(classifyFileError(new Error('io failure'))).toBe('unreadable')
    expect(classifyFileError({ name: 'NotFoundError' })).toBe('unreadable')
    expect(classifyFileError(null)).toBe('unreadable')
    expect(classifyFileError('boom')).toBe('unreadable')
  })
})

describe('getExtension', () => {
  it.each([
    ['photo.JPG', 'jpg'],
    ['archive.tar.gz', 'gz'],
    ['.gitignore', null],
    ['trailing.', null],
    ['README', null],
    ['', null],
  ])('%s -> %s', (name, expected) => {
    expect(getExtension(name)).toBe(expected)
  })
})
