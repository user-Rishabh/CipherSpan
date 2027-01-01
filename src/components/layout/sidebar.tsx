import { Link, useLocation } from 'react-router'

import { Brand } from '@/components/layout/brand-mark'
import { isInSection, NAV_ITEMS } from '@/components/layout/navigation'
import { PrivacyIndicator } from '@/components/layout/privacy-indicator'
import { HOME_ROUTE } from '@/lib/routes'
import { cn } from '@/lib/utils'

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** Shared by the fixed desktop sidebar and the mobile menu. */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation()
  return (
    <div className="flex h-full flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar px-3 pt-4 pb-3 text-sidebar-foreground">
      <Link
        to={HOME_ROUTE}
        onClick={onNavigate}
        className={cn('self-start rounded-md px-2.5 py-1.5 text-foreground', focusRing)}
      >
        <Brand />
      </Link>

      <nav aria-label="Main" className="mt-7">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const { to, label, icon: Icon } = item
            const isActive = isInSection(item, pathname)
            return (
              <li key={to}>
                <Link
                  to={to}
                  onClick={onNavigate}
                  aria-current={isActive ? (pathname === to ? 'page' : 'true') : undefined}
                  className={cn(
                    'relative flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                    focusRing,
                    isActive
                      ? 'bg-sidebar-accent text-foreground before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full before:bg-sidebar-primary'
                      : 'hover:bg-foreground/5 hover:text-foreground',
                  )}
                >
                  <Icon className="size-[1.125rem] shrink-0" strokeWidth={1.75} aria-hidden />
                  {label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="mt-auto pt-6">
        <PrivacyIndicator />
      </div>
    </div>
  )
}
