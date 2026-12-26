import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'

import { AppLayout } from '@/components/layout/app-layout'
import { NotFoundPage } from '@/components/layout/not-found-page'
import { PageLoader } from '@/components/layout/page-loader'
import { RouteError } from '@/components/layout/route-error'
import { SignInPage } from '@/components/sign-in/sign-in-page'
import { MOVED_ROUTES, OLD_LANDING_ROUTE, ROUTES } from '@/lib/routes'

/** Loads a page when it is first opened. */
function page(path: string, load: () => Promise<ComponentType>) {
  return { path, lazy: async () => ({ Component: await load() }) }
}

const APP_PAGES = [
  page(ROUTES.overview, () =>
    import('@/components/dashboard/overview-page').then((module) => module.OverviewPage),
  ),
  page(ROUTES.scan, () =>
    import('@/components/scanner/scan-page').then((module) => module.ScanPage),
  ),
  page(ROUTES.drive, () =>
    import('@/components/drive/drive-page').then((module) => module.DrivePage),
  ),
  page(ROUTES.duplicates, () =>
    import('@/components/duplicates/duplicates-page').then((module) => module.DuplicatesPage),
  ),
  page(ROUTES.driveDuplicates, () =>
    import('@/components/drive/drive-duplicates-page').then((module) => module.DriveDuplicatesPage),
  ),
  page(ROUTES.crossDuplicates, () =>
    import('@/components/cross-environment/cross-duplicates-page').then(
      (module) => module.CrossDuplicatesPage,
    ),
  ),
  page(ROUTES.crossStaging, () =>
    import('@/components/cross-environment/cross-staging-page').then(
      (module) => module.CrossStagingPage,
    ),
  ),
  page(ROUTES.smartReview, () =>
    import('@/components/review/smart-review-page').then((module) => module.SmartReviewPage),
  ),
  page(ROUTES.staging, () =>
    import('@/components/staging/staging-page').then((module) => module.StagingPage),
  ),
  page(ROUTES.driveStaging, () =>
    import('@/components/drive/drive-staging-page').then((module) => module.DriveStagingPage),
  ),
  page(ROUTES.intelligence, () =>
    import('@/components/intelligence/intelligence-page').then((module) => module.IntelligencePage),
  ),
  page(ROUTES.cleanup, () =>
    import('@/components/cleanup/cleanup-page').then((module) => module.CleanupPage),
  ),
  page(ROUTES.driveCleanup, () =>
    import('@/components/drive-cleanup/drive-cleanup-page').then(
      (module) => module.DriveCleanupPage,
    ),
  ),
  page(ROUTES.cleanupHistory, () =>
    import('@/components/cleanup/cleanup-history-page').then((module) => module.CleanupHistoryPage),
  ),
  page(ROUTES.help, () => import('@/components/help/help-page').then((module) => module.HelpPage)),
  page(ROUTES.settings, () =>
    import('@/components/settings/settings-page').then((module) => module.SettingsPage),
  ),
]

const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    HydrateFallback: PageLoader,
    children: [
      { path: ROUTES.signIn, element: <SignInPage /> },
      page(ROUTES.landing, () =>
        import('@/components/landing/landing-page').then((module) => module.LandingPage),
      ),
      {
        path: OLD_LANDING_ROUTE,
        element: <Navigate to={ROUTES.landing} replace />,
      },
      {
        element: <AppLayout />,
        children: [
          {
            // Catches page errors inside the layout, so navigation stays usable.
            errorElement: <RouteError />,
            children: [
              ...APP_PAGES,
              ...Object.entries(MOVED_ROUTES).map(([path, to]) => ({
                path,
                element: <Navigate to={to} replace />,
              })),
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
