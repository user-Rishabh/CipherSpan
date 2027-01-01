import { cn } from '@/lib/utils'

interface BrandProps {
  className?: string
  /** For use on the dark sidebar. */
  onDark?: boolean
}

/** Two overlapping sheets. The coloured overlap is the content they share. */
export function BrandMark({ className, onDark = false }: BrandProps) {
  const ink = onDark ? 'fill-white' : 'fill-foreground'
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="4.5" className={ink} />
      <rect
        x="11"
        y="11"
        width="18"
        height="18"
        rx="4.5"
        strokeWidth="2"
        className={onDark ? 'fill-sidebar stroke-white' : 'fill-card stroke-foreground'}
      />
      <path
        d="M12 12h9v4.5a4.5 4.5 0 0 1-4.5 4.5H12z"
        className={onDark ? 'fill-sidebar-primary' : 'fill-primary'}
      />
    </svg>
  )
}

export function Brand({ className, onDark }: BrandProps) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BrandMark className="size-7" onDark={onDark} />
      <span className="text-[1.125rem] font-semibold tracking-[-0.02em]">CipherSpan</span>
    </span>
  )
}
