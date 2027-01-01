export const ROUTES = {
  /** The first page a visitor sees. */
  landing: '/',
  signIn: '/sign-in',
  privacy: '/privacy',

  overview: '/home',
  scan: '/my-computer',
  drive: '/google-drive',
  /** Everything the scans found, to look at. */
  duplicates: '/duplicates',
  crossDuplicates: '/duplicates/compare',
  /** Files of this computer and of Google Drive together. */
  smartReview: '/review',
  crossStaging: '/review/compare',
  intelligence: '/review/recommendations',
  cleanup: '/remove-duplicates',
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
  '/google-drive/duplicates': ROUTES.duplicates,
  '/google-drive/staging': ROUTES.smartReview,
  '/google-drive/cleanup': ROUTES.cleanup,
  '/duplicates/both': ROUTES.crossDuplicates,
  '/duplicates/google-drive': ROUTES.duplicates,
  '/duplicates/similar-images': ROUTES.duplicates,
  '/duplicates/unverified': ROUTES.duplicates,
  '/review/my-computer': ROUTES.smartReview,
  '/review/google-drive': ROUTES.smartReview,
  '/remove-duplicates/google-drive': ROUTES.cleanup,
  '/staging': ROUTES.smartReview,
  '/staging/google-drive': ROUTES.smartReview,
  '/staging/both': ROUTES.crossStaging,
  '/intelligence': ROUTES.intelligence,
  '/cleanup': ROUTES.cleanup,
  '/cleanup/google-drive': ROUTES.cleanup,
  '/cleanup/history': ROUTES.cleanupHistory,
}

/** Address the landing page had before it became the first page. */
export const OLD_LANDING_ROUTE = '/welcome'
