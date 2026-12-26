import { NavLink, useLocation } from 'react-router'

import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

const EXACT: readonly string[] = [ROUTES.duplicates, ROUTES.driveDuplicates, ROUTES.crossDuplicates]

const TABS = [
  { to: ROUTES.duplicates, label: 'Exact Duplicates' },
  { to: ROUTES.similarImages, label: 'Similar Images' },
  { to: ROUTES.unverified, label: 'Unverified' },
] as const

/** Kinds of matches. They are kept apart, because only exact duplicates can be removed. */
export function CategoryTabs() {
  const { pathname } = useLocation()
  return (
    <nav aria-label="Kinds of matches" className="mt-6 overflow-x-auto border-b">
      <ul className="flex gap-6">
        {TABS.map(({ to, label }) => {
          const isActive = to === ROUTES.duplicates ? EXACT.includes(pathname) : pathname === to
          return (
            <li key={to}>
              <NavLink
                to={to}
                end
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'block border-b-2 px-0.5 pb-3 text-[0.9375rem] font-medium whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  isActive
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
