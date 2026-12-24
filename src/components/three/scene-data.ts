export type Point = readonly [x: number, y: number, z: number]

export interface SceneFile {
  id: string
  /** Files with the same pattern have the same content. */
  pattern: number
  role: 'master' | 'copy' | 'single'
  position: Point
  tilt: Point
}

/** An invented set of files: two groups of duplicates and three files of their own. */
export const SCENE_FILES: readonly SceneFile[] = [
  { id: 'a1', pattern: 0, role: 'master', position: [-1.35, 0.95, 0.5], tilt: [0.04, 0.2, -0.06] },
  { id: 'a2', pattern: 0, role: 'copy', position: [1.05, 1.95, -0.5], tilt: [-0.05, -0.18, 0.1] },
  { id: 'a3', pattern: 0, role: 'copy', position: [0.4, -0.35, 0.95], tilt: [0.05, -0.12, 0.05] },
  { id: 'b1', pattern: 1, role: 'master', position: [2.25, 0.2, 0.15], tilt: [0.02, -0.24, -0.05] },
  { id: 'b2', pattern: 1, role: 'copy', position: [1.75, -1.95, -0.15], tilt: [0.08, -0.1, -0.12] },
  { id: 'c1', pattern: 2, role: 'single', position: [-2.75, -0.55, -0.4], tilt: [0, 0.26, 0.09] },
  { id: 'd1', pattern: 3, role: 'single', position: [-1.05, -1.95, 0.1], tilt: [0.06, 0.12, -0.08] },
  { id: 'e1', pattern: 4, role: 'single', position: [-0.65, 2.7, -0.9], tilt: [-0.08, 0.1, 0.06] },
]

/** Where a copy goes when the duplicates are gathered: just behind its master. */
export function getGatheredPosition(file: SceneFile): Point {
  if (file.role !== 'copy') return file.position
  const master = SCENE_FILES.find(
    (other) => other.pattern === file.pattern && other.role === 'master',
  )
  if (!master) return file.position
  const index = SCENE_FILES.filter(
    (other) => other.pattern === file.pattern && other.role === 'copy',
  ).indexOf(file)
  const [x, y, z] = master.position
  const step = index + 1
  return [x + step * 0.16, y + step * 0.14, z - step * 0.16]
}

/** Widths of the marks on a file, from 0 to 1. The same pattern always gives the same marks. */
export function getMarks(pattern: number): readonly (readonly number[])[] {
  let seed = pattern * 7919 + 17
  const next = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  return Array.from({ length: 7 }, () => {
    const first = 0.18 + next() * 0.4
    return [first, Math.min(0.94 - first, 0.14 + next() * 0.42)]
  })
}
