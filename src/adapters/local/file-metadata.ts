import { getExtension } from '@/core/file-names'
import type { FileNode } from '@/types'

export const LOCAL_SOURCE_ID = 'local'

/**
 * Reads a file's metadata. `getFile()` returns a reference to the file on disk,
 * so its contents are not loaded here.
 */
export async function readFileMetadata(
  handle: FileSystemFileHandle,
  relativePath: string,
  scanId: string,
): Promise<FileNode> {
  const file = await handle.getFile()
  return {
    id: `${scanId}:${relativePath}`,
    scanId,
    sourceId: LOCAL_SOURCE_ID,
    name: handle.name,
    relativePath,
    extension: getExtension(handle.name),
    sizeBytes: file.size,
    // The browser derives this from the extension and leaves it empty if unknown.
    mimeType: file.type || null,
    createdAt: null,
    modifiedAt: new Date(file.lastModified).toISOString(),
    hashStatus: 'pending',
    hashes: null,
    hashFailure: null,
    origin: { kind: 'local', handle },
  }
}
