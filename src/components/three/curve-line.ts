import type { QuadraticBezierLine } from '@react-three/drei'
import type { ComponentRef } from 'react'
import type { InstancedInterleavedBuffer, InterleavedBufferAttribute, Vector3 } from 'three'

/** Number of straight pieces that `QuadraticBezierLine` draws by default. */
const SEGMENTS = 20

/**
 * Where every line starts out, before it is bent. Always pass these same arrays: with new ones,
 * the line would throw away its shape and its material and build both again.
 */
export const LINE_START: [number, number, number] = [0, 0, 0]
export const LINE_END: [number, number, number] = [0, 0, 0.01]

/**
 * Bends a line without creating anything. The library's own `setPoints` makes a new GPU buffer
 * on every call, which adds up quickly when it runs on every frame.
 */
export function bendLine(
  line: ComponentRef<typeof QuadraticBezierLine>,
  start: Vector3,
  end: Vector3,
  middle: Vector3,
): void {
  const attribute = line.geometry.attributes['instanceStart'] as InterleavedBufferAttribute
  const buffer = attribute.data as InstancedInterleavedBuffer
  const { array } = buffer
  for (let index = 0; index <= SEGMENTS; index += 1) {
    const t = index / SEGMENTS
    const a = (1 - t) * (1 - t)
    const b = 2 * t * (1 - t)
    const c = t * t
    const x = a * start.x + b * middle.x + c * end.x
    const y = a * start.y + b * middle.y + c * end.y
    const z = a * start.z + b * middle.z + c * end.z
    // Every piece stores both of its ends, so inner points are written twice.
    if (index < SEGMENTS) {
      array[index * 6] = x
      array[index * 6 + 1] = y
      array[index * 6 + 2] = z
    }
    if (index > 0) {
      array[index * 6 - 3] = x
      array[index * 6 - 2] = y
      array[index * 6 - 1] = z
    }
  }
  buffer.needsUpdate = true
}
