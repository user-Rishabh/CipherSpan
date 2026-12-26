import { beforeEach, describe, expect, it, vi } from 'vitest'

const values = new Map<string, string>()
vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => values.set(key, value),
  removeItem: (key: string) => values.delete(key),
})

/** Loads the module as a freshly opened page would. */
async function openPage() {
  vi.resetModules()
  return import('@/lib/owner')
}

beforeEach(() => values.clear())

describe('owner', () => {
  it('forgets a Google account when the page is loaded again, and stores nothing of it', async () => {
    const page = await openPage()
    const owner = page.createGoogleOwner('1001', 'x@example.com')
    if (owner?.kind !== 'google') throw new Error('No owner')
    page.setGoogleOwner(owner)
    expect(page.getOwnerId()).toBe('google:1001')
    expect([...values]).toEqual([])
    expect((await openPage()).getOwner()).toBeNull()
  })

  it('keeps a guest across a reload, and forgets it after leaving', async () => {
    const page = await openPage()
    page.startAsGuest()
    const id = page.getOwnerId()
    expect(id).toMatch(/^guest:/)
    const reloaded = await openPage()
    expect(reloaded.getOwnerId()).toBe(id)
    reloaded.clearOwner()
    expect((await openPage()).getOwner()).toBeNull()
  })

  it.each(['google:1001', '1001', '../google:1001', 'guest:x', ''])(
    'ignores the forged value "%s" in the tab',
    async (value) => {
      values.set('cipherspan-guest', value)
      expect((await openPage()).getOwner()).toBeNull()
    },
  )

  it('tells a guest who goes on with an account from everybody else', async () => {
    const { isSamePerson } = await openPage()
    expect(isSamePerson('google:1001', 'guest:a')).toBe(true)
    for (const [next, previous] of [
      ['google:2002', 'google:1001'],
      ['google:1001', null],
      ['guest:b', 'guest:a'],
      ['guest:b', 'google:1001'],
      [null, 'guest:a'],
      [null, 'google:1001'],
    ] as const) {
      expect(isSamePerson(next, previous)).toBe(false)
    }
  })

  it.each(['', 'a/b', 'a b', '1:2'])('refuses the account ID "%s"', async (id) => {
    expect((await openPage()).createGoogleOwner(id, 'x@example.com')).toBeNull()
  })
})
