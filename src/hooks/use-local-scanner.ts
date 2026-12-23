import { useSyncExternalStore } from 'react'

import { getFileSystemSupport, pickLocalFolder } from '@/adapters/local/file-system-support'
import { ScanManager } from '@/core/scanner/scan-manager'
import type { ScannerState } from '@/core/scanner/scan-types'

/** Lives outside React, so a scan keeps running while the user changes pages. */
export const scanner = new ScanManager(pickLocalFolder)

/**
 * Subscribes to one part of the scanner. The component re-renders only when that
 * part changes, so `select` must return an existing value, not a new object.
 */
export function useScannerState<T>(select: (state: ScannerState) => T): T {
  return useSyncExternalStore(scanner.subscribe, () => select(scanner.getState()))
}

export function useLocalScanner() {
  return {
    state: useSyncExternalStore(scanner.subscribe, scanner.getState),
    support: getFileSystemSupport(),
    selectFolder: scanner.selectAndScan,
    rescan: scanner.rescan,
    cancel: scanner.cancel,
  }
}
