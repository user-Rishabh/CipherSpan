import { MeshStandardMaterial, PlaneGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** Width, height and thickness of a file. */
export const CARD = [1.12, 1.48, 0.07] as const

// All files share one shape and one material, so they are built and uploaded only once.
export const cardGeometry = new RoundedBoxGeometry(CARD[0], CARD[1], CARD[2], 2, 0.03)
export const faceGeometry = new PlaneGeometry(CARD[0] - 0.1, CARD[1] - 0.1)
export const cardMaterial = new MeshStandardMaterial({
  color: '#3b453f',
  roughness: 0.3,
  metalness: 0.5,
})
