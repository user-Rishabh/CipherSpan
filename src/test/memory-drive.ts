import { expect } from 'vitest'

import { apiError, driveFile, json, TOKEN } from '@/test/fake-google'

export type Raw = Record<string, unknown>
type Reply = Response | Promise<Response | null> | null
type Handler = (fileId: string, method: string) => Reply

export function raw(id: string, content = '1', changes: Raw = {}): Raw {
  return {
    ...driveFile(id, {
      md5Checksum: content.repeat(32),
      sha256Checksum: content.repeat(64),
      ...changes,
    }),
    capabilities: { canTrash: true },
  }
}

/** A Drive that exists only in memory. It refuses everything except reading and trashing. */
export function createMemoryDrive(files: readonly Raw[]) {
  const state = new Map(files.map((file) => [String(file.id), { ...file }]))
  const calls: { method: string; id: string }[] = []
  const hook: { before?: Handler; after?: Handler } = {}

  const fetcher = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input))
    const method = init.method ?? 'GET'
    const id = decodeURIComponent(url.pathname.split('/files/')[1] ?? '')
    calls.push({ method, id })
    expect(new Headers(init.headers).get('Authorization')).toBe(`Bearer ${TOKEN}`)
    const early = await hook.before?.(id, method)
    if (early) return early
    init.signal?.throwIfAborted()
    const file = state.get(id)
    if (!file) return apiError(404, 'notFound')
    if (method === 'PATCH') {
      expect(JSON.parse(String(init.body))).toEqual({ trashed: true })
      expect(url.searchParams.has('supportsAllDrives')).toBe(false)
      if (file.driveId) return apiError(404, 'notFound')
      file.trashed = true
    } else if (method !== 'GET') {
      throw new Error(`Forbidden method ${method}`)
    }
    return (await hook.after?.(id, method)) ?? json(file)
  }
  return {
    state,
    calls,
    hook,
    fetcher: fetcher as typeof fetch,
    patch: (id: string, changes: Raw) => state.set(id, { ...state.get(id), ...changes }),
    trashed: () => [...state.values()].filter((file) => file.trashed).map((file) => file.id),
    patches: () => calls.filter(({ method }) => method === 'PATCH').map(({ id }) => id),
  }
}
