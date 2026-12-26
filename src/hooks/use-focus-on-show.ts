import { useEffect, useRef } from 'react'

/**
 * For the heading of a screen that takes the place of another one. The button that had the focus
 * is gone then, so the focus moves here and screen readers read the new heading.
 */
export function useFocusOnShow<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const { activeElement } = document
    if (!activeElement || activeElement === document.body) ref.current?.focus()
  }, [])
  return ref
}
