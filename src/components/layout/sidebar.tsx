import { Link, useLocation } from 'react-router'

import { Brand } from '@/components/layout/brand-mark'
import { isInSection, NAV_ITEMS, type NavItem } from '@/components/layout/navigation'
import { PrivacyIndicator } from '@/components/layout/privacy-indicator'
import { HOME_ROUTE, ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary'

const GROUPS: { label: string; routes: readonly string[] }[] = [
  {
    label: 'Workspace',
    routes: [ROUTES.overview, ROUTES.scan, ROUTES.drive, ROUTES.crossDuplicates],
  },
  {
    label: 'Review & Clean',
    routes: [ROUTES.duplicates, ROUTES.smartReview, ROUTES.cleanupHistory],
  },
  {
    label: 'Preferences',
    routes: [ROUTES.settings],
  },
]

function NavLinkItem({
  item,
  pathname,
  onNavigate,
}: {
  item: NavItem
  pathname: string
  onNavigate?: () => void
}) {
  const { to, label, icon: Icon } = item
  const isActive = isInSection(item, pathname)
  return (
    <li>
      <Link
        to={to}
        onClick={onNavigate}
        aria-current={isActive ? (pathname === to ? 'page' : 'true') : undefined}
        className={cn(
          'group relative flex h-9.5 items-center gap-3 rounded-lg px-3 text-[0.875rem] font-medium transition-all duration-150',
          focusRing,
          isActive
            ? 'bg-sidebar-accent text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.07)] before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-sidebar-primary'
            : 'text-sidebar-foreground hover:bg-white/[0.05] hover:text-white',
        )}
      >
        <Icon
          className={cn(
            'size-[1.0625rem] shrink-0 transition-colors',
            isActive
              ? 'text-sidebar-primary'
              : 'text-sidebar-foreground/80 group-hover:text-white',
          )}
          strokeWidth={1.75}
          aria-hidden
        />
        <span className="truncate">{label}</span>
      </Link>
    </li>
  )
}

/** Shared by the fixed desktop sidebar and the mobile menu. */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation()
  const byRoute = new Map(NAV_ITEMS.map((item) => [item.to, item]))

  return (
    <div className="flex h-full flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-3.5 pt-5 pb-4 text-sidebar-foreground">
      <Link
        to={HOME_ROUTE}
        onClick={onNavigate}
        className={cn('self-start rounded-lg px-2 py-1.5 text-white', focusRing)}
      >
        <Brand onDark />
      </Link>

      <nav aria-label="Main" className="mt-7 space-y-6">
        {GROUPS.map((group) => {
          const items = group.routes
            .map((route) => byRoute.get(route))
            .filter((item): item is NavItem => item !== undefined)
          return (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[0.6875rem] font-medium tracking-[0.07em] text-sidebar-foreground/55 uppercase">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {items.map((item) => (
                  <NavLinkItem
                    key={item.to}
                    item={item}
                    pathname={pathname}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            </div>
          )
        })}
      </nav>

      <div className="mt-auto pt-6">
        <PrivacyIndicator />
      </div>
    </div>
  )
}
