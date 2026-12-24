import { QuadraticBezierLine, RoundedBox } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type ComponentRef, type RefObject } from 'react'
import { MathUtils, Vector3, type Group, type Mesh, type MeshStandardMaterial } from 'three'

import {
  getBeamX,
  getPose,
  getTransition,
  LAST_STAGE,
  smooth,
  STORY_FILES,
  TRAY,
  type StoryFile,
  type Triple,
} from '@/components/landing/story/story-data'
import { getFileTexture } from '@/components/three/file-texture'

const CARD: [number, number, number] = [1.12, 1.48, 0.07]
const SAGE = '#71866b'
/** A frame after a pause must not make everything jump. */
const MAX_DELTA = 1 / 20

/** Values that change on every frame. Kept outside React, which would be too slow. */
export interface StoryInput {
  /** Scroll position in chapters, from 0 to the last one. */
  progress: number
  /** Pointer position on the page, from -1 to 1. */
  pointerX: number
  pointerY: number
}

interface Motion {
  /** Follows the scroll position with a slight delay. */
  progress: number
  /** Runs from 0 to 1 once, when the scene appears. */
  entrance: number
}

type Shared = {
  motionRef: RefObject<Motion>
  groupsRef: RefObject<Map<string, Group>>
  isStill: boolean
}

function mix(a: Triple, b: Triple, amount: number, axis: 0 | 1 | 2): number {
  return a[axis] + (b[axis] - a[axis]) * amount
}

function FileCard({
  file,
  index,
  motionRef,
  groupsRef,
  isStill,
}: Shared & { file: StoryFile; index: number }) {
  const faceRef = useRef<MeshStandardMaterial>(null)
  const markerRef = useRef<Mesh>(null)
  const isGrouped = file.role !== 'single'

  useFrame(({ clock }) => {
    const group = groupsRef.current.get(file.id)
    if (!group) return
    const { progress, entrance } = motionRef.current
    const { stage, amount } = getTransition(progress, index)
    const from = getPose(file, index, stage)
    const to = getPose(file, index, stage + 1)

    // Loose at the start, calm once the files are being worked on.
    const looseness = isStill ? 0 : 1 - smooth(progress) * 0.72
    const time = clock.elapsedTime
    const phase = progress > 2.6 && isGrouped ? file.pattern * 2 : index * 1.7
    const floatY = Math.sin(time * 0.6 + phase) * 0.11 * looseness
    const turn = Math.sin(time * 0.42 + phase) * 0.07 * looseness

    // Flies in from far behind, one file after the other.
    const arrival = isStill ? 1 : smooth((entrance - index * 0.035) / 0.55)
    // Files swing forward while they change places, so they do not pass through each other.
    const arc = Math.sin(amount * Math.PI) * (0.5 + (index % 4) * 0.4)

    group.position.set(
      mix(from.position, to.position, amount, 0) * (0.35 + 0.65 * arrival),
      mix(from.position, to.position, amount, 1) + floatY - (1 - arrival) * 2.2,
      mix(from.position, to.position, amount, 2) + arc - (1 - arrival) * 9,
    )
    group.rotation.set(
      mix(from.tilt, to.tilt, amount, 0) + (1 - arrival) * 0.7,
      mix(from.tilt, to.tilt, amount, 1) + turn - (1 - arrival) * 1.4,
      mix(from.tilt, to.tilt, amount, 2),
    )
    const scale = MathUtils.lerp(from.scale, to.scale, amount) * Math.max(0.001, arrival)
    group.scale.setScalar(Math.max(0.001, scale))
    group.visible = scale > 0.01

    // The content is known once the light has passed over the file.
    const beam = getBeamX(progress)
    const isRead = beam === null ? progress > 1 : group.position.x < beam
    if (faceRef.current) {
      const map = getFileTexture(file.pattern, isGrouped && isRead)
      if (faceRef.current.map !== map) faceRef.current.map = map
    }
    markerRef.current?.scale.setScalar(
      Math.max(0.001, smooth((progress - 2.35 - file.pattern * 0.08) / 0.3)),
    )
  })

  return (
    <group
      ref={(group) => {
        if (group) groupsRef.current.set(file.id, group)
        else groupsRef.current.delete(file.id)
      }}
    >
      <RoundedBox args={CARD} radius={0.035} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color="#ffffff" roughness={0.75} />
      </RoundedBox>
      <mesh position={[0, 0, CARD[2] / 2 + 0.002]} receiveShadow>
        <planeGeometry args={[CARD[0] - 0.1, CARD[1] - 0.1]} />
        <meshStandardMaterial
          ref={faceRef}
          map={getFileTexture(file.pattern, false)}
          roughness={0.85}
        />
      </mesh>
      {file.role === 'master' && (
        <mesh ref={markerRef} position={[CARD[0] / 2 - 0.02, CARD[1] / 2 - 0.02, 0.06]} castShadow>
          <sphereGeometry args={[0.12, 24, 16]} />
          <meshStandardMaterial color={SAGE} roughness={0.45} />
        </mesh>
      )}
    </group>
  )
}

const start = new Vector3()
const end = new Vector3()
const middle = new Vector3()

/** Grows from a file to its copy when they are compared, and leaves once they are stacked. */
function RelationLine({ copy, motionRef, groupsRef }: Shared & { copy: StoryFile }) {
  const lineRef = useRef<ComponentRef<typeof QuadraticBezierLine>>(null)
  useFrame(() => {
    const line = lineRef.current
    const from = groupsRef.current.get(`${copy.pattern}-master`)
    const to = groupsRef.current.get(copy.id)
    if (!line || !from || !to) return
    const { progress } = motionRef.current
    const length =
      smooth((progress - 1.72 - copy.copyIndex * 0.08) / 0.24) *
      (1 - smooth((progress - 2.2) / 0.3))
    line.visible = length > 0.01
    if (!line.visible) return
    start.copy(from.position)
    end.copy(to.position).lerp(start, 1 - length)
    middle.addVectors(start, end).multiplyScalar(0.5)
    // Runs in front of the files, below their middle.
    start.z += 0.1
    end.z += 0.1
    middle.z += 0.55
    middle.y -= 0.35
    line.setPoints(start, end, middle)
  })
  return (
    <QuadraticBezierLine
      ref={lineRef}
      start={[0, 0, 0]}
      end={[0, 0, 0.01]}
      color={SAGE}
      lineWidth={2.4}
      // Its size is only known at the start, when it is still a point.
      frustumCulled={false}
    />
  )
}

/** A sheet of light that reads the files from left to right. */
function ScanBeam({ motionRef }: Pick<Shared, 'motionRef'>) {
  const beamRef = useRef<Group>(null)
  useFrame(() => {
    if (!beamRef.current) return
    const x = getBeamX(motionRef.current.progress)
    beamRef.current.visible = x !== null
    if (x !== null) beamRef.current.position.x = x
  })
  return (
    <group ref={beamRef} visible={false} position={[0, 0, 0.5]}>
      <mesh>
        <planeGeometry args={[0.035, 6.4]} />
        <meshBasicMaterial color={SAGE} />
      </mesh>
      <mesh position={[-0.45, 0, -0.01]}>
        <planeGeometry args={[0.9, 6.4]} />
        <meshBasicMaterial color={SAGE} transparent opacity={0.13} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Takes the copies the user has approved. */
function Tray({ motionRef }: Pick<Shared, 'motionRef'>) {
  const trayRef = useRef<Group>(null)
  useFrame(() => {
    if (!trayRef.current) return
    const amount = smooth((motionRef.current.progress - 3) / 0.3)
    trayRef.current.visible = amount > 0.01
    trayRef.current.position.set(TRAY[0], TRAY[1] - (1 - amount) * 2.5, TRAY[2])
  })
  const wall = <meshStandardMaterial color="#343c35" roughness={0.65} />
  return (
    <group ref={trayRef} visible={false} rotation={[0.38, 0, 0]}>
      <RoundedBox
        args={[3.4, 0.1, 1.5]}
        radius={0.045}
        position={[0, -0.25, 0]}
        receiveShadow
        castShadow
      >
        {wall}
      </RoundedBox>
      <RoundedBox args={[3.4, 0.55, 0.1]} radius={0.045} position={[0, 0, -0.72]} receiveShadow>
        {wall}
      </RoundedBox>
      <RoundedBox args={[3.4, 0.55, 0.1]} radius={0.045} position={[0, 0, 0.72]} castShadow>
        {wall}
      </RoundedBox>
      <RoundedBox args={[0.1, 0.55, 1.5]} radius={0.045} position={[-1.66, 0, 0]} castShadow>
        {wall}
      </RoundedBox>
      <RoundedBox args={[0.1, 0.55, 1.5]} radius={0.045} position={[1.66, 0, 0]} castShadow>
        {wall}
      </RoundedBox>
    </group>
  )
}

export function StoryScene({
  inputRef,
  isStill,
}: {
  inputRef: RefObject<StoryInput>
  isStill: boolean
}) {
  const rootRef = useRef<Group>(null)
  const motionRef = useRef<Motion>({ progress: 0, entrance: 0 })
  const groupsRef = useRef(new Map<string, Group>())
  const invalidate = useThree((state) => state.invalidate)
  const viewport = useThree((state) => state.viewport)
  // Beside the text on wide screens, above it on narrow ones.
  const isWide = viewport.aspect > 1.15
  const scale = isWide
    ? Math.min((viewport.width * 0.56) / 8, viewport.height / 7.6)
    : Math.min(viewport.width / 8.2, (viewport.height * 0.5) / 7.2)

  // Without a running animation, every scroll has to ask for its own frame.
  useEffect(() => {
    if (!isStill) return
    const redraw = () => invalidate()
    redraw()
    window.addEventListener('scroll', redraw, { passive: true })
    return () => window.removeEventListener('scroll', redraw)
  }, [isStill, invalidate])

  // Runs before the parts of the scene, because it is given a lower priority number.
  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, MAX_DELTA)
    const { progress, pointerX, pointerY } = inputRef.current
    const motion = motionRef.current
    if (isStill) {
      // Shows each chapter as a finished picture.
      motion.progress = Math.round(progress)
      motion.entrance = 1
    } else {
      motion.progress = MathUtils.damp(motion.progress, progress, 5, delta)
      motion.entrance = Math.min(1, motion.entrance + delta / 2)
    }
    const root = rootRef.current
    if (!root || isStill) return
    // The view drifts a little with each chapter and follows the pointer.
    const drift = Math.sin((motion.progress / LAST_STAGE) * Math.PI * 2) * 0.1
    root.rotation.y = MathUtils.damp(root.rotation.y, pointerX * 0.14 + drift, 3, delta)
    root.rotation.x = MathUtils.damp(root.rotation.x, -pointerY * 0.09, 3, delta)
  }, -1)

  const shared = { motionRef, groupsRef, isStill }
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
        shadow-blurSamples={16}
        shadow-bias={-0.0006}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
      />
      <group
        position={[isWide ? viewport.width * 0.215 : 0, isWide ? 0 : viewport.height * 0.2, 0]}
        scale={scale}
      >
        <group ref={rootRef}>
          {STORY_FILES.map((file, index) => (
            <FileCard key={file.id} file={file} index={index} {...shared} />
          ))}
          {STORY_FILES.filter(({ role }) => role === 'copy').map((copy) => (
            <RelationLine key={copy.id} copy={copy} {...shared} />
          ))}
          <ScanBeam motionRef={motionRef} />
          <Tray motionRef={motionRef} />
        </group>
      </group>
      {/* An invisible wall that only catches the shadows, so the files seem to float on the page. */}
      <mesh position={[0, 0, -3.2]} receiveShadow>
        <planeGeometry args={[60, 40]} />
        <shadowMaterial opacity={0.075} color="#3a3f35" />
      </mesh>
    </>
  )
}
