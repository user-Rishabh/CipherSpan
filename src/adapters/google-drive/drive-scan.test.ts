import { afterEach, describe, expect, it, vi } from 'vitest'

import { DriveClient } from '@/adapters/google-drive/drive-client'
import { readDriveEntry } from '@/adapters/google-drive/drive-metadata'
import { createDriveSource, loadAccount } from '@/adapters/google-drive/drive-source'
import { GoogleAuth } from '@/adapters/google-drive/google-auth'
import { isEligible } from '@/core/deduplication/duplicate-matcher'
import { DriveScanManager } from '@/core/drive/drive-scan-manager'
import { describeFileType, getLocation } from '@/lib/file-list'
import {
  apiError,
  createFakeDrive,
  createFakeIdentity,
  driveFile,
  driveFolder,
  json,
} from '@/test/fake-google'
import type { FileNode } from '@/types'

/** The complete chain, with only Google itself replaced. */
async function setup(pages: readonly (readonly unknown[])[]) {
  const drive = createFakeDrive(pages)
  const auth = new GoogleAuth({
    clientId: 'id',
    loadIdentity: createFakeIdentity().load,
    loadAccount: async () => ({ id: '1001', email: 'a@example.com' }),
  })
  await auth.connect()
  const manager = new DriveScanManager(createDriveSource(new DriveClient(auth, drive.fetcher)))
  const names = () => manager.getState().files.map((file) => file.name)
  return { drive, auth, manager, names, progress: () => manager.getState().progress }
}

function readFile(raw: unknown) {
  const entry = readDriveEntry(raw)
  if (entry.type !== 'file') throw new Error(`Expected a file, got ${entry.type}`)
  return entry.file
}

function originOf(file: FileNode | undefined) {
  if (file?.origin.kind !== 'google-drive') throw new Error('Not a Drive file')
  return file.origin
}

afterEach(() => {
  vi.useRealTimers()
})

describe('account', () => {
  it('is identified by the ID from Google, not by the email address', async () => {
    const { drive, auth } = await setup([[]])
    const client = new DriveClient(auth, drive.fetcher)
    expect(await loadAccount(client)).toEqual({ id: '1001', email: 'a@example.com' })
    expect(drive.requests.at(-1)?.url.searchParams.get('fields')).toBe(
      'user(permissionId,emailAddress)',
    )
    drive.intercept(() => json({ user: { emailAddress: 'a@example.com' } }))
    expect(await loadAccount(client)).toBeNull()
  })
})

describe('metadata', () => {
  it('takes pictures from Google only', () => {
    const read = (thumbnailLink: unknown) => {
      const entry = readDriveEntry(driveFile('f1', { thumbnailLink }))
      return entry.type === 'file' ? entry.file.thumbnailLink : undefined
    }
    const link = 'https://lh3.googleusercontent.com/drive-storage/abc=s220'
    expect(read(link)).toBe(link)
    for (const other of [
      undefined,
      'https://example.com/a.png',
      'https://googleusercontent.com.example.com/a.png',
      'http://lh3.googleusercontent.com/a',
      'javascript:alert(1)',
    ]) {
      expect(read(other)).toBeNull()
    }
  })

  it('reads everything about a binary file without its content', async () => {
    const { manager, drive } = await setup([[driveFile('f1')]])
    await manager.start()
    expect(manager.getState().files).toEqual([
      {
        id: expect.stringMatching(/:f1$/),
        scanId: manager.getState().progress.scanId,
        sourceId: 'google-drive',
        name: 'f1.pdf',
        relativePath: 'My Drive/f1.pdf',
        extension: 'pdf',
        sizeBytes: 1024,
        mimeType: 'application/pdf',
        createdAt: '2026-01-01T08:00:00.000Z',
        modifiedAt: '2026-02-01T08:00:00.000Z',
        hashStatus: 'hashed',
        hashes: { md5: 'a'.repeat(32), sha256: 'b'.repeat(64) },
        hashFailure: null,
        origin: {
          kind: 'google-drive',
          driveFileId: 'f1',
          webViewLink: 'https://drive.google.com/file/d/f1/view',
          thumbnailLink: null,
          parentIds: ['ROOT'],
          checksums: { md5: 'a'.repeat(32), sha256: 'b'.repeat(64) },
          support: 'comparable',
          ownedByMe: true,
        },
      },
    ])
    // Neither a download nor an export was requested.
    for (const { url } of drive.requests) {
      expect(url.pathname).toMatch(/\/drive\/v3\/(files|files\/root)$/)
      expect(url.searchParams.has('alt')).toBe(false)
    }
  })

  it.each([
    ['no SHA-256', { sha256Checksum: undefined }, { md5: 'a'.repeat(32), sha256: null }],
    ['no MD5', { md5Checksum: undefined }, { md5: null, sha256: 'b'.repeat(64) }],
    ['a damaged SHA-256', { sha256Checksum: 'abc' }, { md5: 'a'.repeat(32), sha256: null }],
  ])('keeps a file with %s comparable by its other checksum', async (_, changes, checksums) => {
    const { manager, progress } = await setup([[driveFile('f1', changes)]])
    await manager.start()
    const [file] = manager.getState().files
    expect(originOf(file)).toMatchObject({ support: 'comparable', checksums })
    // Local detection needs both hashes, so it must not pick up such a file.
    expect(file && isEligible(file)).toBe(false)
    expect(progress().filesByClass).toMatchObject({ comparable: 1, 'no-checksum': 0 })
  })

  it('does not offer a file without checksums for comparison', async () => {
    const { manager, progress } = await setup([
      [driveFile('f1', { md5Checksum: null, sha256Checksum: null })],
    ])
    await manager.start()
    expect(originOf(manager.getState().files[0]).support).toBe('no-checksum')
    expect(progress().filesByClass).toMatchObject({ comparable: 0, 'no-checksum': 1 })
  })

  it.each([
    ['document', 'google-workspace', 'Google Docs'],
    ['spreadsheet', 'google-workspace', 'Google Sheets'],
    ['presentation', 'google-workspace', 'Google Slides'],
    ['form', 'google-workspace', 'Google file'],
    ['shortcut', 'unsupported-type', 'Shortcut'],
    ['drive-sdk.123', 'unsupported-type', 'Google file'],
  ])('never offers a Google %s for comparison', async (type, support, label) => {
    const mimeType = `application/vnd.google-apps.${type}`
    // Even complete checksums must not make such a file comparable.
    const { manager, drive } = await setup([[driveFile('g1', { name: 'Plan', mimeType })]])
    await manager.start()
    const [file] = manager.getState().files
    expect(originOf(file).support).toBe(support)
    expect(file && describeFileType(file)).toBe(label)
    expect(file && isEligible(file)).toBe(false)
    expect(drive.requests.some(({ url }) => url.pathname.includes('export'))).toBe(false)
  })

  it('counts every file in exactly one class', async () => {
    const { manager, progress } = await setup([
      [
        driveFile('a'),
        driveFile('b'),
        driveFile('doc', { mimeType: 'application/vnd.google-apps.document' }),
        driveFile('bare', { md5Checksum: undefined, sha256Checksum: undefined }),
        driveFile('link', { mimeType: 'application/vnd.google-apps.shortcut' }),
        driveFolder('folder', 'Folder', 'ROOT'),
        driveFile('gone', { trashed: true }),
      ],
    ])
    await manager.start()
    expect(progress()).toMatchObject({
      filesDiscovered: 5,
      filesByClass: {
        comparable: 2,
        'google-workspace': 1,
        'no-checksum': 1,
        'unsupported-type': 1,
      },
    })
  })

  it('keeps each checksum with its algorithm and never swaps them', () => {
    const swapped = readFile(
      driveFile('a', { md5Checksum: 'b'.repeat(64), sha256Checksum: 'a'.repeat(32) }),
    )
    expect(swapped).toMatchObject({
      checksums: { md5: null, sha256: null },
      support: 'no-checksum',
    })
  })

  it('needs a real size', () => {
    const comparable = [driveFile('a'), driveFile('empty', { size: '0' })]
    const others = [
      driveFile('b', { size: undefined }),
      driveFile('c', { size: '-5' }),
      driveFile('d', { size: '1.5' }),
      driveFile('e', { size: '99999999999999999999' }),
    ]
    for (const raw of comparable) expect(readFile(raw).support).toBe('comparable')
    for (const raw of others) expect(readFile(raw)).toMatchObject({ support: 'no-checksum' })
  })

  it('accepts only links to Google', () => {
    const link = (webViewLink: unknown) => readFile(driveFile('a', { webViewLink })).webViewLink
    expect(link('https://docs.google.com/document/d/1/edit')).toMatch(/^https:/)
    for (const bad of [
      'javascript:alert(1)',
      'http://drive.google.com/x',
      'https://google.com.evil.example/x',
      'https://evilgoogle.com/x',
      'text',
      7,
    ]) {
      expect(link(bad)).toBeNull()
    }
  })

  it.each([null, 'text', 5, {}, { id: 'x' }, { name: 'x' }, { id: '', name: 'x' }])(
    'does not trip over the entry %j',
    (raw) => {
      expect(readDriveEntry(raw)).toEqual({ type: 'invalid' })
    },
  )

  it('keeps unusual dates out', () => {
    expect(readFile(driveFile('a', { modifiedTime: 'yesterday' })).modifiedAt).toBeNull()
  })
})

describe('listing', () => {
  it('follows all pages and asks for no more than it needs', async () => {
    const { manager, drive, names, progress } = await setup([
      [driveFile('a'), driveFile('b')],
      [],
      [driveFile('c')],
    ])
    await manager.start()
    expect(names()).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
    expect(progress()).toMatchObject({ status: 'completed', pagesRead: 3, failedRequests: 0 })

    const lists = drive.requests.filter(({ url }) => url.pathname.endsWith('/files'))
    expect(lists.map(({ url }) => url.searchParams.get('pageToken'))).toEqual([
      null,
      'page-1',
      'page-2',
    ])
    expect(lists[0]?.url.searchParams.get('q')).toBe('trashed = false')
    expect(lists[0]?.url.searchParams.get('fields')).not.toMatch(/permissions|owners|email/)
  })

  it('leaves out trashed files, even if Google lists one', async () => {
    const { manager, names, progress } = await setup([
      [driveFile('a'), driveFile('gone', { trashed: true })],
    ])
    await manager.start()
    expect(names()).toEqual(['a.pdf'])
    expect(progress()).toMatchObject({ filesDiscovered: 1, failedRequests: 0 })
  })

  it('counts entries without usable details', async () => {
    const { manager, progress } = await setup([[driveFile('a'), { id: 'broken' }]])
    await manager.start()
    expect(progress()).toMatchObject({
      filesDiscovered: 1,
      failedRequests: 0,
      unreadableEntries: 1,
    })
  })

  it('counts a file once when it moves between pages', async () => {
    const { manager, names } = await setup([
      [driveFile('a', { name: 'old.pdf' })],
      [driveFile('a', { name: 'new.pdf' })],
    ])
    await manager.start()
    expect(names()).toEqual(['new.pdf'])
  })

  it('stops when the page token repeats', async () => {
    const { manager, drive } = await setup([[]])
    drive.intercept((url) =>
      url.pathname.endsWith('/files') ? json({ files: [], nextPageToken: 'same' }) : null,
    )
    await manager.start()
    expect(manager.getState()).toMatchObject({
      progress: { status: 'failed' },
      failure: 'unexpected',
    })
  })

  it('does not take a broken answer for an empty Drive', async () => {
    const { manager, drive } = await setup([[]])
    drive.intercept((url) => (url.pathname.endsWith('/files') ? json({}) : null))
    await manager.start()
    expect(manager.getState().failure).toBe('unexpected')
  })

  it('handles 100,000 files', async () => {
    const pages = Array.from({ length: 100 }, (_, page) =>
      Array.from({ length: 1000 }, (_, index) =>
        driveFile(`${page}-${index}`, { parents: [`folder-${index % 50}`] }),
      ),
    )
    pages.push(
      Array.from({ length: 50 }, (_, index) =>
        driveFolder(`folder-${index}`, `Folder ${index}`, 'ROOT'),
      ) as never,
    )
    const { manager, progress } = await setup(pages)
    await manager.start()
    expect(progress()).toMatchObject({
      filesDiscovered: 100_000,
      filesByClass: { comparable: 100_000 },
    })
    expect(manager.getState().files[1]?.relativePath).toBe('My Drive/Folder 1/0-1.pdf')
  }, 15_000)
})

describe('folders', () => {
  it('builds paths whatever the order of the listing', async () => {
    const { manager } = await setup([
      [driveFile('a', { parents: ['inner'] }), driveFile('b', { parents: undefined })],
      [driveFolder('inner', '2026', 'outer'), driveFile('c', { parents: ['theirs'] })],
      [driveFolder('outer', 'Photos', 'ROOT'), driveFolder('theirs', 'Team')],
      [driveFile('d', { parents: ['unlisted'] })],
    ])
    await manager.start()
    expect(manager.getState().files.map(getLocation)).toEqual([
      'My Drive/Photos/2026',
      'Shared with me',
      'Shared with me/Team',
      'Shared with me',
    ])
  })

  it('survives folders that contain each other', async () => {
    const { manager } = await setup([
      [driveFolder('x', 'X', 'y'), driveFolder('y', 'Y', 'x'), driveFile('a', { parents: ['x'] })],
    ])
    await manager.start()
    expect(manager.getState().files[0]?.relativePath).toContain('X/a.pdf')
  })

  it('goes on without the name of the root folder', async () => {
    const { manager, drive, progress } = await setup([
      [driveFolder('p', 'Photos', 'ROOT'), driveFile('a', { parents: ['p'] })],
    ])
    drive.intercept((url) => (url.pathname.endsWith('/root') ? apiError(404, 'notFound') : null))
    await manager.start()
    expect(progress()).toMatchObject({ status: 'completed', failedRequests: 1 })
    expect(manager.getState().files[0]?.relativePath).toBe('Photos/a.pdf')
  })
})

describe('interruptions', () => {
  it('keeps the files found before the sign-in expired', async () => {
    const { manager, drive, auth, names } = await setup([[driveFile('a')], [driveFile('b')]])
    drive.intercept((url) =>
      url.searchParams.get('pageToken') === 'page-1' ? apiError(401, 'authError') : null,
    )
    await manager.start()
    expect(manager.getState()).toMatchObject({
      progress: { status: 'failed', failedRequests: 1 },
      failure: 'sign-in-expired',
    })
    expect(names()).toEqual(['a.pdf'])
    expect(auth.getState().status).toBe('expired')
  })

  it('shows that it is waiting, then finishes', async () => {
    const { manager, drive, progress } = await setup([[driveFile('a')]])
    vi.useFakeTimers()
    let isFirst = true
    drive.intercept((url) => {
      if (!url.pathname.endsWith('/files') || !isFirst) return null
      isFirst = false
      return apiError(429, 'rateLimitExceeded')
    })
    const done = manager.start()
    await vi.advanceTimersByTimeAsync(400)
    expect(progress()).toMatchObject({ status: 'scanning', waitingMs: expect.any(Number) })
    await vi.advanceTimersByTimeAsync(3_000)
    await done
    expect(progress()).toMatchObject({ status: 'completed', waitingMs: null, failedRequests: 0 })
  })

  it('cancels at once, keeps partial results and sends nothing more', async () => {
    const { manager, drive, names, progress } = await setup([[driveFile('a')], [driveFile('b')]])
    let release: (response: Response) => void = () => undefined
    let signal: AbortSignal | null | undefined
    drive.intercept((url, init) => {
      if (url.searchParams.get('pageToken') !== 'page-1') return null
      signal = init.signal
      return new Promise((resolve) => {
        release = resolve
      })
    })
    const done = manager.start()
    await vi.waitFor(() => expect(signal).toBeDefined())
    manager.cancel()
    expect(progress().status).toBe('cancelled')
    expect(names()).toEqual(['a.pdf'])
    expect(signal?.aborted).toBe(true)

    const count = drive.requests.length
    release(json({ files: [driveFile('late')] }))
    await done
    expect(names()).toEqual(['a.pdf'])
    expect(progress().status).toBe('cancelled')
    expect(drive.requests).toHaveLength(count)
  })

  it('runs one scan at a time and starts afresh afterwards', async () => {
    const { manager, drive, names } = await setup([[driveFile('a')]])
    await Promise.all([manager.start(), manager.start()])
    expect(drive.requests).toHaveLength(2)
    await manager.start()
    expect(names()).toEqual(['a.pdf'])
  })

  it('forgets everything when it is cleared, even during a scan', async () => {
    const { manager } = await setup([[driveFile('a')]])
    const done = manager.start()
    manager.clear()
    await done
    expect(manager.getState()).toMatchObject({ progress: { status: 'idle' }, files: [] })
  })
})
