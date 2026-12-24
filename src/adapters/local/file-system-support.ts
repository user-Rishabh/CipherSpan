import { createLocalCleanupAccess } from '@/adapters/local/local-cleanup-access'
import { scanDirectory } from '@/adapters/local/directory-scanner'
import { ScanError, type ScanRoot } from '@/core/scanner/scan-types'

export type FileSystemSupport =
  | { supported: true }
  | { supported: false; reason: 'insecure-context' | 'unsupported-browser' }

export function getFileSystemSupport(): FileSystemSupport {
  if (typeof window.showDirectoryPicker === 'function') return { supported: true }
  // Chromium hides the API on plain http pages other than localhost.
  return {
    supported: false,
    reason: window.isSecureContext ? 'unsupported-browser' : 'insecure-context',
  }
}

/** Must be called from a user action such as a click, or the browser refuses it. */
export async function pickLocalFolder(): Promise<ScanRoot | null> {
  if (!window.showDirectoryPicker) {
    throw new ScanError("This browser can't open folders. Use Chrome or Edge on a computer.")
  }

  try {
    // Read-only access is enough: scanning never changes files.
    return createLocalRoot(await window.showDirectoryPicker({ id: 'cipherspan', mode: 'read' }))
  } catch (error) {
    // Chromium reports a closed picker and a declined prompt the same way.
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw new ScanError(
      "The browser didn't allow access to a folder. Check this site's file permissions, then try again.",
      { cause: error },
    )
  }
}

export function createLocalRoot(handle: FileSystemDirectoryHandle): ScanRoot {
  return {
    name: handle.name,
    ensureAccess: async () => {
      if ((await handle.queryPermission({ mode: 'read' })) === 'granted') return true
      return (await handle.requestPermission({ mode: 'read' })) === 'granted'
    },
    scan: (options) => scanDirectory(handle, options),
    cleanup: createLocalCleanupAccess(handle),
  }
}
