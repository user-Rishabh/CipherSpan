import {
  Cloud,
  Copy,
  HardDrive,
  History,
  Inbox,
  LayoutGrid,
  Lightbulb,
  Settings,
  type LucideIcon,
} from 'lucide-react'

import { ROUTES } from '@/lib/routes'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Address that all pages of this section share, if it is not `to`. */
  base?: string
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: ROUTES.overview, label: 'Overview', icon: LayoutGrid },
  { to: ROUTES.scan, label: 'Local Files', icon: HardDrive },
  { to: ROUTES.drive, label: 'Google Drive', icon: Cloud },
  { to: ROUTES.duplicates, label: 'Duplicate Groups', icon: Copy },
  { to: ROUTES.staging, label: 'Staging & Review', icon: Inbox },
  { to: ROUTES.intelligence, label: 'Master Intelligence', icon: Lightbulb },
  { to: ROUTES.cleanupHistory, label: 'Cleanup History', icon: History, base: ROUTES.cleanup },
  { to: ROUTES.settings, label: 'Settings', icon: Settings },
]

export function isInSection({ to, base = to }: NavItem, pathname: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`)
}

interface Tab {
  to: string
  label: string
}

/** Pages of a section. Local files and Google Drive are always kept apart. */
export const SECTION_TABS = {
  duplicates: [
    { to: ROUTES.duplicates, label: 'Local Files' },
    { to: ROUTES.driveDuplicates, label: 'Google Drive' },
  ],
  staging: [
    { to: ROUTES.staging, label: 'Local Files' },
    { to: ROUTES.driveStaging, label: 'Google Drive' },
  ],
  cleanup: [
    { to: ROUTES.cleanupHistory, label: 'History' },
    { to: ROUTES.cleanup, label: 'Clean Up Local Files' },
    { to: ROUTES.driveCleanup, label: 'Clean Up Google Drive' },
  ],
} as const satisfies Record<string, readonly Tab[]>
