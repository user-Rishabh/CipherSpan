import type { FileNode } from '@/types'

export type FileSortKey = 'name' | 'location' | 'type' | 'size' | 'modified'

export interface FileSort {
  key: FileSortKey
  direction: 'ascending' | 'descending'
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Folder part of the path. Empty for files directly in the scanned folder. */
export function getLocation(file: FileNode): string {
  return file.relativePath.slice(0, -file.name.length - 1)
}

/** Matches every word against the path, so "tax 2024" finds "2024/tax.pdf". */
export function filterFiles(files: readonly FileNode[], query: string): readonly FileNode[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return files
  return files.filter((file) => {
    const path = file.relativePath.toLowerCase()
    return words.every((word) => path.includes(word))
  })
}

const COMPARATORS: Record<FileSortKey, (a: FileNode, b: FileNode) => number> = {
  name: (a, b) => collator.compare(a.name, b.name),
  location: (a, b) => collator.compare(getLocation(a), getLocation(b)),
  type: (a, b) => collator.compare(a.extension ?? '', b.extension ?? ''),
  size: (a, b) => (a.sizeBytes ?? -1) - (b.sizeBytes ?? -1),
  // ISO timestamps sort correctly as plain text.
  modified: (a, b) => compareText(a.modifiedAt ?? '', b.modifiedAt ?? ''),
}

export function sortFiles(files: readonly FileNode[], sort: FileSort): readonly FileNode[] {
  const compare = COMPARATORS[sort.key]
  const sign = sort.direction === 'ascending' ? 1 : -1
  return files.toSorted((a, b) => sign * compare(a, b))
}

function compareText(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}
