import { useSyncExternalStore } from 'react'

import { driveScanner } from '@/hooks/use-google-drive'
import { scanner } from '@/hooks/use-local-scanner'
import type { FileNode } from '@/types'

const indexes = new WeakMap<readonly FileNode[], ReadonlyMap<string, FileNode>>()

function find(files: readonly FileNode[], id: string): FileNode | null {
  let index = indexes.get(files)
  if (!index) {
    index = new Map(files.map((file) => [file.id, file]))
    indexes.set(files, index)
  }
  return index.get(id) ?? null
}

function subscribe(onChange: () => void): () => void {
  const stops = [scanner.subscribe(onChange), driveScanner.subscribe(onChange)]
  return () => stops.forEach((stop) => stop())
}

/**
 * The scan's own record of a file, which can open it. Null for plans from an earlier visit,
 * because access to files ends when the page is closed.
 */
export function useScannedFile(id: string): FileNode | null {
  return useSyncExternalStore(
    subscribe,
    () => find(scanner.getState().files, id) ?? find(driveScanner.getState().files, id),
  )
}
