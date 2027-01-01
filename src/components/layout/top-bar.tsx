import {
  ChevronDown,
  CircleHelp,
  Cloud,
  LoaderCircle,
  LogOut,
  Settings,
  UserRound,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { Link, useLocation } from 'react-router'

import { MobileMenu } from '@/components/layout/mobile-header'
import { isInSection, NAV_ITEMS } from '@/components/layout/navigation'
import { ConnectionLabel } from '@/components/scanner/connection-label'
import { useActivity } from '@/hooks/use-activity'
import { useIsCleaning } from '@/hooks/use-cleanup'
import { useIsCleaningDrive } from '@/hooks/use-drive-cleanup'
import { useFileSources } from '@/hooks/use-file-sources'
import { signOut } from '@/hooks/account'
import { useOwner } from '@/hooks/use-session'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { ROUTES } from '@/lib/routes'

const itemClass =
  'flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-disabled:cursor-default data-disabled:text-muted-foreground data-highlighted:bg-muted'

function AccountMenu() {
  const owner = useOwner()
  const isGuest = owner?.kind !== 'google'
  const email = isGuest ? null : owner.email
  const isCleaningLocal = useIsCleaning()
  const isCleaning = useIsCleaningDrive() || isCleaningLocal
  const name = isGuest ? 'No account' : (email ?? 'Google account')

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex h-9 items-center gap-2 rounded-md pr-2 pl-1.5 text-sm font-medium outline-none hover:bg-foreground/5 focus-visible:ring-[3px] focus-visible:ring-ring/50">
        <span className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground uppercase">
          {email ? email.charAt(0) : <UserRound className="size-3.5" aria-hidden />}
        </span>
        <span className="max-w-44 truncate max-sm:sr-only">{name}</span>
        <ChevronDown className="size-3.5 text-subtle" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 w-64 animate-fade-in rounded-lg border bg-popover p-1.5 shadow-lifted"
        >
          <DropdownMenu.Label className="px-2.5 pt-1.5 pb-2.5 text-sm">
            <span className="block font-medium break-all">{name}</span>
            <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted-foreground">
              {isGuest
                ? 'Your activity is kept only until you close this tab.'
                : 'You stay signed in until you sign out, reload or close this page.'}
            </span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="mx-1 mb-1.5 h-px bg-border" />
          <DropdownMenu.Item asChild>
            <Link to={ROUTES.settings} className={itemClass}>
              <Settings className="size-4 text-subtle" aria-hidden />
              Settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item className={itemClass} disabled={isCleaning} onSelect={signOut}>
            <LogOut className="size-4 text-subtle" aria-hidden />
            {isCleaning ? 'Wait until files are removed' : 'Sign Out'}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export function TopBar() {
  const { pathname } = useLocation()
  const section = NAV_ITEMS.find((item) => isInSection(item, pathname))
  const activity = useActivity()
  const drive = useFileSources().find((source) => source.kind === 'google-drive')

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="flex h-14 items-center gap-2 px-4 sm:px-8">
        <MobileMenu />
        <div className="min-w-0 flex-1 text-sm font-medium text-muted-foreground" role="status">
          {activity ? (
            <Link
              to={activity.to}
              className="inline-flex max-w-full items-center gap-2 rounded-md text-foreground outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />
              <span className="truncate">{activity.label}</span>
            </Link>
          ) : (
            <span className="block truncate">
              {section?.label ?? (pathname === ROUTES.help ? 'Help' : null)}
            </span>
          )}
        </div>
        {drive && (
          <Link
            to={ROUTES.drive}
            aria-label="Google Drive connection"
            className="flex h-8 items-center gap-2 rounded-full border border-border bg-card px-3 text-xs font-medium shadow-[0_1px_1px_rgb(36_41_35/0.03)] transition-colors outline-none hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:hidden"
          >
            <Cloud className="size-3.5 text-subtle" aria-hidden />
            <ConnectionLabel status={drive.connection.status} />
          </Link>
        )}
        <ThemeToggle />
        <Link
          to={ROUTES.help}
          className="flex h-9 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <CircleHelp className="size-4" aria-hidden />
          <span className="max-md:sr-only">Help</span>
        </Link>
        <AccountMenu />
      </div>
    </header>
  )
}
