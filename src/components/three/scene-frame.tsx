import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'

import { SceneFallback } from '@/components/three/scene-fallback'
import { usePrefersReducedMotion } from '@/hooks/use-reduced-motion'
import { cn } from '@/lib/utils'

const SceneCanvas = lazy(() => import('@/components/three/scene-canvas'))

/** Shows the drawing if the 3D code cannot be loaded or fails while running. */
class SceneBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  override render() {
    return this.state.hasFailed ? <SceneFallback /> : this.props.children
  }
}

let isSupported: boolean | null = null

/** Asks once. Skips 3D where the user is saving data. */
function canShow3D(): boolean {
  if (isSupported === null) {
    const { connection } = navigator as { connection?: { saveData?: boolean } }
    const context =
      connection?.saveData === true ? null : document.createElement('canvas').getContext('webgl2')
    isSupported = context !== null
    // Browsers allow only a few contexts, so this one is given back at once.
    context?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return isSupported
}

interface SceneFrameProps {
  isGathered?: boolean
  isInteractive?: boolean
  hasStorage?: boolean
  className?: string
}

/** The illustration of floating files. Decorative: the text beside it says the same. */
export function SceneFrame({
  isGathered = false,
  isInteractive = false,
  hasStorage = false,
  className,
}: SceneFrameProps) {
  const frame = useRef<HTMLDivElement>(null)
  const [isVisible, setIsVisible] = useState(true)
  const isStill = usePrefersReducedMotion()
  const [has3D] = useState(canShow3D)

  useEffect(() => {
    if (!frame.current) return
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry?.isIntersecting ?? true))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={frame} className={cn(
        // Shadows fade out instead of ending at the edge of the canvas.
        'relative [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent),linear-gradient(to_bottom,transparent,black_4%,black_94%,transparent)]',
        className,
      )} aria-hidden>
      {has3D ? (
        <SceneBoundary>
          <Suspense fallback={<SceneFallback className="opacity-60" />}>
            <SceneCanvas
              isGathered={isGathered}
              isInteractive={isInteractive}
              hasStorage={hasStorage}
              isStill={isStill}
              isPaused={!isVisible}
            />
          </Suspense>
        </SceneBoundary>
      ) : (
        <SceneFallback />
      )}
    </div>
  )
}
