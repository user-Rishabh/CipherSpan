import { useEffect, type RefObject } from 'react'

/** Follows the mouse over the whole page. `onMove` gets values from -1 to 1. */
export function usePointer(
  onMoveRef: RefObject<(x: number, y: number) => void>,
  isEnabled: boolean,
): void {
  useEffect(() => {
    if (!isEnabled) return
    const track = ({ clientX, clientY, pointerType }: PointerEvent) => {
      // A finger scrolls the page. Following it would be distracting.
      if (pointerType === 'touch') return
      onMoveRef.current(
        (clientX / window.innerWidth) * 2 - 1,
        1 - (clientY / window.innerHeight) * 2,
      )
    }
    window.addEventListener('pointermove', track, { passive: true })
    return () => window.removeEventListener('pointermove', track)
  }, [onMoveRef, isEnabled])
}
