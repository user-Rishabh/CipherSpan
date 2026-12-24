import { CanvasTexture, SRGBColorSpace } from 'three'

let texture: CanvasTexture | null = null

/** A soft round light. Cheaper than real bloom, which would have to blur the whole canvas. */
export function getGlowTexture(): CanvasTexture {
  if (texture) return texture
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')
  if (context) {
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128)
    // Falls off like light does, without a visible edge.
    for (let step = 0; step <= 10; step += 1) {
      const distance = step / 10
      gradient.addColorStop(distance, `rgba(255, 255, 255, ${(1 - distance) ** 2.6})`)
    }
    context.fillStyle = gradient
    context.fillRect(0, 0, 256, 256)
  }
  texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}
