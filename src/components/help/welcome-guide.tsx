import { useState } from 'react'

import { SLIDES } from '@/components/help/help-content'
import { Illustration } from '@/components/help/illustrations'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const LAST = SLIDES.length - 1

function Slides({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const slide = SLIDES[index]
  if (!slide) return null

  return (
    <>
      <div className="border-b bg-background/50 px-8 py-5">
        <div className="mx-auto max-w-80">
          <Illustration step={slide.step} />
        </div>
      </div>
      <div className="min-h-52 p-6 sm:p-8" aria-live="polite">
        <DialogTitle className="text-xl font-semibold tracking-[-0.015em]">
          {slide.title}
        </DialogTitle>
        <DialogDescription asChild>
          <div className="mt-3 space-y-2.5 leading-relaxed text-pretty text-muted-foreground">
            {slide.points.map((point) => (
              <p key={point}>{point}</p>
            ))}
          </div>
        </DialogDescription>
      </div>
      <div className="flex items-center gap-3 rounded-b-lg border-t bg-muted/60 px-6 py-4 sm:px-8">
        <p className="flex flex-1 items-center gap-1.5">
          <span className="sr-only">
            Page {index + 1} of {SLIDES.length}
          </span>
          {SLIDES.map(({ step }, position) => (
            <span
              key={step}
              className={cn(
                'h-1.5 rounded-full',
                position === index ? 'w-5 bg-primary' : 'w-1.5 bg-input',
              )}
              aria-hidden
            />
          ))}
        </p>
        {index === 0 ? (
          <Button variant="ghost" onClick={onClose}>
            Skip
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => setIndex(index - 1)}>
            Back
          </Button>
        )}
        <Button onClick={() => (index === LAST ? onClose() : setIndex(index + 1))}>
          {index === LAST ? 'Get Started' : 'Next'}
        </Button>
      </div>
    </>
  )
}

/** The introduction for first-time users. Escape and a click outside skip it as well. */
export function WelcomeGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <Slides onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}
