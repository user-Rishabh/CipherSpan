import { Progress as ProgressPrimitive } from 'radix-ui'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

/** `value` runs from 0 to 100. */
export function Progress({
  className,
  value,
  ...props
}: ComponentProps<typeof ProgressPrimitive.Root> & { value: number }) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn(
        'h-2 overflow-hidden rounded-full border border-border/60 bg-secondary',
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className="h-full origin-left rounded-full bg-primary transition-[width] duration-300 ease-out"
        style={{ width: `${value}%` }}
      />
    </ProgressPrimitive.Root>
  )
}
