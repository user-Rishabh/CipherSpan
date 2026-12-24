import { describe, expect, it } from 'vitest'

import {
  COPY_COUNT,
  FILE_COUNT,
  getPose,
  getTransition,
  LAST_STAGE,
  STORY_FILES,
} from '@/components/landing/story/story-data'

const stages = Array.from({ length: LAST_STAGE + 1 }, (_, stage) => stage)

describe('landing story', () => {
  it('has the numbers that the text mentions', () => {
    expect([FILE_COUNT, COPY_COUNT, FILE_COUNT - COPY_COUNT]).toEqual([13, 5, 8])
  })

  it('gives every file a place of its own in every chapter', () => {
    for (const [stage, isWide] of stages.flatMap((s) => [
      [s, true] as const,
      [s, false] as const,
    ])) {
      const places = STORY_FILES.map((file, index) => getPose(file, index, stage, isWide))
      for (const { position } of places) expect(position.every(Number.isFinite)).toBe(true)
      expect(new Set(places.map(({ position }) => position.join())).size).toBe(FILE_COUNT)
    }
  })

  it('removes the copies in the end, and nothing else', () => {
    const removed = STORY_FILES.filter(
      (file, index) => getPose(file, index, LAST_STAGE).scale === 0,
    )
    expect(removed.every(({ role }) => role === 'copy')).toBe(true)
    expect(removed).toHaveLength(COPY_COUNT)
  })

  it('rests on each chapter and never jumps', () => {
    STORY_FILES.forEach((_, index) => {
      expect(getTransition(0, index)).toEqual({ stage: 0, amount: 0 })
      expect(getTransition(LAST_STAGE, index)).toEqual({
        stage: LAST_STAGE - 1,
        amount: 1,
      })
      for (let progress = 0; progress < LAST_STAGE; progress += 0.01) {
        const a = getTransition(progress, index)
        const b = getTransition(progress + 0.01, index)
        expect(Math.abs(b.stage + b.amount - a.stage - a.amount)).toBeLessThan(0.05)
      }
    })
  })
})
