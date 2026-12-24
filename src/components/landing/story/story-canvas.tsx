import type { RefObject } from 'react'

import { StoryScene, type StoryInput } from '@/components/landing/story/story-scene'
import { SceneCanvas } from '@/components/three/scene-canvas'

interface StoryCanvasProps {
  inputRef: RefObject<StoryInput>
  isStill: boolean
  isPaused: boolean
}

/** Loaded separately, because Three.js is large. */
export default function StoryCanvas({ inputRef, isStill, isPaused }: StoryCanvasProps) {
  return (
    <SceneCanvas isStill={isStill} isPaused={isPaused}>
      <StoryScene inputRef={inputRef} isStill={isStill} />
    </SceneCanvas>
  )
}
