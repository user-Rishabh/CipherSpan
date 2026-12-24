import { getMarks, SCENE_FILES, type SceneFile } from '@/components/three/scene-data'
import { cn } from '@/lib/utils'

const WIDTH = 64
const HEIGHT = 84
const toX = (x: number) => 240 + x * 62
const toY = (y: number) => 215 - y * 62

function File({ file }: { file: SceneFile }) {
  const [x, y] = file.position
  const isGrouped = file.role !== 'single'
  return (
    <g
      transform={`translate(${toX(x) - WIDTH / 2} ${toY(y) - HEIGHT / 2}) rotate(${file.tilt[2] * -57} ${WIDTH / 2} ${HEIGHT / 2})`}
    >
      <rect width={WIDTH} height={HEIGHT} rx="6" className="fill-card stroke-border" />
      <rect
        x="9"
        y="10"
        width="14"
        height="14"
        rx="4"
        className={isGrouped ? 'fill-primary' : 'fill-input'}
      />
      {getMarks(file.pattern).map(([first = 0, second = 0], row) => (
        <g key={row} className={isGrouped ? 'fill-primary/60' : 'fill-input'}>
          <rect x="9" y={33 + row * 6} width={first * 46} height="2.5" rx="1.25" />
          <rect
            x={9 + first * 46 + 3}
            y={33 + row * 6}
            width={second * 40}
            height="2.5"
            rx="1.25"
          />
        </g>
      ))}
    </g>
  )
}

/** The scene as a still drawing: while 3D loads, where it is not available, or not wanted. */
export function SceneFallback({ className }: { className?: string }) {
  const links = SCENE_FILES.filter(({ role }) => role === 'copy').flatMap((copy) => {
    const master = SCENE_FILES.find(
      ({ pattern, role }) => pattern === copy.pattern && role === 'master',
    )
    return master ? [{ id: copy.id, from: master.position, to: copy.position }] : []
  })
  return (
    <svg viewBox="0 0 480 430" className={cn('size-full', className)} aria-hidden>
      {links.map(({ id, from, to }) => (
        <line
          key={id}
          x1={toX(from[0])}
          y1={toY(from[1])}
          x2={toX(to[0])}
          y2={toY(to[1])}
          className="stroke-primary"
          strokeWidth="1.5"
        />
      ))}
      {SCENE_FILES.map((file) => (
        <File key={file.id} file={file} />
      ))}
    </svg>
  )
}
