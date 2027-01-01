import { useState } from 'react'
import { Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router'

import { WelcomeGuide } from '@/components/help/welcome-guide'
import { Sidebar } from '@/components/layout/sidebar'
import { TopBar } from '@/components/layout/top-bar'
import { PwaBanners } from '@/components/pwa/pwa-banners'
import { useHasSession } from '@/hooks/use-session'
import { ROUTES } from '@/lib/routes'
import { hasSeenWelcome, markWelcomeSeen } from '@/lib/welcome'

/** Frame of all pages behind the sign-in. */
export function AppLayout() {
  const hasSession = useHasSession()
  const { pathname } = useLocation()
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(() => !hasSeenWelcome())
  const [hadSession] = useState(hasSession)
  if (!hasSession) {
    // After a sign-out, the next person must not land on the page of the previous one. Only
    // somebody who opened this address without being signed in gets back to it.
    const state = hadSession ? null : { from: pathname }
    return <Navigate to={ROUTES.signIn} replace state={state} />
  }

  return (
    <div className="min-h-svh lg:pl-62">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-card px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-62 lg:block">
        <Sidebar />
      </aside>
      <TopBar />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-[76rem] px-4 pt-8 pb-16 outline-none sm:px-8 lg:pt-10"
      >
        <PwaBanners />
        <Outlet />
      </main>
      <ScrollRestoration />
      <WelcomeGuide
        open={isWelcomeOpen}
        onClose={() => {
          markWelcomeSeen()
          setIsWelcomeOpen(false)
        }}
      />
    </div>
  )
}
