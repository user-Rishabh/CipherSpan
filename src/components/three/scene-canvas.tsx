import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useRef, useState, type ReactNode } from 'react'
import type { Camera, Object3D, Scene, Texture, WebGLRenderer } from 'three'

/** Sharp enough for screens with a high pixel density, at about half the work of 2. */
const MAX_DPR = 1.5
const MIN_DPR = 0.75

interface SceneCanvasProps {
  /** Draws only when something asks for it, for users who prefer reduced motion. */
  isStill: boolean
  /** Set while the scene cannot be seen, so that it uses no power. */
  isPaused: boolean
  /** Textures that appear only later. */
  getTextures?: () => readonly Texture[]
  /** Gets told when everything is prepared and the scene becomes visible. */
  children: (isReady: boolean) => ReactNode
}

/** Draws one frame with all hidden objects, so that the graphics card has everything. */
function drawEverything(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
  const changed: { object: Object3D; visible: boolean; frustumCulled: boolean }[] = []
  scene.traverse((object) => {
    const { visible, frustumCulled } = object
    if (visible && !frustumCulled) return
    changed.push({ object, visible, frustumCulled })
    object.visible = true
    object.frustumCulled = false
  })
  gl.render(scene, camera)
  changed.forEach(({ object, ...before }) => Object.assign(object, before))
}

/**
 * Prepares all materials and textures while the canvas is still hidden, also of objects that
 * appear later. Otherwise the animation would stop for a moment when they are first drawn.
 */
function WarmUp({
  getTextures,
  onReady,
}: Pick<SceneCanvasProps, 'getTextures'> & { onReady: () => void }) {
  const hasStartedRef = useRef(false)
  const invalidate = useThree((state) => state.invalidate)
  useFrame(({ gl, scene, camera }) => {
    // The light is set up in the first frame, and the materials depend on it.
    if (hasStartedRef.current || !scene.environment) return
    hasStartedRef.current = true
    getTextures?.().forEach((texture) => gl.initTexture(texture))
    const finish = () => {
      drawEverything(gl, scene, camera)
      onReady()
      invalidate()
    }
    gl.compileAsync(scene, camera).then(finish, finish)
  })
  return null
}

/** Settings that all 3D scenes share. Import it only from code that is loaded on demand. */
export function SceneCanvas({ isStill, isPaused, getTextures, children }: SceneCanvasProps) {
  const [isReady, setIsReady] = useState(false)
  const [maxDpr, setMaxDpr] = useState(MAX_DPR)
  return (
    <Canvas
      flat
      dpr={[Math.min(1, maxDpr), maxDpr]}
      frameloop={isPaused ? 'never' : isStill ? 'demand' : 'always'}
      camera={{ position: [0, 0, 11], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      className="transition-opacity duration-500"
      style={{ opacity: isReady ? 1 : 0 }}
      resize={{ scroll: false }}
    >
      {children(isReady)}
      <WarmUp getTextures={getTextures} onReady={() => setIsReady(true)} />
      {/* Draws fewer pixels on computers that cannot keep up. */}
      {isReady && !isStill && (
        <PerformanceMonitor
          onDecline={() => setMaxDpr((current) => Math.max(MIN_DPR, current - 0.25))}
        />
      )}
    </Canvas>
  )
}
