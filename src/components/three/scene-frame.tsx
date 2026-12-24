import { lazy } from 'react'

import { SceneFallback } from '@/components/three/scene-fallback'
import { ThreeFrame } from '@/components/three/three-frame'

const FileCanvas = lazy(() => import('@/components/three/file-canvas'))

/** Floating files beside the sign-in. */
export function SceneFrame({ className }: { className?: string }) {
  return (
    <ThreeFrame className={className} fallback={<SceneFallback className="opacity-60" />}>
      {(options) => <FileCanvas {...options} />}
    </ThreeFrame>
  )
}
