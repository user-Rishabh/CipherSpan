import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

interface SelectProps<T extends string> {
  value: T
  options: readonly { value: T; label: string }[]
  /** Accessible name. */
  label: string
  className?: string
  onChange: (value: T) => void
}

/** Native select, styled to match the other controls. */
export function Select<T extends string>({
  value,
  options,
  label,
  className,
  onChange,
}: SelectProps<T>) {
  return (
    <div className={cn('relative', className)}>
      <select
        value={value}
        aria-label={label}
        onChange={(event) => {
          const selected = options.find((option) => option.value === event.target.value)
          if (selected) onChange(selected.value)
        }}
        className="h-9 w-full appearance-none rounded-md border border-input bg-card pr-9 pl-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  )
}
