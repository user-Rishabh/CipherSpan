/**
 * Parts of the File System Access API that TypeScript's DOM library leaves out,
 * because only Chromium-based browsers implement them.
 */
interface FileSystemPermissionDescriptor {
  mode?: 'read' | 'readwrite'
}

interface FileSystemHandle {
  queryPermission(descriptor?: FileSystemPermissionDescriptor): Promise<PermissionState>
  requestPermission(descriptor?: FileSystemPermissionDescriptor): Promise<PermissionState>
}

interface FileSystemFileHandle {
  /** Renames the file within its folder. */
  move?: (name: string) => Promise<void>
  /** Deletes the file. */
  remove?: () => Promise<void>
}

interface DirectoryPickerOptions {
  id?: string
  mode?: 'read' | 'readwrite'
}

interface Window {
  showDirectoryPicker?: (options?: DirectoryPickerOptions) => Promise<FileSystemDirectoryHandle>
}
