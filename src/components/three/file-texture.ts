import { CanvasTexture, SRGBColorSpace } from 'three'

import { getMarks } from '@/components/three/scene-data'

const WIDTH = 256
const HEIGHT = 340
const cache = new Map<string, CanvasTexture>()

/**
 * Draws the front of a file. The marks stand for its content, so identical files
 * look identical. Kept for the life of the page, because there are only a few.
 */
export function getFileTexture(pattern: number, isGrouped: boolean): CanvasTexture {
  const key = `${pattern}:${isGrouped}`
  const existing = cache.get(key)
  if (existing) return existing

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, WIDTH, HEIGHT)
    const bar = (x: number, y: number, width: number, height: number, radius: number) => {
      context.beginPath()
      context.roundRect(x, y, width, height, radius)
      context.fill()
    }
    context.fillStyle = isGrouped ? '#71866b' : '#d3d0c3'
    bar(34, 36, 54, 54, 14)
    context.fillStyle = isGrouped ? '#a9b7a4' : '#e3e1d7'
    getMarks(pattern).forEach(([first = 0, second = 0], row) => {
      const y = 130 + row * 25
      bar(34, y, first * 188, 10, 5)
      bar(34 + first * 188 + 12, y, second * 176, 10, 5)
    })
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  cache.set(key, texture)
  return texture
}
