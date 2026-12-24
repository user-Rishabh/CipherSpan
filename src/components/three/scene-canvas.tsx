import { Canvas } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'

import { FileScene, type FileSceneProps } from '@/components/three/file-scene'

interface SceneCanvasProps extends Omit<FileSceneProps, 'pointer'> {
  /** Set while the scene cannot be seen, so that it uses no power. */
  isPaused: boolean
}

/** Entry of the 3D code. Loaded separately, because Three.js is large. */
export default function SceneCanvas({ isPaused, ...scene }: SceneCanvasProps) {
  const pointer = useRef({ x: 0, y: 0 })
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    if (scene.isStill) return
    const track = ({ clientX, clientY, pointerType }: PointerEvent) => {
      // A finger scrolls the page. Following it would be distracting.
      if (pointerType === 'touch') return
      pointer.current.x = (clientX / window.innerWidth) * 2 - 1
      pointer.current.y = 1 - (clientY / window.innerHeight) * 2
    }
    window.addEventListener('pointermove', track, { passive: true })
    return () => window.removeEventListener('pointermove', track)
  }, [scene.isStill])

  return (
    <Canvas
      flat
      shadows="variance"
      dpr={[1, 1.75]}
      frameloop={isPaused ? 'never' : scene.isStill ? 'demand' : 'always'}
      camera={{ position: [0, 0, 11], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      className="transition-opacity duration-500"
      style={{ opacity: isReady ? 1 : 0 }}
      onCreated={() => setIsReady(true)}
      // Lets a touch on the scene scroll the page.
      resize={{ scroll: false }}
    >
      <FileScene pointer={pointer} {...scene} />
    </Canvas>
  )
}
