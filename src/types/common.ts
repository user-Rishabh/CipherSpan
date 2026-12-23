/** ISO 8601 timestamp. Kept as a string so records serialise without conversion. */
export type IsoDateString = string

/** State of data that is read asynchronously, such as saved scan history. */
export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }
