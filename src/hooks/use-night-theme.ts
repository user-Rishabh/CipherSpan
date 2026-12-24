import { useLayoutEffect } from 'react'

/**
 * Uses the dark theme while a public page is open. The class is on the root element, so that it
 * also covers the area behind the page. `index.html` sets it before the first paint.
 */
export function useNightTheme(): void {
  useLayoutEffect(() => {
    const { classList } = document.documentElement
    classList.add('night')
    return () => classList.remove('night')
  }, [])
}
