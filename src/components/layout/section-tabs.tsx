import { NavLink } from 'react-router'

import { SECTION_TABS } from '@/components/layout/navigation'
import { cn } from '@/lib/utils'

export function SectionTabs({ section }: { section: keyof typeof SECTION_TABS }) {
  return (
    <nav aria-label="Pages of this section" className="mt-6 overflow-x-auto">
      <ul className="inline-flex gap-1 rounded-lg border border-border bg-muted p-1">
        {SECTION_TABS[section].map(({ to, label }) => (
          <li key={to}>
            <NavLink
              to={to}
              end
              className={({ isActive }) =>
                cn(
                  'block rounded-md px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  isActive
                    ? 'bg-card text-foreground shadow-sheet'
                    : 'text-muted-foreground hover:text-foreground',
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
