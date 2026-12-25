import { CrossMatchManager } from '@/core/cross-environment/cross-match-manager'
import { getCrossScanId } from '@/core/cross-environment/cross-matcher'
import { cleanup } from '@/hooks/use-cleanup'
import { driveScanner } from '@/hooks/use-google-drive'
import { scanner } from '@/hooks/use-local-scanner'
import { crossStaging } from '@/hooks/use-staging'

/** Lives outside React, and is shared by the comparison and the cleanup of Google Drive. */
export const crossMatcher = new CrossMatchManager((result) => {
  void crossStaging.syncDetection(
    { scanId: result.scanId, groups: result.groups.both },
    scanner.getState().root?.name ?? '',
  )
})

const readInputs = () =>
  [scanner.getState().files, driveScanner.getState().files, cleanup.getState().deletedIds] as const

/**
 * A result must not outlive a scan, new hashes or a deletion on this computer. Files that go
 * to the Google Drive trash don't end it: the running cleanup still needs it for the other
 * files, and leaves out trashed ones by itself.
 */
let compared = readInputs()
function clearIfOutdated(): void {
  const next = readInputs()
  if (next.every((value, index) => value === compared[index])) return
  compared = next
  crossMatcher.clear()
}
for (const { subscribe } of [scanner, driveScanner, cleanup]) subscribe(clearIfOutdated)

/** Groups in both places, if they were found in the scans that are open now. */
export function getConfirmedCrossGroups() {
  const state = crossMatcher.getState()
  const localScanId = scanner.getState().progress.scanId
  const driveScanId = driveScanner.getState().progress.scanId
  if (state.status !== 'completed' || !localScanId || !driveScanId) return null
  const { scanId, groups } = state.result
  if (scanId !== getCrossScanId({ localScanId, driveScanId })) return null
  return { result: state.result, confirmed: { scanId, groups: groups.both } }
}
