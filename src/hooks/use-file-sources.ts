import { useMemo } from 'react'

import { useScannerState } from '@/hooks/use-local-scanner'
import type { FileSource, GoogleDriveFileSource } from '@/types'

const GOOGLE_DRIVE: GoogleDriveFileSource = {
  id: 'google-drive',
  kind: 'google-drive',
  label: 'Google Drive',
  connection: { status: 'disconnected' },
  accountEmail: null,
}

/** The UI reads sources only through this hook, so adapters can be added behind it. */
export function useFileSources(): readonly FileSource[] {
  const root = useScannerState((state) => state.root)

  return useMemo(
    () => [
      {
        id: 'local',
        kind: 'local',
        label: 'Local Storage',
        connection: root
          ? { status: 'connected', connectedAt: root.grantedAt }
          : { status: 'disconnected' },
        rootName: root?.name ?? null,
      },
      GOOGLE_DRIVE,
    ],
    [root],
  )
}
