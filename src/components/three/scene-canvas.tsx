import { Canvas } from '@react-three/fiber'
import { useState, type ReactNode } from 'react'

interface SceneCanvasProps {
  /** Draws only when something asks for it, for users who prefer reduced motion. */
  isStill: boolean
  /** Set while the scene cannot be seen, so that it uses no power. */
  isPaused: boolean
  children: ReactNode
}

/** Settings that all 3D scenes share. Import it only from code that is loaded on demand. */
export function SceneCanvas({ isStill, isPaused, children }: SceneCanvasProps) {
  const [isReady, setIsReady] = useState(false)
  return (
    <Canvas
      flat
      shadows="variance"
      dpr={[1, 1.75]}
      frameloop={isPaused ? 'never' : isStill ? 'demand' : 'always'}
      camera={{ position: [0, 0, 11], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      className="transition-opacity duration-500"
      style={{ opacity: isReady ? 1 : 0 }}
      onCreated={() => setIsReady(true)}
      resize={{ scroll: false }}
    >
      {children}
    </Canvas>
  )
}
