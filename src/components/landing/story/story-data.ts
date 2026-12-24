export type Triple = readonly [x: number, y: number, z: number]

export interface Pose {
  position: Triple
  tilt: Triple
  scale: number
}

export interface StoryFile {
  id: string
  /** Files with the same pattern have the same content. */
  pattern: number
  role: 'master' | 'copy' | 'single'
  /** Counts the copies of one pattern, from 0. */
  copyIndex: number
}

/** The chapters of the page, in order. The scene has one arrangement for each. */
export const CHAPTERS = ['intro', 'scan', 'compare', 'choose', 'clean'] as const
export const LAST_STAGE = CHAPTERS.length - 1

function group(pattern: number, copies: number): StoryFile[] {
  return [
    { id: `${pattern}-master`, pattern, role: 'master', copyIndex: 0 },
    ...Array.from({ length: copies }, (_, copyIndex) => ({
      id: `${pattern}-copy-${copyIndex}`,
      pattern,
      role: 'copy' as const,
      copyIndex,
    })),
  ]
}

/** An invented set: three groups of duplicates and five files of their own. */
export const STORY_FILES: readonly StoryFile[] = [
  ...group(0, 2),
  ...group(1, 2),
  ...group(2, 1),
  ...[3, 4, 5, 6, 7].map((pattern) => ({
    id: `${pattern}-single`,
    pattern,
    role: 'single' as const,
    copyIndex: 0,
  })),
]

export const FILE_COUNT = STORY_FILES.length
export const COPY_COUNT = STORY_FILES.filter(({ role }) => role === 'copy').length

/** Loose arrangement of the first chapter, by index of the file. */
const SCATTER: readonly [Triple, Triple][] = [
  [
    [-0.5, 0.75, 1.3],
    [0.05, 0.3, -0.08],
  ],
  [
    [2.5, 2.2, -0.9],
    [-0.12, -0.35, 0.16],
  ],
  [
    [-2.2, -1.7, -0.4],
    [0.16, 0.42, 0.12],
  ],
  [
    [1.55, -0.65, 0.7],
    [0.04, -0.32, 0.07],
  ],
  [
    [-1.75, 2.35, -1.2],
    [-0.16, 0.3, -0.16],
  ],
  [
    [3.3, -1.95, -1.1],
    [0.2, -0.45, -0.12],
  ],
  [
    [0.55, -2.35, 0.3],
    [0.2, 0.1, -0.14],
  ],
  [
    [3.55, 0.45, -0.3],
    [0, -0.5, 0.05],
  ],
  [
    [-3.1, 0.55, -0.9],
    [0, 0.52, 0.08],
  ],
  [
    [0.75, 2.75, -2],
    [-0.2, -0.06, 0.06],
  ],
  [
    [-0.95, -0.75, -1.9],
    [0.08, 0.2, 0.2],
  ],
  [
    [2.15, 0.95, -2.3],
    [-0.05, -0.25, -0.18],
  ],
  [
    [-3.3, -2.5, -2.1],
    [0.2, 0.4, -0.1],
  ],
]

/** The same for wide screens, where the files leave the middle free for the headline. */
const RING: readonly [Triple, Triple][] = [
  [
    [-5.1, 0.5, 1.1],
    [0.05, 0.5, -0.1],
  ],
  [
    [4.7, 2.7, -0.9],
    [-0.12, -0.45, 0.2],
  ],
  [
    [-4.6, -2.5, -0.4],
    [0.2, 0.5, 0.16],
  ],
  [
    [5.4, -0.5, 0.8],
    [0.04, -0.5, 0.08],
  ],
  [
    [-4.5, 3, -1.4],
    [-0.2, 0.4, -0.2],
  ],
  [
    [4.3, -2.9, -0.7],
    [0.25, -0.45, -0.16],
  ],
  [
    [-1.9, -3.5, -0.9],
    [0.45, 0.2, 0.12],
  ],
  [
    [7.2, 1.3, -1.9],
    [0, -0.6, 0.1],
  ],
  [
    [-7.3, -1, -1.8],
    [0, 0.65, 0.1],
  ],
  [
    [1.6, -3.9, -2],
    [0.45, -0.12, -0.2],
  ],
  [
    [-7.4, 2.4, -3],
    [0.08, 0.5, 0.25],
  ],
  [
    [7.4, -2.5, -2.8],
    [-0.05, -0.5, -0.2],
  ],
  [
    [-0.3, -4.9, -3.6],
    [0.4, 0.1, 0.06],
  ],
]

/** Mixes the files in the grid, so that duplicates do not stand side by side yet. */
const GRID_ORDER = [6, 2, 11, 8, 0, 4, 9, 12, 1, 7, 3, 10, 5]
const KEPT = STORY_FILES.filter(({ role }) => role !== 'copy')

const flat: Triple = [0, 0, 0]

/** Middle of the tray that the approved copies go to. */
export const TRAY: Triple = [0, -2.95, 0.5]

/** Where a file is in one chapter. */
export function getPose(file: StoryFile, index: number, stage: number, isWide = true): Pose {
  switch (stage) {
    case 0: {
      const [position, tilt] = (isWide ? RING : SCATTER)[index] ?? [flat, flat]
      return { position, tilt, scale: 1 }
    }
    case 1: {
      const slot = GRID_ORDER.indexOf(index)
      const row = Math.floor(slot / 5)
      const inRow = row === 2 ? 3 : 5
      const column = slot % 5
      return {
        position: [(column - (inRow - 1) / 2) * 1.42, (1 - row) * 1.92, 0],
        tilt: flat,
        scale: 1,
      }
    }
    case 2: {
      if (file.role === 'single') {
        return {
          position: [2.75, (file.pattern - 5) * -1.3, -0.9],
          tilt: [0, -0.35, 0],
          scale: 0.72,
        }
      }
      const column = file.role === 'master' ? 0 : file.copyIndex + 1
      return {
        position: [-2.45 + column * 1.65, (1 - file.pattern) * 1.95, 0.35],
        tilt: [0, 0.12, 0],
        scale: 1,
      }
    }
    case 3: {
      if (file.role === 'single') {
        return {
          position: [(file.pattern - 5) * 1.25, -2.15, -0.9],
          tilt: [-0.12, 0, 0],
          scale: 0.72,
        }
      }
      const step = file.role === 'master' ? 0 : file.copyIndex + 1
      return {
        position: [
          (file.pattern - 1) * 2.05 - 0.35 + step * 0.24,
          0.1 + (file.pattern === 1 ? 0.35 : 0) + step * 0.24,
          1.1 - step * 0.42,
        ],
        tilt: [0.03, 0.2, -0.03],
        scale: 1.16,
      }
    }
    default: {
      if (file.role === 'copy') {
        return {
          position: [TRAY[0] + (index - 3.5) * 0.12, TRAY[1] - 0.15, TRAY[2]],
          tilt: [-1.35, 0, 0.1],
          scale: 0,
        }
      }
      const slot = KEPT.indexOf(file)
      return {
        position: [((slot % 4) - 1.5) * 1.55, slot < 4 ? 1.85 : -0.15, 0],
        tilt: flat,
        scale: 1,
      }
    }
  }
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function smooth(value: number): number {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}

/**
 * How far one file has moved from one chapter to the next. The files start one after
 * another, and every chapter stands still for a moment while its text is read.
 */
export function getTransition(progress: number, index: number): { stage: number; amount: number } {
  const stage = Math.min(LAST_STAGE - 1, Math.max(0, Math.floor(progress)))
  const delay = (index / FILE_COUNT) * 0.22
  return { stage, amount: smooth((progress - stage - 0.2 - delay) / 0.42) }
}

/** Position of the scanning light, or null while it is off. */
export function getBeamX(progress: number): number | null {
  const amount = (progress - 0.86) / 0.5
  return amount <= 0 || amount >= 1 ? null : -4.4 + amount * 8.8
}
