import { lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { CHAPTERS, COPY_COUNT, FILE_COUNT, LAST_STAGE } from '@/components/landing/story/story-data'
import type { StoryInput } from '@/components/landing/story/story-scene'
import { SceneFallback } from '@/components/three/scene-fallback'
import { ThreeFrame } from '@/components/three/three-frame'
import { usePointer } from '@/components/three/use-pointer'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

const StoryCanvas = lazy(() => import('@/components/landing/story/story-canvas'))

type ChapterId = (typeof CHAPTERS)[number]

const CHAPTER_NAMES: Record<ChapterId, string> = {
  intro: 'Start',
  scan: 'Scan',
  compare: 'Compare',
  choose: 'Choose',
  clean: 'Clean up',
}

function Chapter({ id, title, children }: { id: ChapterId; title: string; children: ReactNode }) {
  return (
    <section
      id={`story-${id}`}
      className="flex min-h-[150svh] items-end pb-6 last:min-h-svh lg:min-h-[165svh] lg:items-start lg:pb-0"
    >
      {/* The text waits beside the scene while its animation plays. */}
      <div className="sticky bottom-6 w-full lg:top-0 lg:bottom-auto lg:flex lg:h-svh lg:max-w-[27rem] lg:items-center">
        <div className="pointer-events-auto max-lg:rounded-xl max-lg:border max-lg:bg-card/90 max-lg:p-6 max-lg:backdrop-blur-xl">
          <h2 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.75rem]">
            {title}
          </h2>
          <div className="mt-3 leading-relaxed text-pretty text-muted-foreground sm:mt-5 sm:text-lg">
            {children}
          </div>
        </div>
      </div>
    </section>
  )
}

function ChapterRail({ active }: { active: number }) {
  return (
    <nav aria-label="Chapters" className="absolute top-1/2 right-6 -translate-y-1/2 max-xl:hidden">
      <ol className="space-y-1">
        {CHAPTERS.map((id, index) => (
          <li key={id}>
            <a
              href={`#story-${id}`}
              aria-current={index === active ? 'step' : undefined}
              className={cn(
                'pointer-events-auto flex items-center justify-end gap-3 rounded-md px-2 py-1.5 text-[0.8125rem] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                index === active
                  ? 'text-foreground'
                  : 'text-transparent hover:text-muted-foreground focus-visible:text-muted-foreground',
              )}
            >
              {CHAPTER_NAMES[id]}
              <span
                className={cn(
                  'w-1.5 rounded-full transition-all',
                  index === active ? 'h-6 bg-primary-strong' : 'h-1.5 bg-input',
                )}
                aria-hidden
              />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** The page's opening: scrolling takes a set of files from disorder to a finished cleanup. */
export function ScrollStory() {
  const storyRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<StoryInput>({
    progress: 0,
    pointerX: 0,
    pointerY: 0,
  })
  const [active, setActive] = useState(0)
  const onMoveRef = useRef((x: number, y: number) => {
    inputRef.current.pointerX = x
    inputRef.current.pointerY = y
  })
  usePointer(onMoveRef, true)

  useEffect(() => {
    const update = () => {
      const story = storyRef.current
      if (!story) return
      const { top, height } = story.getBoundingClientRect()
      const distance = height - window.innerHeight
      const progress =
        distance > 0 ? (Math.min(Math.max(0, -top), distance) / distance) * LAST_STAGE : 0
      inputRef.current.progress = progress
      setActive(Math.round(progress))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return (
    <div ref={storyRef} className="relative">
      {/* Fills the story, so that the scene leaves together with the last chapter. */}
      <div className="absolute inset-0">
        <div className="sticky top-0 h-svh">
          {/* A faint light behind the files, so that the page is not simply black. */}
          <div
            className="absolute inset-0 bg-[radial-gradient(55%_50%_at_50%_104%,rgb(156_207_139/0.13),transparent)]"
            aria-hidden
          />
          <ThreeFrame
            className="absolute inset-0"
            fallback={
              <SceneFallback className="absolute inset-x-0 top-16 opacity-70 h-1/2 lg:inset-y-0 lg:right-10 lg:left-auto lg:h-full lg:w-1/2" />
            }
          >
            {(options) => <StoryCanvas inputRef={inputRef} {...options} />}
          </ThreeFrame>
          <ChapterRail active={active} />
        </div>
      </div>

      <div className="pointer-events-none relative mx-auto max-w-[76rem] px-4 sm:px-8">
        <section
          id="story-intro"
          className="flex min-h-[125svh] items-end pb-6 lg:min-h-[140svh] lg:items-start lg:pb-0"
        >
          <div className="sticky bottom-10 w-full lg:top-0 lg:bottom-auto lg:flex lg:h-svh lg:items-center lg:justify-center">
            <div className="pointer-events-auto mx-auto max-w-[40rem] text-center">
              <h1 className="text-[2.75rem] leading-[1.03] font-semibold tracking-[-0.04em] sm:text-[4rem] xl:text-[4.75rem]">
                Find every duplicate. Keep the right one.
              </h1>
              <p className="mx-auto mt-5 max-w-[29rem] leading-relaxed text-pretty text-muted-foreground sm:mt-6 sm:text-lg">
                CipherSpan compares files by their content, on your computer and in Google Drive.
              </p>
              <Button asChild size="lg" variant="ink" className="mt-8 sm:mt-10">
                <Link to={ROUTES.signIn}>Get Started</Link>
              </Button>
              <p className="mt-5 text-sm text-subtle">Scroll to see how it works</p>
            </div>
          </div>
        </section>

        <Chapter id="scan" title="It reads what is inside">
          <p>
            Every file gets a fingerprint of its complete content. For local files, that happens in
            your browser. For Google Drive, the fingerprints come from Google.
          </p>
        </Chapter>
        <Chapter id="compare" title="Same content, same fingerprint">
          <p>
            Names, folders and dates can mislead. Files are duplicates only when size and
            fingerprint both match. Here, {FILE_COUNT} files turn out to include {COPY_COUNT} extra
            copies.
          </p>
        </Chapter>
        <Chapter id="choose" title="One copy leads each group">
          <p>
            CipherSpan suggests a master copy from names, folders and dates, and tells you its
            reasons. You can always choose another.
          </p>
        </Chapter>
        <Chapter id="clean" title="Only approved copies go">
          <p>
            You confirm an exact list, and each file is checked once more before it goes. What stays
            is one of each: {FILE_COUNT - COPY_COUNT} files instead of {FILE_COUNT}.
          </p>
        </Chapter>
      </div>
    </div>
  )
}
