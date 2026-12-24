import { NavLink } from 'react-router'

import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

const ITEMS = [
  { to: ROUTES.drive, label: 'Files' },
  { to: ROUTES.driveDuplicates, label: 'Duplicates' },
  { to: ROUTES.driveStaging, label: 'Staging' },
  { to: ROUTES.driveCleanup, label: 'Cleanup' },
]

/** Switches between the Google Drive pages, which are separate from the ones for local files. */
export function DriveNav() {
  return (
    <nav aria-label="Google Drive" className="mt-6 border-b">
      <ul className="flex gap-6">
        {ITEMS.map(({ to, label }) => (
          <li key={to}>
            <NavLink
              to={to}
              end
              className={({ isActive }) =>
                cn(
                  '-mb-px block rounded-t-sm border-b-2 px-1 py-2.5 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
                  isActive
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )
              }
            >
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
