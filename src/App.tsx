import { createBrowserRouter, RouterProvider } from 'react-router'

import { CleanupPage } from '@/components/cleanup/cleanup-page'
import { OverviewPage } from '@/components/dashboard/overview-page'
import { DriveCleanupPage } from '@/components/drive-cleanup/drive-cleanup-page'
import { DriveDuplicatesPage } from '@/components/drive/drive-duplicates-page'
import { DrivePage } from '@/components/drive/drive-page'
import { DriveStagingPage } from '@/components/drive/drive-staging-page'
import { DuplicatesPage } from '@/components/duplicates/duplicates-page'
import { AppLayout } from '@/components/layout/app-layout'
import { NotFoundPage } from '@/components/layout/not-found-page'
import { RouteError } from '@/components/layout/route-error'
import { ScanPage } from '@/components/scanner/scan-page'
import { SettingsPage } from '@/components/settings/settings-page'
import { StagingPage } from '@/components/staging/staging-page'
import { ROUTES } from '@/lib/routes'

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      {
        // Catches page errors inside the layout, so navigation stays usable.
        errorElement: <RouteError />,
        children: [
          { path: ROUTES.overview, element: <OverviewPage /> },
          { path: ROUTES.scan, element: <ScanPage /> },
          { path: ROUTES.drive, element: <DrivePage /> },
          { path: ROUTES.driveDuplicates, element: <DriveDuplicatesPage /> },
          { path: ROUTES.driveStaging, element: <DriveStagingPage /> },
          { path: ROUTES.driveCleanup, element: <DriveCleanupPage /> },
          { path: ROUTES.duplicates, element: <DuplicatesPage /> },
          { path: ROUTES.staging, element: <StagingPage /> },
          { path: ROUTES.cleanup, element: <CleanupPage /> },
          { path: ROUTES.settings, element: <SettingsPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
