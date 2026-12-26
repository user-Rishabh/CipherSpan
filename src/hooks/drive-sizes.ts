import { driveScanner } from '@/hooks/use-google-drive'
import type { FileNode } from '@/types'

let known: { files: readonly FileNode[]; sizes: ReadonlySet<number> } | null = null

/** Sizes of all files that the latest scan of Google Drive has listed, with or without checksum. */
export function getDriveSizes(): ReadonlySet<number> {
  const { files } = driveScanner.getState()
  if (known?.files !== files) {
    known = { files, sizes: new Set(files.flatMap(({ sizeBytes }) => sizeBytes ?? [])) }
  }
  return known.sizes
}
