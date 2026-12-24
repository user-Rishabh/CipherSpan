import { Environment, Lightformer } from '@react-three/drei'
import { memo } from 'react'

/**
 * Light of all scenes: long softboxes that draw bright edges on dark glass. Loads no files.
 * Rendering it again would work out all reflections again, so it never does.
 */
export const StudioLight = memo(function StudioLight() {
  return (
    <>
      <ambientLight intensity={1.1} color="#eef5ea" />
      <directionalLight position={[-3, 6, 8]} intensity={1.6} color="#f4fff0" />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={3.2}
          color="#f3fff0"
          position={[0, 6, 3]}
          rotation-x={Math.PI / 2}
          scale={[12, 3, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#c4f0b5"
          position={[-7, 1, 2]}
          rotation-y={Math.PI / 2}
          scale={[8, 2, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.4}
          color="#dfe9ff"
          position={[7, -1, 3]}
          rotation-y={-Math.PI / 2}
          scale={[8, 1.5, 1]}
        />
      </Environment>
    </>
  )
})
