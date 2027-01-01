import { beforeEach, describe, expect, it, vi } from 'vitest'

const storage = new Map<string, string>()
const dataset: Record<string, string> = {}
const style: Record<string, string> = {}
const metaAttrs = new Map<string, string>([['content', '#F7F5EF']])

vi.stubGlobal('window', {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  },
})

vi.stubGlobal('document', {
  documentElement: { dataset, style },
  querySelector: (selector: string) =>
    selector === 'meta[name="theme-color"]'
      ? { setAttribute: (name: string, value: string) => metaAttrs.set(name, value) }
      : null,
})

describe('useTheme', () => {
  beforeEach(() => {
    storage.clear()
    delete dataset.theme
    style.background = ''
    metaAttrs.set('content', '#F7F5EF')
  })

  it('defaults to light theme and toggles between light and dark', async () => {
    vi.resetModules()
    const { setTheme, toggleTheme } = await import('@/hooks/use-theme')

    setTheme('light')
    expect(dataset.theme).toBeUndefined()
    expect(metaAttrs.get('content')).toBe('#F7F5EF')

    toggleTheme()
    expect(dataset.theme).toBe('dark')
    expect(style.background).toBe('#080a09')
    expect(metaAttrs.get('content')).toBe('#080a09')
    expect(storage.get('cipherspan-theme')).toBe('dark')

    toggleTheme()
    expect(dataset.theme).toBeUndefined()
    expect(style.background).toBe('#F7F5EF')
    expect(metaAttrs.get('content')).toBe('#F7F5EF')
    expect(storage.get('cipherspan-theme')).toBe('light')
  })
})
