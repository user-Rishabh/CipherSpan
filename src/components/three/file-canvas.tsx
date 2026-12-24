import { useRef } from 'react'

import { FileScene } from '@/components/three/file-scene'
import { SceneCanvas } from '@/components/three/scene-canvas'
import { usePointer } from '@/components/three/use-pointer'

interface FileCanvasProps {
  isStill: boolean
  isPaused: boolean
}

/** Loaded separately, because Three.js is large. */
export default function FileCanvas({ isStill, isPaused }: FileCanvasProps) {
  const pointerRef = useRef({ x: 0, y: 0 })
  const onMoveRef = useRef((x: number, y: number) => {
    pointerRef.current = { x, y }
  })
  usePointer(onMoveRef, !isStill)

  return (
    <SceneCanvas isStill={isStill} isPaused={isPaused}>
      {() => <FileScene pointerRef={pointerRef} isStill={isStill} />}
    </SceneCanvas>
  )
}
