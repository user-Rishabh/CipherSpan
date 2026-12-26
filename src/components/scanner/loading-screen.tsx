import { Check, LoaderCircle, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { useFocusOnShow } from '@/hooks/use-focus-on-show'
import { cn } from '@/lib/utils'

/** Long enough to read what is going on, even if everything is checked in an instant. */
export const MINIMUM_LOADING_MS = 2000

function StepList({ steps, currentIndex }: { steps: readonly string[]; currentIndex: number }) {
  return (
    <ol className="space-y-3.5 text-left">
      {steps.map((label, index) => (
        <li
          key={label}
          aria-current={index === currentIndex ? 'step' : undefined}
          className={cn(
            'flex items-center gap-3',
            index === currentIndex ? 'font-medium' : 'text-muted-foreground',
          )}
        >
          <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden>
            {index < currentIndex ? (
              <Check className="size-4 text-success" />
            ) : index === currentIndex ? (
              <LoaderCircle className="size-4 animate-spin text-primary" />
            ) : (
              <span className="size-2 rounded-full bg-input" />
            )}
          </span>
          {label}
          {index < currentIndex && <span className="sr-only">, done</span>}
        </li>
      ))}
    </ol>
  )
}

const RING_RADIUS = 58
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/** Without a value, the ring turns: the total is not known yet. */
function Ring({ percent, icon: Icon }: { percent: number | null; icon: LucideIcon }) {
  const filled = percent === null ? 0.25 : percent / 100
  return (
    <div
      role="progressbar"
      aria-label="Check in progress"
      aria-valuenow={percent ?? undefined}
      className="relative size-36"
    >
      <svg
        viewBox="0 0 128 128"
        className={cn('size-full -rotate-90', percent === null && 'animate-spin')}
        aria-hidden
      >
        <circle cx="64" cy="64" r={RING_RADIUS} className="fill-none stroke-secondary stroke-6" />
        <circle
          cx="64"
          cy="64"
          r={RING_RADIUS}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - filled)}
          className={cn('fill-none stroke-primary stroke-6', percent === 0 && 'opacity-0')}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">
        {percent === null ? (
          <Icon className="size-9 text-primary" strokeWidth={1.5} aria-hidden />
        ) : (
          <span className="text-3xl font-semibold tracking-tight tabular-nums">{percent}%</span>
        )}
      </span>
    </div>
  )
}

interface LoadingScreenProps {
  icon: LucideIcon
  title: string
  /** How far the work is, in numbers. */
  detail: string
  /** Null as long as the total is unknown. */
  percent: number | null
  steps: readonly string[]
  currentIndex: number
  note: string
  /** Null when there is nothing left to stop. */
  onStop: (() => void) | null
  children?: ReactNode
}

/** Fills the page while files are checked. The answer then takes its place. */
export function LoadingScreen({
  icon,
  title,
  detail,
  percent,
  steps,
  currentIndex,
  note,
  onStop,
  children,
}: LoadingScreenProps) {
  const headingRef = useFocusOnShow<HTMLHeadingElement>()

  return (
    <section className="flex min-h-[70svh] flex-col items-center justify-center text-center">
      <title>Checking your files | CipherSpan</title>
      <Ring percent={percent} icon={icon} />
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-8 max-w-xl text-[1.625rem] leading-tight font-semibold tracking-[-0.02em] break-words outline-none sm:text-[1.875rem]"
      >
        {title}
      </h1>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground tabular-nums">{detail}</p>
      <p role="status" className="sr-only">
        {steps[currentIndex]}
      </p>
      <div className="mt-8">
        <StepList steps={steps} currentIndex={currentIndex} />
      </div>
      {/* Keeps its height, so that nothing jumps when the button goes. */}
      <div className="mt-8 h-10">
        {onStop && (
          <Button variant="outline" onClick={onStop}>
            Stop
          </Button>
        )}
      </div>
      <p className="mt-6 max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
        {note}
      </p>
      {children}
    </section>
  )
}
