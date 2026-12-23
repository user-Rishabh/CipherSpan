import { Search } from 'lucide-react'

import { cn } from '@/lib/utils'

interface SearchInputProps {
  value: string
  /** Used as the placeholder and the accessible name. */
  label: string
  className?: string
  onChange: (value: string) => void
}

export function SearchInput({ value, label, className, onChange }: SearchInputProps) {
  return (
    <div className={cn('relative', className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        placeholder={label}
        className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
      />
    </div>
  )
}
