import { Link } from 'react-router'

import { Brand } from '@/components/layout/brand-mark'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/lib/routes'

export const SECTIONS = [
  { id: 'comparison', label: 'How it compares' },
  { id: 'cleanup', label: 'Safe removal' },
  { id: 'privacy', label: 'Privacy' },
] as const

const linkClass =
  'rounded-md px-3 py-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50'

export function LandingHeader() {
  return (
    <header className="pointer-events-none sticky top-0 z-40 -mb-20 h-20 px-3 pt-3 sm:px-5">
      <div className="edge-light pointer-events-auto mx-auto flex h-15 max-w-[76rem] items-center gap-6 rounded-lg border border-border bg-card pr-3 pl-4 sm:pl-5">
        <Link
          to={ROUTES.landing}
          className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Brand />
        </Link>
        <nav aria-label="Main" className="flex-1 max-md:hidden">
          <ul className="flex justify-center">
            {SECTIONS.map(({ id, label }) => (
              <li key={id}>
                <a href={`#${id}`} className={linkClass}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Link to={ROUTES.signIn} className={linkClass}>
            Sign In
          </Link>
          <Button asChild variant="ink" className="max-sm:hidden">
            <Link to={ROUTES.signIn}>Get Started</Link>
          </Button>
        </div>
      </div>
    </header>
  )
}
