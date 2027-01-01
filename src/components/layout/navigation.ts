import {
  ArrowLeftRight,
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
  /** Other addresses whose pages belong to this section. */
  also?: readonly string[]
  /** Addresses that belong to another section even though they start with `to`. */
  exclude?: readonly string[]
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: ROUTES.overview, label: 'Home', icon: House },
  { to: ROUTES.scan, label: 'My Computer', icon: Monitor },
  { to: ROUTES.drive, label: 'Google Drive', icon: Cloud },
  { to: ROUTES.crossDuplicates, label: 'Local & Drive', icon: ArrowLeftRight },
  {
    to: ROUTES.duplicates,
    label: 'Duplicates',
    icon: Copy,
    exclude: [ROUTES.crossDuplicates],
  },
  {
    to: ROUTES.smartReview,
    label: 'Review Files',
    icon: FileCheck,
    also: [ROUTES.cleanup],
  },
  { to: ROUTES.cleanupHistory, label: 'Activity', icon: History },
  { to: ROUTES.settings, label: 'Settings', icon: Settings },
]

export function isInSection({ to, also, exclude }: NavItem, pathname: string): boolean {
  if (exclude?.some((base) => pathname === base || pathname.startsWith(`${base}/`))) {
    return false
  }
  return [to, ...(also ?? [])].some((base) => pathname === base || pathname.startsWith(`${base}/`))
}

interface Tab {
  to: string
  label: string
}

/** Pages of a section. This computer, Google Drive and the comparison of both are kept apart. */
export const SECTION_TABS = {
  /** Shown only if there are files in both places. */
  review: [
    { to: ROUTES.smartReview, label: 'All Files' },
    { to: ROUTES.crossStaging, label: 'In Both Places' },
  ],
} as const satisfies Record<string, readonly Tab[]>
