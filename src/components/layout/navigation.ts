import {
  Cloud,
  Copy,
  FileCheck,
  History,
  House,
  Monitor,
  Settings,
  type LucideIcon,
} from 'lucide-react'

import { ROUTES } from '@/lib/routes'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Another address whose pages belong to this section. */
  also?: string
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: ROUTES.overview, label: 'Home', icon: House },
  { to: ROUTES.scan, label: 'My Computer', icon: Monitor },
  { to: ROUTES.drive, label: 'Google Drive', icon: Cloud },
  { to: ROUTES.duplicates, label: 'Duplicates', icon: Copy },
  { to: ROUTES.smartReview, label: 'Review Files', icon: FileCheck, also: ROUTES.cleanup },
  { to: ROUTES.cleanupHistory, label: 'Activity', icon: History },
  { to: ROUTES.settings, label: 'Settings', icon: Settings },
]

export function isInSection({ to, also }: NavItem, pathname: string): boolean {
  return [to, also].some(
    (base) => base !== undefined && (pathname === base || pathname.startsWith(`${base}/`)),
  )
}

interface Tab {
  to: string
  label: string
}

/** Pages of a section. This computer, Google Drive and the comparison of both are kept apart. */
export const SECTION_TABS = {
  duplicates: [
    { to: ROUTES.duplicates, label: 'My Computer' },
    { to: ROUTES.driveDuplicates, label: 'Google Drive' },
    { to: ROUTES.crossDuplicates, label: 'Compare Local & Drive' },
  ],
  review: [
    { to: ROUTES.smartReview, label: 'All Files' },
    { to: ROUTES.staging, label: 'My Computer' },
    { to: ROUTES.driveStaging, label: 'Google Drive' },
    { to: ROUTES.crossStaging, label: 'Local & Drive' },
    { to: ROUTES.intelligence, label: 'Best Copy Recommendations' },
  ],
  remove: [
    { to: ROUTES.cleanup, label: 'My Computer' },
    { to: ROUTES.driveCleanup, label: 'Google Drive' },
  ],
} as const satisfies Record<string, readonly Tab[]>
