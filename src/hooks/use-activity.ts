import { useSyncExternalStore } from 'react'

import { useIsCleaning } from '@/hooks/use-cleanup'
import { useIsCleaningDrive } from '@/hooks/use-drive-cleanup'
import { driveScanner } from '@/hooks/use-google-drive'
import { useIsHashing } from '@/hooks/use-hashing'
import { useIsFindingImages } from '@/hooks/use-similar-images'
import { useScannerState } from '@/hooks/use-local-scanner'
import { ROUTES } from '@/lib/routes'

/** Work that goes on while the user looks at other pages, most critical first. */
export function useActivity(): { label: string; to: string } | null {
  const isCleaning = useIsCleaning()
  const isCleaningDrive = useIsCleaningDrive()
  const isHashing = useIsHashing()
  const isFindingImages = useIsFindingImages()
  const isScanning = useScannerState(({ progress }) => progress.status === 'scanning')
  const isScanningDrive = useSyncExternalStore(
    driveScanner.subscribe,
    () => driveScanner.getState().progress.status === 'scanning',
  )

  if (isCleaning) return { label: 'Deleting the files you chose', to: ROUTES.cleanup }
  if (isCleaningDrive) return { label: 'Moving Drive files to Trash', to: ROUTES.cleanup }
  if (isHashing) return { label: 'Checking file contents', to: ROUTES.scan }
  if (isFindingImages) return { label: 'Comparing your pictures', to: ROUTES.similarImages }
  if (isScanning) return { label: 'Looking through your folder', to: ROUTES.scan }
  if (isScanningDrive) return { label: 'Looking through Google Drive', to: ROUTES.drive }
  return null
}
