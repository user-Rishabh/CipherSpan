import { QuadraticBezierLine, RoundedBox } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type ComponentRef, type RefObject } from 'react'
import { MathUtils, Vector3, type Group } from 'three'

import { getFileTexture } from '@/components/three/file-texture'
import { SCENE_FILES, type SceneFile } from '@/components/three/scene-data'

const CARD: [number, number, number] = [1.12, 1.48, 0.07]
/** Size of the whole arrangement, used to fit it into any canvas. */
const SCENE_WIDTH = 7.2
const SCENE_HEIGHT = 7
/** A frame after a pause must not make everything jump. */
const MAX_DELTA = 1 / 20

type FileGroups = RefObject<Map<string, Group>>

interface FileCardProps {
  file: SceneFile
  index: number
  isStill: boolean
  groups: FileGroups
}

function FileCard({ file, index, isStill, groups }: FileCardProps) {
  const isGrouped = file.role !== 'single'

  useFrame(({ clock }) => {
    const group = groups.current.get(file.id)
    if (!group || isStill) return
    const time = clock.elapsedTime
    const phase = index * 1.7
    group.position.y = file.position[1] + Math.sin(time * 0.55 + phase) * 0.07
    group.rotation.y = file.tilt[1] + Math.sin(time * 0.4 + phase) * 0.035
  })

  return (
    <group
      ref={(group) => {
        if (group) groups.current.set(file.id, group)
        else groups.current.delete(file.id)
      }}
      position={[...file.position]}
      rotation={[...file.tilt]}
    >
      <RoundedBox args={CARD} radius={0.035} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color="#ffffff" roughness={0.75} />
      </RoundedBox>
      <mesh position={[0, 0, CARD[2] / 2 + 0.002]} receiveShadow>
        <planeGeometry args={[CARD[0] - 0.1, CARD[1] - 0.1]} />
        <meshStandardMaterial map={getFileTexture(file.pattern, isGrouped)} roughness={0.85} />
      </mesh>
      {file.role === 'master' && (
        <mesh position={[CARD[0] / 2 - 0.02, CARD[1] / 2 - 0.02, 0.06]} castShadow>
          <sphereGeometry args={[0.11, 24, 16]} />
          <meshStandardMaterial color="#71866b" roughness={0.45} />
        </mesh>
      )}
    </group>
  )
}

const start = new Vector3()
const end = new Vector3()
const middle = new Vector3()

/** Joins a copy to its master and follows both. */
function RelationLine({
  copy,
  master,
  groups,
}: {
  copy: SceneFile
  master: SceneFile
  groups: FileGroups
}) {
  const line = useRef<ComponentRef<typeof QuadraticBezierLine>>(null)
  const node = useRef<Group>(null)

  useFrame(() => {
    const from = groups.current.get(master.id)
    const to = groups.current.get(copy.id)
    if (!from || !to || !line.current) return
    start.copy(from.position)
    start.z -= 0.06
    end.copy(to.position)
    end.z -= 0.06
    middle.addVectors(start, end).multiplyScalar(0.5)
    middle.z -= 0.5
    line.current.setPoints(start, end, middle)
    if (node.current) {
      // The point halfway along the curve.
      node.current.position.set(
        (start.x + end.x) / 4 + middle.x / 2,
        (start.y + end.y) / 4 + middle.y / 2,
        (start.z + end.z) / 4 + middle.z / 2,
      )
    }
  })

  return (
    <>
      <QuadraticBezierLine
        ref={line}
        start={[...master.position]}
        end={[...copy.position]}
        color="#71866b"
        lineWidth={1.6}
      />
      <group ref={node}>
        <mesh>
          <sphereGeometry args={[0.065, 16, 12]} />
          <meshStandardMaterial color="#71866b" roughness={0.5} />
        </mesh>
      </group>
    </>
  )
}

interface FileSceneProps {
  /** Shows the files without any motion. */
  isStill: boolean
  /** Pointer position on the page, from -1 to 1. */
  pointerRef: RefObject<{ x: number; y: number }>
}

/** Floating files. Lines join the ones with identical content. */
export function FileScene({ pointerRef, isStill }: FileSceneProps) {
  const root = useRef<Group>(null)
  const groups = useRef(new Map<string, Group>())
  const invalidate = useThree((state) => state.invalidate)
  const viewport = useThree((state) => state.viewport)
  const scale = Math.min(viewport.width / SCENE_WIDTH, viewport.height / SCENE_HEIGHT, 1.15)

  // The lines need a second frame, after the files have been placed.
  useEffect(() => {
    if (isStill) invalidate(2)
  }, [isStill, scale, invalidate])

  useFrame((_, frameDelta) => {
    if (!root.current || isStill) return
    const delta = Math.min(frameDelta, MAX_DELTA)
    const { rotation } = root.current
    rotation.y = MathUtils.damp(rotation.y, pointerRef.current.x * 0.16, 2.5, delta)
    rotation.x = MathUtils.damp(rotation.x, -pointerRef.current.y * 0.1, 2.5, delta)
  })

  return (
    <>
      <ambientLight intensity={2.1} color="#fbfcff" />
      <directionalLight
        position={[-2.2, 4.5, 10]}
        intensity={1.35}
        color="#fffaf2"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={14}
        shadow-blurSamples={20}
        shadow-bias={-0.0006}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      <group ref={root} scale={scale} position={[0, -0.35 * scale, 0]}>
        {SCENE_FILES.map((file, index) => (
          <FileCard key={file.id} file={file} index={index} isStill={isStill} groups={groups} />
        ))}
        {SCENE_FILES.filter(({ role }) => role === 'copy').map((copy) => {
          const master = SCENE_FILES.find(
            ({ pattern, role }) => pattern === copy.pattern && role === 'master',
          )
          return (
            master && <RelationLine key={copy.id} copy={copy} master={master} groups={groups} />
          )
        })}
      </group>
      {/* An invisible wall that only catches the shadows, so the files seem to float on the page. */}
      <mesh position={[0, 0, -1.7]} receiveShadow>
        <planeGeometry args={[40, 30]} />
        <shadowMaterial opacity={0.075} color="#3a3f35" />
      </mesh>
    </>
  )
}
