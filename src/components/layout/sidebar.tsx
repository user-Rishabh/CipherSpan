import { Cloud, Copy, Inbox, LayoutGrid, ScanSearch, Settings, Trash2, type LucideIcon } from 'lucide-react'
import { Link, NavLink } from 'react-router'

import { Brand } from '@/components/layout/brand-mark'
import { PrivacyIndicator } from '@/components/layout/privacy-indicator'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: ROUTES.overview, label: 'Overview', icon: LayoutGrid },
  { to: ROUTES.scan, label: 'Scan Files', icon: ScanSearch },
  { to: ROUTES.drive, label: 'Google Drive', icon: Cloud },
  { to: ROUTES.duplicates, label: 'Duplicates', icon: Copy },
  { to: ROUTES.staging, label: 'Staging', icon: Inbox },
  { to: ROUTES.cleanup, label: 'Cleanup', icon: Trash2 },
  { to: ROUTES.settings, label: 'Settings', icon: Settings },
]

const focusRing = 'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40'

/** Shared by the fixed desktop sidebar and the mobile menu. */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-sidebar p-3 text-sidebar-foreground">
      <Link
        to={ROUTES.overview}
        onClick={onNavigate}
        className={cn('self-start rounded-md px-2 py-2 text-foreground', focusRing)}
      >
        <Brand />
      </Link>

      <nav aria-label="Main" className="mt-6">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === ROUTES.overview}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                    focusRing,
                    isActive
                      ? 'bg-sidebar-accent text-foreground [&_svg]:text-primary'
                      : 'hover:bg-foreground/5 hover:text-foreground',
                  )
                }
              >
                <Icon className="size-[1.125rem]" strokeWidth={1.75} aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto pt-6">
        <PrivacyIndicator />
      </div>
    </div>
  )
}
