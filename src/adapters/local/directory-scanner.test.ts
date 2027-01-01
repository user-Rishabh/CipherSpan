import { describe, expect, it } from 'vitest'

import { MAX_DEPTH, scanDirectory } from '@/adapters/local/directory-scanner'
import type { ScanEvent } from '@/core/scanner/scan-types'
import {
  createDirectoryHandle,
  directory,
  domError,
  file,
  MODIFIED_AT,
  type FakeDirectory,
  type FakeHandleOptions,
} from '@/test/fake-file-system'

async function scan(
  root: FakeDirectory,
  options: FakeHandleOptions = {},
  onEvent?: (event: ScanEvent, controller: AbortController) => void,
) {
  const controller = new AbortController()
  const events: ScanEvent[] = []
  const handle = createDirectoryHandle('root', root, options)
  for await (const event of scanDirectory(handle, { scanId: 's1', signal: controller.signal })) {
    events.push(event)
    onEvent?.(event, controller)
  }
  const files = events.flatMap((event) => (event.type === 'file' ? [event.file] : []))
  return {
    files,
    paths: files.map((node) => node.relativePath),
    issues: events.flatMap((event) => (event.type === 'issue' ? [event.issue] : [])),
    directories: events.flatMap((event) => (event.type === 'directory' ? [event.path] : [])),
  }
}

describe('scanDirectory', () => {
  it('collects metadata without reading contents', async () => {
    const { files } = await scan(
      directory({ 'Report.PDF': file({ size: 2048, mimeType: 'application/pdf' }) }),
    )
    expect(files).toEqual([
      {
        id: 's1:Report.PDF',
        scanId: 's1',
        sourceId: 'local',
        name: 'Report.PDF',
        relativePath: 'Report.PDF',
        extension: 'pdf',
        sizeBytes: 2048,
        mimeType: 'application/pdf',
        createdAt: null,
        modifiedAt: new Date(MODIFIED_AT).toISOString(),
        hashStatus: 'pending',
        hashes: null,
        hashFailure: null,
        origin: { kind: 'local', handle: expect.objectContaining({ name: 'Report.PDF' }) },
      },
    ])
  })

  it('walks nested folders and builds relative paths', async () => {
    const { paths, directories } = await scan(
      directory({
        'a.txt': file(),
        docs: directory({ 'a.txt': file(), old: directory({ 'b.txt': file() }) }),
        photos: directory({ 'c.jpg': file() }),
      }),
    )
    expect(paths).toEqual(['a.txt', 'docs/a.txt', 'docs/old/b.txt', 'photos/c.jpg'])
    expect(directories).toEqual(['root', 'docs', 'docs/old', 'photos'])
  })

  it('handles empty folders', async () => {
    expect((await scan(directory())).files).toEqual([])
    expect((await scan(directory({ empty: directory() }))).issues).toEqual([])
  })

  it('reports an unknown MIME type as null and keeps large sizes exact', async () => {
    const size = 6 * 1024 ** 4 + 1
    const { files } = await scan(directory({ 'disk.vhdx': file({ size }) }))
    expect(files[0]).toMatchObject({ sizeBytes: size, mimeType: null })
  })

  it('finds every file when a folder spans several metadata batches', async () => {
    const entries = Object.fromEntries(
      Array.from({ length: 101 }, (_, index) => [`${index}.txt`, file()]),
    )
    const { files } = await scan(directory(entries))
    expect(new Set(files.map((node) => node.id)).size).toBe(101)
  })

  it('records a failing file and continues', async () => {
    const { paths, issues } = await scan(
      directory({
        'locked.txt': file({ error: domError('NotReadableError') }),
        'gone.txt': file({ error: domError('NotFoundError') }),
        'ok.txt': file(),
      }),
    )
    expect(paths).toEqual(['ok.txt'])
    expect(issues).toEqual([
      { path: 'locked.txt', entry: 'file', reason: 'unreadable' },
      { path: 'gone.txt', entry: 'file', reason: 'not-found' },
    ])
  })

  it('records an inaccessible folder, keeps what it listed, and continues', async () => {
    const { paths, issues } = await scan(
      directory({
        private: directory({ 'seen.txt': file() }, domError('NotAllowedError')),
        public: directory({ 'ok.txt': file() }),
      }),
    )
    expect(paths).toEqual(['private/seen.txt', 'public/ok.txt'])
    expect(issues).toEqual([{ path: 'private', entry: 'directory', reason: 'permission-denied' }])
  })

  it('stops when permission for the whole folder is withdrawn', async () => {
    const root = directory({
      'a.txt': file({ error: domError('NotAllowedError') }),
      'b.txt': file({ error: domError('NotAllowedError') }),
    })
    await expect(scan(root, { permission: () => 'prompt' })).rejects.toThrow(/withdrawn/)
  })

  it('fails when the selected folder itself cannot be read', async () => {
    await expect(scan(directory({}, domError('NotFoundError')))).rejects.toThrow(/couldn't be read/)
  })

  it('skips entries that are neither files nor folders', async () => {
    const { paths, issues } = await scan(directory({ link: { type: 'unknown' }, 'a.txt': file() }))
    expect(paths).toEqual(['a.txt'])
    expect(issues).toEqual([{ path: 'link', entry: 'file', reason: 'unsupported-entry' }])
  })

  it('stops descending in an endless folder loop', async () => {
    const loop = directory({ 'a.txt': file() })
    loop.entries.self = loop
    const { files, issues } = await scan(loop)
    expect(files).toHaveLength(MAX_DEPTH + 1)
    expect(issues).toEqual([expect.objectContaining({ entry: 'directory', reason: 'too-deep' })])
  })

  it('processes a name listed twice only once', async () => {
    const handle = createDirectoryHandle('root', directory({ 'a.txt': file() }))
    const original = handle.values.bind(handle)
    handle.values = async function* () {
      yield* original()
      yield* original()
    } as typeof handle.values
    const paths: string[] = []
    const { signal } = new AbortController()
    for await (const event of scanDirectory(handle, { scanId: 's1', signal })) {
      if (event.type === 'file') paths.push(event.file.relativePath)
    }
    expect(paths).toEqual(['a.txt'])
  })

  it('stops traversing after an abort', async () => {
    const opened: string[] = []
    const firstEntries = Object.fromEntries(
      Array.from({ length: 48 }, (_, index) => [`a-${index}.txt`, file()]),
    )
    const { directories } = await scan(
      directory({
        first: directory(firstEntries),
        second: directory({ 'b.txt': file() }),
      }),
      { onGetFile: (name) => opened.push(name) },
      (event, controller) => {
        if (event.type === 'file') controller.abort()
      },
    )
    expect(directories).toEqual(['root', 'first'])
    expect(opened.some((name) => name.startsWith('a-'))).toBe(true)
    expect(opened).not.toContain('b.txt')
  })
})
