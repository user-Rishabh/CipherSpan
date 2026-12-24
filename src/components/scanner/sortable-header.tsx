import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

import type { FileSort } from '@/lib/file-list'
import { cn } from '@/lib/utils'

interface SortableHeaderProps {
  label: string
  numeric?: boolean
  /** Null when the table is sorted by another column. */
  direction: FileSort['direction'] | null
  onSort: () => void
}

const ICONS = { ascending: ArrowUp, descending: ArrowDown }

export function SortableHeader({ label, numeric = false, direction, onSort }: SortableHeaderProps) {
  const Icon = direction ? ICONS[direction] : ArrowUpDown
  return (
    <th
      scope="col"
      aria-sort={direction ?? 'none'}
      className={cn('px-2 py-1.5 first:pl-3', numeric && 'text-right')}
    >
      <button
        type="button"
        onClick={onSort}
        className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2 font-medium outline-none hover:bg-foreground/5 focus-visible:ring-[3px] focus-visible:ring-ring/40"
      >
        {label}
        <Icon
          className={cn('size-3.5', direction ? 'text-primary-strong' : 'text-muted-foreground/60')}
          aria-hidden
        />
      </button>
    </th>
  )
}
