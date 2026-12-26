import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { useFocusOnShow } from '@/hooks/use-focus-on-show'
import { cn } from '@/lib/utils'

const TONES = {
  found: 'bg-accent text-accent-foreground',
  good: 'bg-accent text-success',
  neutral: 'bg-secondary text-muted-foreground',
  problem: 'bg-secondary text-destructive',
} as const

export interface Answer {
  icon: LucideIcon
  tone: keyof typeof TONES
  title: string
  text: string
  /** The most helpful next step, if there is one for this answer. */
  action?: ReactNode
}

interface ResultScreenProps {
  answer: Answer
  /** Further buttons, next to the answer's own. */
  buttons: ReactNode
  /** Problems and remarks, shown between the answer and the buttons. */
  children?: ReactNode
}

/** Takes the place of the loading screen and says what was found. */
export function ResultScreen({ answer, buttons, children }: ResultScreenProps) {
  const headingRef = useFocusOnShow<HTMLHeadingElement>()
  const { icon: Icon, tone, title, text, action } = answer

  return (
    <section className="flex min-h-[52svh] flex-col items-center justify-center text-center">
      <title>{`${title} | CipherSpan`}</title>
      <span className={cn('flex size-20 items-center justify-center rounded-full', TONES[tone])}>
        <Icon className="size-9" strokeWidth={1.5} aria-hidden />
      </span>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="mt-6 text-3xl leading-tight font-semibold tracking-[-0.025em] text-balance outline-none sm:text-4xl"
      >
        {title}
      </h1>
      <p className="mt-3 max-w-xl leading-relaxed break-words text-pretty text-muted-foreground">
        {text}
      </p>
      {children}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {action}
        {buttons}
      </div>
    </section>
  )
}
