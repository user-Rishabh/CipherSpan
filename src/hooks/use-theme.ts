import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'cipherspan-theme'
const THEME_COLORS: Record<Theme, string> = {
  light: '#F7F5EF',
  dark: '#080a09',
}

let currentTheme: Theme = readInitialTheme()
const listeners = new Set<() => void>()

function readInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light'
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return stored === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (theme === 'dark') {
    root.dataset.theme = 'dark'
    root.style.background = THEME_COLORS.dark
  } else {
    delete root.dataset.theme
    root.style.background = THEME_COLORS.light
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', THEME_COLORS[theme])
}

applyTheme(currentTheme)

export function setTheme(next: Theme): void {
  if (next === currentTheme) return
  currentTheme = next
  applyTheme(next)
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Storage may be unavailable in restricted contexts; in-memory theme still applies.
  }
  for (const listener of listeners) listener()
}

export function toggleTheme(): void {
  setTheme(currentTheme === 'light' ? 'dark' : 'light')
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => currentTheme, () => 'light' as Theme)
  return { theme, setTheme, toggleTheme }
}
