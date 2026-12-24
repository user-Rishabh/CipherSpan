import { vi } from 'vitest'

import type { FileNode } from '@/types'

interface DiskFile {
  content: string
  modified: number
}

type Operation = 'open' | 'move' | 'remove'

/**
 * A disk in memory behind mocked file handles. No real file can be reached.
 * `aliases` makes one folder appear at a second path, as a junction does.
 */
export class FakeDisk {
  readonly files = new Map<string, DiskFile>()
  readonly aliases = new Map<string, string>()
  /** Every change, in order, such as "move a.txt > b.txt". */
  readonly log: string[] = []
  permission: PermissionState = 'granted'
  answer: PermissionState = 'granted'
  /** Runs before an operation. It can throw, or change the disk. */
  before: (operation: Operation, path: string) => void = () => undefined

  constructor(contents: Record<string, string>, modified = Date.UTC(2026, 0, 1)) {
    for (const [path, content] of Object.entries(contents)) {
      this.files.set(path, { content, modified })
    }
  }

  paths(): string[] {
    return [...this.files.keys()].sort()
  }

  write(path: string, content: string, modified = Date.UTC(2026, 5, 1)): void {
    this.files.set(path, { content, modified })
  }

  /** Where a path really leads. */
  #real(path: string): string {
    for (const [alias, target] of this.aliases) {
      if (path.startsWith(`${alias}/`)) return target + path.slice(alias.length)
    }
    return path
  }

  #find(path: string): DiskFile {
    const file = this.files.get(this.#real(path))
    if (!file) throw new DOMException('Missing', 'NotFoundError')
    return file
  }

  fileHandle(initialPath: string): FileSystemFileHandle {
    let path = initialPath
    const handle = {
      kind: 'file',
      get name() {
        return path.split('/').at(-1)
      },
      get path() {
        return path
      },
      getFile: async () => {
        this.before('open', path)
        const { content, modified } = this.#find(path)
        return new File([content], handle.name ?? '', { lastModified: modified })
      },
      isSameEntry: async (other: { path: string }) => other.path === path,
      queryPermission: async () => this.permission,
      move: async (name: string) => {
        this.before('move', path)
        const file = this.#find(path)
        const target = [...path.split('/').slice(0, -1), name].join('/')
        this.files.delete(this.#real(path))
        this.files.set(this.#real(target), file)
        this.log.push(`move ${path} > ${target}`)
        path = target
      },
      remove: async () => {
        this.before('remove', path)
        this.#find(path)
        this.files.delete(this.#real(path))
        this.log.push(`remove ${path}`)
      },
    }
    return handle as unknown as FileSystemFileHandle
  }

  root(): FileSystemDirectoryHandle {
    return this.#directory('') as FileSystemDirectoryHandle
  }

  #directory(prefix: string): unknown {
    return {
      kind: 'directory',
      name: 'Photos',
      queryPermission: async () => this.permission,
      requestPermission: async () => (this.permission = this.answer),
      resolve: async ({ path }: { path: string }) =>
        path.startsWith('outside/') ? null : path.split('/'),
      getDirectoryHandle: async (name: string) => this.#directory(`${prefix}${name}/`),
      getFileHandle: async (name: string) => {
        this.#find(prefix + name)
        return this.fileHandle(prefix + name)
      },
    }
  }

  /** Points scanned files at this disk. */
  attach(files: readonly FileNode[]): FileNode[] {
    return files.map((file) => ({
      ...file,
      origin: { kind: 'local', handle: this.fileHandle(file.relativePath) },
    }))
  }
}

/** Makes the browser appear to have the given methods on file handles. */
export function stubFileHandleApi(methods: readonly string[]): void {
  const prototype = Object.fromEntries(methods.map((name) => [name, () => undefined]))
  vi.stubGlobal('FileSystemFileHandle', { prototype })
}
