export const ROUTES = {
  /** Marketing page. Reachable, but not the entry page yet. */
  landing: '/welcome',
  signIn: '/sign-in',

  overview: '/overview',
  scan: '/local-files',
  drive: '/google-drive',
  duplicates: '/duplicates',
  driveDuplicates: '/duplicates/google-drive',
  staging: '/staging',
  driveStaging: '/staging/google-drive',
  intelligence: '/intelligence',
  cleanup: '/cleanup',
  driveCleanup: '/cleanup/google-drive',
  cleanupHistory: '/cleanup/history',
  settings: '/settings',
} as const

/**
 * Where a visitor lands on "/". To put the marketing page first, change this to
 * `ROUTES.landing`. Its buttons already lead to the sign-in, and that to the overview.
 */
export const ENTRY_ROUTE = ROUTES.signIn

/** Where a successful sign-in leads. */
export const HOME_ROUTE = ROUTES.overview

/** Addresses used before the redesign. */
export const MOVED_ROUTES: Readonly<Record<string, string>> = {
  '/scan': ROUTES.scan,
  '/google-drive/duplicates': ROUTES.driveDuplicates,
  '/google-drive/staging': ROUTES.driveStaging,
  '/google-drive/cleanup': ROUTES.driveCleanup,
}
