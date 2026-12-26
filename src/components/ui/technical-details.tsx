import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface TechnicalDetailsProps {
  label?: string
  className?: string
  children: ReactNode
}

/** Closed by default. Holds what only advanced users need. */
export function TechnicalDetails({
  label = 'Technical details',
  className,
  children,
}: TechnicalDetailsProps) {
  return (
    <details className={cn('group/technical text-sm', className)}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 transition-transform group-open/technical:rotate-90"
          aria-hidden
        />
        {label}
      </summary>
      <div className="mt-3 rounded-md border bg-background/60 p-4">{children}</div>
    </details>
  )
}

/** Names and values, for the inside of technical details. */
export function DetailList({ items }: { items: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-[auto_1fr]">
      {items.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-all max-sm:mb-1.5">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
