import { describe, expect, it, vi } from 'vitest'

import { openLocalPreview } from '@/adapters/local/local-preview'
import { getPreviewFormat } from '@/lib/preview'
import { hashedFiles } from '@/test/staging-fixtures'
import type { FileNode } from '@/types'

const MODIFIED = Date.parse('2026-01-01T00:00:00.000Z')

function node(name: string, file: () => Promise<File>): FileNode {
  const [found] = hashedFiles({ [name]: 'text' })
  if (!found) throw new Error('No file')
  return {
    ...found,
    extension: name.split('.').at(-1) ?? null,
    origin: {
      kind: 'local',
      handle: {
        getFile: file,
        queryPermission: async () => 'granted',
      } as unknown as FileSystemFileHandle,
    },
  }
}

const file = (content: string | Blob, lastModified = MODIFIED, type = '') =>
  new File([content], 'x', { lastModified, type })

describe('getPreviewFormat', () => {
  it('knows what a browser can show safely', () => {
    expect(getPreviewFormat('jpg')).toEqual({ kind: 'image', mimeType: 'image/jpeg' })
    expect(getPreviewFormat('pdf')?.kind).toBe('pdf')
    // These could run code or load something from the web.
    for (const extension of ['html', 'htm', 'svg', 'js', 'exe', 'docx', null]) {
      expect(getPreviewFormat(extension)).toBeNull()
    }
  })
})

describe('openLocalPreview', () => {
  it('reads only the beginning of a text', async () => {
    const big = file('a'.repeat(200_000))
    const read = vi.spyOn(big, 'text')
    const preview = await openLocalPreview(node('log.txt', async () => big))
    expect(preview).toMatchObject({ status: 'ready', content: { kind: 'text', isCut: true } })
    if (preview.status !== 'ready' || preview.content.kind !== 'text') throw new Error('No text')
    expect(preview.content.text).toHaveLength(64 * 1024)
    expect(read).not.toHaveBeenCalled()
  })

  it('sets the type itself, so a web page in disguise can not run', async () => {
    const page = file('<script>alert(1)</script>', MODIFIED, 'text/html')
    const preview = await openLocalPreview(node('bill.pdf', async () => page))
    if (preview.status !== 'ready' || preview.content.kind === 'text') throw new Error('No media')
    expect(preview.content.blob.type).toBe('application/pdf')
  })

  it('tells when the file is not the scanned one any more', async () => {
    const open = (content: string, modified?: number) =>
      openLocalPreview(node('a.txt', async () => file(content, modified)))
    expect(await open('text')).toMatchObject({ hasChanged: false })
    expect(await open('longer text')).toMatchObject({ hasChanged: true })
    expect(await open('text', MODIFIED + 5_000)).toMatchObject({ hasChanged: true })
  })

  it('does not open unsupported files, and explains what fails', async () => {
    const getFile = vi.fn(async () => file('x'))
    expect(await openLocalPreview(node('setup.exe', getFile))).toEqual({ status: 'unsupported' })
    expect(getFile).not.toHaveBeenCalled()
    const failing = (name: string) => async () => Promise.reject(new DOMException('', name))
    expect(await openLocalPreview(node('a.jpg', failing('NotFoundError')))).toEqual({
      status: 'failed',
      reason: 'not-found',
    })
    expect(await openLocalPreview(node('a.jpg', failing('NotAllowedError')))).toEqual({
      status: 'failed',
      reason: 'permission-denied',
    })
  })
})
