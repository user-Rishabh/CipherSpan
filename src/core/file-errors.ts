export type FileErrorReason = 'permission-denied' | 'not-found' | 'unreadable'

/** Classifies the errors browsers raise when a file or folder cannot be read. */
export function classifyFileError(error: unknown): FileErrorReason {
  // DOMException is not an Error in every environment.
  const name = error instanceof Error || error instanceof DOMException ? error.name : null
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'permission-denied'
    case 'NotFoundError':
      return 'not-found'
    default:
      return 'unreadable'
  }
}
