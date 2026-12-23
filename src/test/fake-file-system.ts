/** In-memory stand-ins for File System Access API handles, for use in tests. */

export interface FakeFile {
  type: 'file'
  size: number
  mimeType: string
  lastModified: number
  error?: DOMException
}

export interface FakeDirectory {
  type: 'directory'
  entries: Record<string, FakeEntry>
  /** Thrown after all entries have been listed. */
  error?: DOMException
}

/** An entry of a kind the API does not define today. */
export interface FakeUnknown {
  type: 'unknown'
}

export type FakeEntry = FakeFile | FakeDirectory | FakeUnknown

export const MODIFIED_AT = Date.UTC(2026, 0, 15, 9, 30)

export function file(overrides: Partial<Omit<FakeFile, 'type'>> = {}): FakeFile {
  return { type: 'file', size: 10, mimeType: '', lastModified: MODIFIED_AT, ...overrides }
}

export function directory(
  entries: Record<string, FakeEntry> = {},
  error?: DOMException,
): FakeDirectory {
  return { type: 'directory', entries, error }
}

export function domError(name: string): DOMException {
  return new DOMException(name, name)
}

export interface FakeHandleOptions {
  permission?: () => PermissionState
  requestPermission?: () => PermissionState
  onGetFile?: (name: string) => void
}

function createHandle(name: string, entry: FakeEntry, options: FakeHandleOptions): unknown {
  if (entry.type === 'unknown') return { kind: 'symlink', name }

  if (entry.type === 'file') {
    return {
      kind: 'file',
      name,
      getFile: async () => {
        options.onGetFile?.(name)
        if (entry.error) throw entry.error
        const unreadable = () => {
          throw new Error('The scanner must not read file contents')
        }
        return {
          size: entry.size,
          type: entry.mimeType,
          lastModified: entry.lastModified,
          arrayBuffer: unreadable,
          text: unreadable,
          stream: unreadable,
          slice: unreadable,
        }
      },
    }
  }

  return {
    kind: 'directory',
    name,
    values: async function* () {
      for (const [childName, child] of Object.entries(entry.entries)) {
        yield createHandle(childName, child, options)
      }
      if (entry.error) throw entry.error
    },
    queryPermission: async () => options.permission?.() ?? 'granted',
    requestPermission: async () => options.requestPermission?.() ?? 'granted',
  }
}

export function createDirectoryHandle(
  name: string,
  root: FakeDirectory,
  options: FakeHandleOptions = {},
): FileSystemDirectoryHandle {
  return createHandle(name, root, options) as FileSystemDirectoryHandle
}
