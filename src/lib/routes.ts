export const ROUTES = {
  /** The first page a visitor sees. */
  landing: '/',
  signIn: '/sign-in',

  overview: '/overview',
  scan: '/local-files',
  drive: '/google-drive',
  duplicates: '/duplicates',
  driveDuplicates: '/duplicates/google-drive',
  crossDuplicates: '/duplicates/both',
  staging: '/staging',
  driveStaging: '/staging/google-drive',
  crossStaging: '/staging/both',
  intelligence: '/intelligence',
  cleanup: '/cleanup',
  driveCleanup: '/cleanup/google-drive',
  cleanupHistory: '/cleanup/history',
  settings: '/settings',
} as const

/** Where a successful sign-in leads. */
export const HOME_ROUTE = ROUTES.overview

/** Addresses used before the redesign. */
export const MOVED_ROUTES: Readonly<Record<string, string>> = {
  '/scan': ROUTES.scan,
  '/google-drive/duplicates': ROUTES.driveDuplicates,
  '/google-drive/staging': ROUTES.driveStaging,
  '/google-drive/cleanup': ROUTES.driveCleanup,
}

/** Address the landing page had before it became the first page. */
export const OLD_LANDING_ROUTE = '/welcome'
