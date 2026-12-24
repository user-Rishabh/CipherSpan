import { memo, type RefObject } from 'react'

import {
  getStoryTextures,
  StoryScene,
  type StoryInput,
} from '@/components/landing/story/story-scene'
import { SceneCanvas } from '@/components/three/scene-canvas'

interface StoryCanvasProps {
  inputRef: RefObject<StoryInput>
  isStill: boolean
  isPaused: boolean
}

function StoryCanvas({ inputRef, isStill, isPaused }: StoryCanvasProps) {
  return (
    <SceneCanvas isStill={isStill} isPaused={isPaused} getTextures={getStoryTextures}>
      {(isReady) => <StoryScene inputRef={inputRef} isStill={isStill} isReady={isReady} />}
    </SceneCanvas>
  )
}

/**
 * Loaded separately, because Three.js is large. Does not render again when the page around it
 * does, which happens in the middle of the animation.
 */
export default memo(StoryCanvas)
