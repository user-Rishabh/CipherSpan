import { useState } from 'react'
import { Link } from 'react-router'

import { SceneFrame } from '@/components/three/scene-frame'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/lib/routes'

export function LandingHero() {
  const [isGathered, setIsGathered] = useState(false)

  return (
    <section className="mx-auto grid max-w-[76rem] items-center gap-x-8 px-4 pt-12 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:pt-8 lg:pb-20">
      <div>
        <h1 className="text-[2.5rem] leading-[1.06] font-semibold tracking-[-0.035em] sm:text-[3.5rem]">
          Find every duplicate file. Keep the right one.
        </h1>
        <p className="mt-6 max-w-lg text-lg leading-relaxed text-pretty text-muted-foreground">
          CipherSpan compares files by their content, on your computer and in Google Drive. It
          suggests which copy to keep, says why, and removes only what you approve.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Button asChild size="lg" variant="ink">
            <Link to={ROUTES.signIn}>Get Started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to={ROUTES.signIn}>Sign In</Link>
          </Button>
        </div>
      </div>

      <div>
        <SceneFrame isInteractive hasStorage isGathered={isGathered} className="h-[24rem] sm:h-[38rem]" />
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
          <Button
            variant="outline"
            aria-pressed={isGathered}
            onClick={() => setIsGathered(!isGathered)}
          >
            {isGathered ? 'Spread Files Out' : 'Gather Duplicates'}
          </Button>
          <p className="max-w-64 text-sm text-muted-foreground" aria-live="polite">
            {isGathered
              ? 'Three copies are out of the way. One of each file stays in front.'
              : 'Green lines join files with the same content. Three of these eight are extra copies.'}
          </p>
        </div>
      </div>
    </section>
  )
}
