import type { FileSource } from '@/types'

const INITIAL_SOURCES: readonly FileSource[] = [
  {
    id: 'local',
    kind: 'local',
    label: 'Local Storage',
    connection: { status: 'disconnected' },
    rootName: null,
  },
  {
    id: 'google-drive',
    kind: 'google-drive',
    label: 'Google Drive',
    connection: { status: 'disconnected' },
    accountEmail: null,
  },
]

/** The UI reads sources only through this hook, so adapters can be added behind it. */
export function useFileSources(): readonly FileSource[] {
  return INITIAL_SOURCES
}
