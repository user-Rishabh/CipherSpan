import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { MathUtils, type Group } from 'three'

import { SceneCanvas } from '@/components/three/scene-canvas'

const SHEET: [number, number, number] = [2.3, 2.3, 0.16]

interface BrandSceneProps {
  isStill: boolean
  isPaused: boolean
}

/** The logo as two sheets that share a piece. They breathe apart and come together again. */
function BrandSheets({ isStill }: { isStill: boolean }) {
  const rootRef = useRef<Group>(null)
  const backRef = useRef<Group>(null)
  const frontRef = useRef<Group>(null)

  useFrame(({ clock }) => {
    if (isStill || !rootRef.current || !backRef.current || !frontRef.current) return
    const time = clock.elapsedTime
    const gap = 0.24 + (Math.sin(time * 0.7) + 1) * 0.3
    backRef.current.position.z = -gap
    frontRef.current.position.z = gap
    rootRef.current.rotation.y = -0.5 + Math.sin(time * 0.35) * 0.32
    rootRef.current.rotation.x = 0.28 + MathUtils.clamp(Math.sin(time * 0.5) * 0.08, -1, 1)
  })

  return (
    <group ref={rootRef} rotation={[0.28, -0.5, 0]} scale={1.15}>
      <group ref={backRef} position={[-0.55, 0.55, -0.4]}>
        <RoundedBox args={SHEET} radius={0.075} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial color="#f7f5ef" roughness={0.7} />
        </RoundedBox>
      </group>
      <RoundedBox args={[1.18, 1.18, 0.2]} radius={0.075} smoothness={4} castShadow receiveShadow>
        <meshStandardMaterial color="#8fa588" roughness={0.5} />
      </RoundedBox>
      <group ref={frontRef} position={[0.55, -0.55, 0.4]}>
        <RoundedBox args={SHEET} radius={0.075} smoothness={4} castShadow>
          <meshStandardMaterial
            color="#ffffff"
            roughness={0.4}
            transparent
            opacity={0.2}
            depthWrite={false}
          />
        </RoundedBox>
        {/* Edge of the open sheet, as in the logo. */}
        {(
          [
            [0, 1.1, 2.3, 0.1],
            [0, -1.1, 2.3, 0.1],
            [1.1, 0, 0.1, 2.3],
            [-1.1, 0, 0.1, 2.3],
          ] as const
        ).map(([x, y, width, height]) => (
          <RoundedBox
            key={`${x}:${y}`}
            args={[width, height, 0.18]}
            radius={0.045}
            position={[x, y, 0]}
            castShadow
          >
            <meshStandardMaterial color="#ffffff" roughness={0.6} />
          </RoundedBox>
        ))}
      </group>
    </group>
  )
}

/** Loaded separately, because Three.js is large. */
export default function BrandScene({ isStill, isPaused }: BrandSceneProps) {
  return (
    <SceneCanvas isStill={isStill} isPaused={isPaused}>
      <ambientLight intensity={1.5} />
      <directionalLight position={[-3, 5, 8]} intensity={1.9} castShadow shadow-radius={8} />
      <BrandSheets isStill={isStill} />
    </SceneCanvas>
  )
}
