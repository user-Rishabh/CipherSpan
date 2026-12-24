import { QuadraticBezierLine, RoundedBox } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type ComponentRef, type RefObject } from 'react'
import { MathUtils, Vector3, type Group } from 'three'

import { getFileTexture } from '@/components/three/file-texture'
import {
  getGatheredPosition,
  SCENE_FILES,
  type Point,
  type SceneFile,
} from '@/components/three/scene-data'

const CARD: [number, number, number] = [1.12, 1.48, 0.07]
/** Size of the whole arrangement, used to fit it into any canvas. */
const SCENE_WIDTH = 7.2
const SCENE_HEIGHT = 7
const SCENE_HEIGHT_WITH_STORAGE = 8.6
/** A frame after a pause must not make everything jump. */
const MAX_DELTA = 1 / 20

export interface FileSceneProps {
  /** Gathers the copies behind the file they belong to. */
  isGathered: boolean
  /** Shows the result without any motion. */
  isStill: boolean
  /** Shows the two places the files are stored in. */
  hasStorage: boolean
  /** Files can be pointed at, which lifts their group. */
  isInteractive: boolean
  /** Pointer position on the page, from -1 to 1. */
  pointer: RefObject<{ x: number; y: number }>
}

type FileGroups = RefObject<Map<string, Group>>
type ActivePattern = RefObject<number | null>

interface FileCardProps extends Omit<FileSceneProps, 'pointer' | 'hasStorage'> {
  file: SceneFile
  index: number
  groups: FileGroups
  activePatternRef: ActivePattern
}

function FileCard({
  file,
  index,
  isGathered,
  isStill,
  isInteractive,
  groups,
  activePatternRef,
}: FileCardProps) {
  const isGrouped = file.role !== 'single'
  const [x, y, z] = file.position

  useFrame(({ clock }, frameDelta) => {
    const group = groups.current.get(file.id)
    if (!group) return
    const target: Point = isGathered ? getGatheredPosition(file) : file.position
    const isLifted = isGrouped && activePatternRef.current === file.pattern
    const time = isStill ? 0 : clock.elapsedTime
    // Gathered files float together, so a stack never comes apart.
    const phase = isGathered && isGrouped ? file.pattern * 2 : index * 1.7
    const floatY = isStill ? 0 : Math.sin(time * 0.55 + phase) * 0.07
    const turn = isStill ? 0 : Math.sin(time * 0.4 + phase) * 0.035

    const delta = Math.min(frameDelta, MAX_DELTA)
    const move = (from: number, to: number) =>
      isStill ? to : MathUtils.damp(from, to, 3.2, delta)
    const { position, rotation } = group
    position.set(
      move(position.x, target[0]),
      move(position.y, target[1] + floatY),
      move(position.z, target[2] + (isLifted ? 0.45 : 0)),
    )
    const tilt = isGathered && isGrouped ? ([0.02, 0.12, -0.03] as const) : file.tilt
    rotation.set(
      move(rotation.x, tilt[0]),
      move(rotation.y, tilt[1] + turn),
      move(rotation.z, tilt[2]),
    )
  })

  return (
    <group
      ref={(group) => {
        if (group) groups.current.set(file.id, group)
        else groups.current.delete(file.id)
      }}
      position={[x, y, z]}
      rotation={[file.tilt[0], file.tilt[1], file.tilt[2]]}
      {...(isInteractive &&
        isGrouped && {
          onPointerOver: () => {
            activePatternRef.current = file.pattern
          },
          onPointerOut: () => {
            activePatternRef.current = null
          },
        })}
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

/** Lines from each kept file to the place it is stored in. */
const STORED_FILES = [
  { fileId: 'c1', device: 'computer' },
  { fileId: 'a1', device: 'computer' },
  { fileId: 'd1', device: 'computer' },
  { fileId: 'b1', device: 'cloud' },
  { fileId: 'b2', device: 'cloud' },
] as const

const DEVICES = {
  computer: new Vector3(-1.75, -3.75, -0.2),
  cloud: new Vector3(1.55, -3.75, -0.2),
}

const cardPosition = new Vector3()
const bend = new Vector3()

function StorageLine({ fileId, device, groups }: (typeof STORED_FILES)[number] & { groups: FileGroups }) {
  const line = useRef<ComponentRef<typeof QuadraticBezierLine>>(null)
  useFrame(() => {
    const card = groups.current.get(fileId)
    if (!card || !line.current) return
    cardPosition.copy(card.position)
    cardPosition.z -= 0.08
    bend.set(cardPosition.x, DEVICES[device].y + 0.9, -1)
    line.current.setPoints(DEVICES[device], cardPosition, bend)
  })
  return (
    <QuadraticBezierLine
      ref={line}
      start={DEVICES[device]}
      end={[0, 0, 0]}
      color="#cbc8ba"
      lineWidth={1.4}
    />
  )
}

/** A drive for this computer, and a stack of plates for cloud storage. */
function Storage({ groups }: { groups: FileGroups }) {
  return (
    <>
      <group position={DEVICES.computer} rotation={[0.42, 0.22, 0]}>
        <RoundedBox args={[1.9, 0.42, 1.15]} radius={0.12} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial color="#343c35" roughness={0.6} />
        </RoundedBox>
        <mesh position={[0.68, 0, 0.58]}>
          <sphereGeometry args={[0.05, 16, 12]} />
          <meshStandardMaterial color="#9fb39a" roughness={0.4} />
        </mesh>
        <RoundedBox args={[0.62, 0.05, 0.02]} radius={0.01} position={[-0.42, 0, 0.58]}>
          <meshStandardMaterial color="#6b746a" roughness={0.6} />
        </RoundedBox>
      </group>
      <group position={DEVICES.cloud} rotation={[0.42, 0, 0]}>
        {[-0.24, 0, 0.24].map((y, index) => (
          <mesh key={y} position={[0, y, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.82, 0.82, 0.17, 56]} />
            <meshStandardMaterial color={index === 2 ? '#71866b' : '#fdfcf9'} roughness={0.65} />
          </mesh>
        ))}
      </group>
      {STORED_FILES.map((stored) => (
        <StorageLine key={stored.fileId} {...stored} groups={groups} />
      ))}
    </>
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
      const isClose = start.distanceTo(end) < 0.8
      node.current.visible = !isClose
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

/** Floating files. Lines join the ones with identical content. */
export function FileScene({ pointer, hasStorage, ...options }: FileSceneProps) {
  const { isGathered, isStill } = options
  const root = useRef<Group>(null)
  const groups = useRef(new Map<string, Group>())
  const activePatternRef = useRef<number | null>(null)
  const invalidate = useThree((state) => state.invalidate)
  const viewport = useThree((state) => state.viewport)
  const height = hasStorage ? SCENE_HEIGHT_WITH_STORAGE : SCENE_HEIGHT
  const scale = Math.min(viewport.width / SCENE_WIDTH, viewport.height / height, 1.15)

  // Without a running animation, a change has to ask for its own frames.
  useEffect(() => {
    if (isStill) invalidate(2)
  }, [isStill, isGathered, invalidate])

  useFrame((_, frameDelta) => {
    if (!root.current || isStill) return
    const delta = Math.min(frameDelta, MAX_DELTA)
    const { rotation } = root.current
    rotation.y = MathUtils.damp(rotation.y, pointer.current.x * 0.16, 2.5, delta)
    rotation.x = MathUtils.damp(rotation.x, -pointer.current.y * 0.1, 2.5, delta)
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
      <group ref={root} scale={scale} position={[0, hasStorage ? 0.75 * scale : -0.35 * scale, 0]}>
        {hasStorage && <Storage groups={groups} />}
        {SCENE_FILES.map((file, index) => (
          <FileCard
            key={file.id}
            file={file}
            index={index}
            groups={groups}
            activePatternRef={activePatternRef}
            {...options}
          />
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
