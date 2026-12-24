import { useMemo } from 'react'

import type { GoogleAuthState } from '@/adapters/google-drive/google-auth'
import { useGoogleAuthState } from '@/hooks/use-google-drive'
import { useScannerState } from '@/hooks/use-local-scanner'
import type { FileSource, GoogleDriveFileSource, SourceConnection } from '@/types'

function toDriveSource(auth: GoogleAuthState): GoogleDriveFileSource {
  const connection: SourceConnection =
    auth.status === 'connected'
      ? { status: 'connected', connectedAt: auth.connectedAt }
      : { status: auth.status }
  return {
    id: 'google-drive',
    kind: 'google-drive',
    label: 'Google Drive',
    connection,
    accountEmail: auth.status === 'connected' ? auth.account : null,
  }
}

/** The UI reads sources only through this hook, so adapters can be added behind it. */
export function useFileSources(): readonly FileSource[] {
  const root = useScannerState((state) => state.root)
  const auth = useGoogleAuthState()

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
      toDriveSource(auth),
    ],
    [root, auth],
  )
}
