import { createHash } from 'node:crypto'

import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import type { DetectionResult } from '@/core/deduplication/duplicate-types'
import type { FileNode } from '@/types'

export const DETECTED_AT = '2026-12-23T18:00:00.000Z'

/** Scanned and hashed files, given as path and content. */
export function hashedFiles(contents: Record<string, string>, scanId = 's1'): FileNode[] {
  return Object.entries(contents).map(([relativePath, content]) => ({
    id: `${scanId}:${relativePath}`,
    scanId,
    sourceId: 'local',
    name: relativePath.split('/').at(-1) ?? '',
    relativePath,
    extension: null,
    sizeBytes: content.length,
    mimeType: null,
    createdAt: null,
    modifiedAt: '2026-01-01T00:00:00.000Z',
    hashStatus: 'hashed',
    hashes: {
      md5: createHash('md5').update(content).digest('hex'),
      sha256: createHash('sha256').update(content).digest('hex'),
    },
    hashFailure: null,
    origin: { kind: 'local', handle: {} as FileSystemFileHandle },
  }))
}

export function detection(contents: Record<string, string>, scanId = 's1'): DetectionResult {
  return detectDuplicates(scanId, hashedFiles(contents, scanId), DETECTED_AT)
}

/** Three copies of 10 bytes, and two copies of 4 bytes. */
export const TWO_GROUPS = {
  'a/one.txt': '0123456789',
  'b/one.txt': '0123456789',
  'c/copy.txt': '0123456789',
  'x.bin': 'data',
  'y.bin': 'data',
}
