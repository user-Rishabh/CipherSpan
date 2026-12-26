export const ROUTES = {
  /** The first page a visitor sees. */
  landing: '/',
  signIn: '/sign-in',

  overview: '/home',
  scan: '/my-computer',
  drive: '/google-drive',
  duplicates: '/duplicates',
  driveDuplicates: '/duplicates/google-drive',
  crossDuplicates: '/duplicates/compare',
  /** Files of this computer and of Google Drive together. */
  smartReview: '/review',
  staging: '/review/my-computer',
  driveStaging: '/review/google-drive',
  crossStaging: '/review/compare',
  intelligence: '/review/recommendations',
  cleanup: '/remove-duplicates',
  driveCleanup: '/remove-duplicates/google-drive',
  cleanupHistory: '/activity',
  settings: '/settings',
  help: '/help',
} as const

/** Where a successful sign-in leads. */
export const HOME_ROUTE = ROUTES.overview

/** Addresses used by earlier versions, so that bookmarks keep working. */
export const MOVED_ROUTES: Readonly<Record<string, string>> = {
  '/overview': ROUTES.overview,
  '/scan': ROUTES.scan,
  '/local-files': ROUTES.scan,
  '/google-drive/duplicates': ROUTES.driveDuplicates,
  '/google-drive/staging': ROUTES.driveStaging,
  '/google-drive/cleanup': ROUTES.driveCleanup,
  '/duplicates/both': ROUTES.crossDuplicates,
  '/staging': ROUTES.staging,
  '/staging/google-drive': ROUTES.driveStaging,
  '/staging/both': ROUTES.crossStaging,
  '/intelligence': ROUTES.intelligence,
  '/cleanup': ROUTES.cleanup,
  '/cleanup/google-drive': ROUTES.driveCleanup,
  '/cleanup/history': ROUTES.cleanupHistory,
}

/** Address the landing page had before it became the first page. */
export const OLD_LANDING_ROUTE = '/welcome'
