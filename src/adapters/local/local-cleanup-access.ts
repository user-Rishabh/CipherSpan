import type { CleanupAccess } from '@/core/cleanup/cleanup-types'
import type { FileNode } from '@/types'

const WRITE = { mode: 'readwrite' } as const

/** Cleanup operations on the handles of one scanned folder. */
export function createLocalCleanupAccess(root: FileSystemDirectoryHandle): CleanupAccess {
  /** The folder that holds the file, reached from the scanned folder. */
  async function getParent({ relativePath }: FileNode): Promise<FileSystemDirectoryHandle> {
    let parent = root
    for (const name of relativePath.split('/').slice(0, -1)) {
      parent = await parent.getDirectoryHandle(name)
    }
    return parent
  }

  return {
    getSupport: () => {
      const prototype = globalThis.FileSystemFileHandle?.prototype
      if (typeof prototype?.remove !== 'function') {
        return { supported: false, reason: 'cannot-remove' }
      }
      if (typeof prototype.move !== 'function') {
        return { supported: false, reason: 'cannot-rename' }
      }
      return { supported: true }
    },
    requestAccess: async () => {
      if ((await root.queryPermission(WRITE)) === 'granted') return true
      return (await root.requestPermission(WRITE)) === 'granted'
    },
    hasAccess: async () => (await root.queryPermission(WRITE)) === 'granted',
    isInScannedPlace: async (file) => {
      const path = await root.resolve(getHandle(file))
      return path !== null && path.length > 0 && path.join('/') === file.relativePath
    },
    isSameEntry: (a, b) => getHandle(a).isSameEntry(getHandle(b)),
    open: async (file) => getHandle(file).getFile(),
    setAside: async (file, temporaryName) => {
      await requireMethod(getHandle(file), 'move')(temporaryName)
    },
    restore: async (file) => {
      const parent = await getParent(file)
      // Renaming onto an existing file could replace it.
      const isTaken = await parent.getFileHandle(file.name).then(
        () => true,
        (error: unknown) => !(error instanceof DOMException && error.name === 'NotFoundError'),
      )
      if (isTaken) throw new Error(`"${file.name}" is in use by another file`)
      await requireMethod(getHandle(file), 'move')(file.name)
    },
    remove: async (file) => {
      await requireMethod(getHandle(file), 'remove')()
    },
  }
}

function getHandle({ origin, name }: FileNode): FileSystemFileHandle {
  if (origin.kind !== 'local') throw new Error(`${name} is not a local file`)
  return origin.handle
}

function requireMethod<K extends 'move' | 'remove'>(
  handle: FileSystemFileHandle,
  name: K,
): NonNullable<FileSystemFileHandle[K]> {
  const method = handle[name]
  if (!method) throw new Error(`This browser does not support ${name}`)
  return method.bind(handle) as NonNullable<FileSystemFileHandle[K]>
}
