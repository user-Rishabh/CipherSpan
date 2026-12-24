import { QuadraticBezierLine, RoundedBox } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type ComponentRef, type RefObject } from 'react'
import {
  AdditiveBlending,
  MathUtils,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type Texture,
} from 'three'

import {
  CHAPTERS,
  getBeamX,
  getPose,
  getTransition,
  LAST_STAGE,
  smooth,
  STORY_FILES,
  TRAY,
  type Pose,
  type StoryFile,
  type Triple,
} from '@/components/landing/story/story-data'
import { bendLine, LINE_END, LINE_START } from '@/components/three/curve-line'
import { CARD, cardGeometry, cardMaterial, faceGeometry } from '@/components/three/file-body'
import { getFileTexture } from '@/components/three/file-texture'
import { getGlowTexture } from '@/components/three/glow-texture'
import { StudioLight } from '@/components/three/studio-light'

const SAGE = '#9ccf8b'
const NO_POSE: Pose = { position: [0, 0, 0], tilt: [0, 0, 0], scale: 0 }
/** Worked out once instead of on every frame: by chapter, then by file. */
const listPoses = (isWide: boolean) =>
  CHAPTERS.map((_, stage) => STORY_FILES.map((file, index) => getPose(file, index, stage, isWide)))
const WIDE_POSES = listPoses(true)
const NARROW_POSES = listPoses(false)

/** Everything that the scene shows at some point, so that it can be prepared at the start. */
export function getStoryTextures(): Texture[] {
  return [
    getGlowTexture(),
    ...STORY_FILES.flatMap(({ pattern }) => [
      getFileTexture(pattern, false),
      getFileTexture(pattern, true),
    ]),
  ]
}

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
  /** The headline stands in the middle of wide screens, with the files around it. */
  isWide: boolean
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
  isWide,
}: Shared & { file: StoryFile; index: number }) {
  const faceRef = useRef<MeshBasicMaterial>(null)
  const markerRef = useRef<Mesh>(null)
  const glowRef = useRef<MeshBasicMaterial>(null)
  const isGrouped = file.role !== 'single'
  const poses = isWide ? WIDE_POSES : NARROW_POSES

  useFrame(({ clock }) => {
    const group = groupsRef.current.get(file.id)
    if (!group) return
    const { progress, entrance } = motionRef.current
    const { stage, amount } = getTransition(progress, index)
    const from = poses[stage]?.[index] ?? NO_POSE
    const to = poses[stage + 1]?.[index] ?? NO_POSE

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
    // Light from below the file: bright when it is chosen, faint when it is kept.
    if (glowRef.current) {
      const chosen = smooth((progress - 2.4) / 0.4)
      glowRef.current.opacity = chosen * (0.62 - smooth((progress - 3.2) / 0.5) * 0.34)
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
      <mesh geometry={cardGeometry} material={cardMaterial} dispose={null} />
      <mesh position={[0, 0, CARD[2] / 2 + 0.002]} geometry={faceGeometry}>
        <meshBasicMaterial ref={faceRef} map={getFileTexture(file.pattern, false)} />
      </mesh>
      {file.role === 'master' && (
        <>
          <mesh position={[0, 0, -0.9]}>
            <planeGeometry args={[4.4, 4.8]} />
            <meshBasicMaterial
              ref={glowRef}
              map={getGlowTexture()}
              color={SAGE}
              transparent
              opacity={0}
              depthWrite={false}
              blending={AdditiveBlending}
            />
          </mesh>
          <mesh ref={markerRef} position={[CARD[0] / 2 - 0.02, CARD[1] / 2 - 0.02, 0.06]}>
            <sphereGeometry args={[0.12, 24, 16]} />
            <meshBasicMaterial color="#b9ecaa" />
          </mesh>
        </>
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
    bendLine(line, start, end, middle)
  })
  return (
    <QuadraticBezierLine
      ref={lineRef}
      start={LINE_START}
      end={LINE_END}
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
        <planeGeometry args={[0.03, 6.4]} />
        <meshBasicMaterial color="#e2ffd8" />
      </mesh>
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[2.6, 9]} />
        <meshBasicMaterial
          map={getGlowTexture()}
          color={SAGE}
          transparent
          opacity={0.75}
          depthWrite={false}
          blending={AdditiveBlending}
        />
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
  const wall = <meshStandardMaterial color="#2a312d" roughness={0.3} metalness={0.6} />
  return (
    <group ref={trayRef} visible={false} rotation={[0.38, 0, 0]}>
      <RoundedBox args={[3.4, 0.1, 1.5]} radius={0.045} position={[0, -0.25, 0]}>
        {wall}
      </RoundedBox>
      <RoundedBox args={[3.4, 0.55, 0.1]} radius={0.045} position={[0, 0, -0.72]}>
        {wall}
      </RoundedBox>
      <RoundedBox args={[3.4, 0.55, 0.1]} radius={0.045} position={[0, 0, 0.72]}>
        {wall}
      </RoundedBox>
      <RoundedBox args={[0.1, 0.55, 1.5]} radius={0.045} position={[-1.66, 0, 0]}>
        {wall}
      </RoundedBox>
      <RoundedBox args={[0.1, 0.55, 1.5]} radius={0.045} position={[1.66, 0, 0]}>
        {wall}
      </RoundedBox>
    </group>
  )
}

interface StorySceneProps {
  inputRef: RefObject<StoryInput>
  isStill: boolean
  /** The files fly in once the scene can be seen. */
  isReady: boolean
}

export function StoryScene({ inputRef, isStill, isReady }: StorySceneProps) {
  const placeRef = useRef<Group>(null)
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
      if (isReady) motion.entrance = Math.min(1, motion.entrance + delta / 2)
    }
    // Makes room for the text once the first chapter begins.
    placeRef.current?.position.setX(
      isWide ? smooth((motion.progress - 0.15) / 0.65) * viewport.width * 0.215 : 0,
    )
    const root = rootRef.current
    if (!root || isStill) return
    // The view drifts a little with each chapter and follows the pointer.
    const drift = Math.sin((motion.progress / LAST_STAGE) * Math.PI * 2) * 0.1
    root.rotation.y = MathUtils.damp(root.rotation.y, pointerX * 0.14 + drift, 3, delta)
    root.rotation.x = MathUtils.damp(root.rotation.x, -pointerY * 0.09, 3, delta)
  }, -1)

  const shared = { motionRef, groupsRef, isStill, isWide }
  return (
    <>
      <StudioLight />
      <group ref={placeRef} position={[0, isWide ? 0 : viewport.height * 0.2, 0]} scale={scale}>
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
    </>
  )
}
