import { Outlet, ScrollRestoration } from 'react-router'

import { MobileHeader } from '@/components/layout/mobile-header'
import { Sidebar } from '@/components/layout/sidebar'

export function AppLayout() {
  return (
    <div className="min-h-svh lg:pl-60">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-card px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 border-r border-sidebar-border lg:block">
        <Sidebar />
      </aside>
      <MobileHeader />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-8 outline-none sm:px-8 lg:py-12"
      >
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  )
}
