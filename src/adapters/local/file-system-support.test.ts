import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createLocalRoot,
  getFileSystemSupport,
  pickLocalFolder,
} from '@/adapters/local/file-system-support'
import { createDirectoryHandle, directory, domError } from '@/test/fake-file-system'

function stubWindow(value: Partial<Window>) {
  vi.stubGlobal('window', value)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getFileSystemSupport', () => {
  it('detects a supporting browser', () => {
    stubWindow({ showDirectoryPicker: vi.fn(), isSecureContext: true })
    expect(getFileSystemSupport()).toEqual({ supported: true })
  })

  it('tells an unsupported browser from an insecure page', () => {
    stubWindow({ isSecureContext: true })
    expect(getFileSystemSupport()).toMatchObject({ reason: 'unsupported-browser' })
    stubWindow({ isSecureContext: false })
    expect(getFileSystemSupport()).toMatchObject({ reason: 'insecure-context' })
  })
})

describe('pickLocalFolder', () => {
  it('asks for read-only access', async () => {
    const picker = vi.fn().mockResolvedValue(createDirectoryHandle('Photos', directory()))
    stubWindow({ showDirectoryPicker: picker })
    expect((await pickLocalFolder())?.name).toBe('Photos')
    expect(picker).toHaveBeenCalledWith(expect.objectContaining({ mode: 'read' }))
  })

  it('returns null when the user closes the picker', async () => {
    stubWindow({ showDirectoryPicker: vi.fn().mockRejectedValue(domError('AbortError')) })
    expect(await pickLocalFolder()).toBeNull()
  })

  it('explains a blocked request', async () => {
    stubWindow({ showDirectoryPicker: vi.fn().mockRejectedValue(domError('SecurityError')) })
    await expect(pickLocalFolder()).rejects.toThrow(/didn't allow access/)
  })

  it('refuses to run in an unsupported browser', async () => {
    stubWindow({})
    await expect(pickLocalFolder()).rejects.toThrow(/Chrome or Edge/)
  })
})

describe('ensureAccess', () => {
  it('asks again only when permission has lapsed', async () => {
    const requestPermission = vi.fn((): PermissionState => 'denied')
    const granted = createDirectoryHandle('a', directory(), { requestPermission })
    expect(await createLocalRoot(granted).ensureAccess()).toBe(true)
    expect(requestPermission).not.toHaveBeenCalled()

    const lapsed = createDirectoryHandle('a', directory(), {
      permission: () => 'prompt',
      requestPermission,
    })
    expect(await createLocalRoot(lapsed).ensureAccess()).toBe(false)
  })
})
