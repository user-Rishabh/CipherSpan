import { Check } from 'lucide-react'

import { JOURNEY, type JourneyStepId } from '@/lib/journey'
import { cn } from '@/lib/utils'

/** The four steps, with the one the user is at. */
export function JourneySteps({
  current,
  isFinished,
}: {
  current: JourneyStepId
  isFinished: boolean
}) {
  const currentIndex = JOURNEY.findIndex(({ id }) => id === current)
  return (
    <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="The four steps">
      {JOURNEY.map(({ id, title, description }, index) => {
        const isDone = isFinished || index < currentIndex
        const isCurrent = !isFinished && index === currentIndex
        return (
          <li key={id} aria-current={isCurrent ? 'step' : undefined} className="flex gap-3">
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-semibold transition-all',
                isDone && 'bg-accent text-accent-foreground',
                isCurrent && 'bg-primary-strong text-primary-foreground ring-4 ring-primary/15',
                !isDone && !isCurrent && 'border border-input bg-card text-subtle',
              )}
            >
              {isDone ? <Check className="size-3.5" aria-hidden /> : index + 1}
              {isDone && <span className="sr-only">Done:</span>}
            </span>
            <span className="min-w-0 text-sm">
              <span
                className={cn(
                  'block font-medium',
                  isCurrent ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {title}
              </span>
              <span className="mt-0.5 block text-[0.8125rem] leading-snug text-subtle">
                {description}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
