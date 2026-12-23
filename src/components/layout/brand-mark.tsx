/** Two overlapping sheets. The blue overlap is the content they share. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="4" className="fill-foreground" />
      <rect
        x="11"
        y="11"
        width="18"
        height="18"
        rx="4"
        strokeWidth="2"
        className="fill-card stroke-foreground"
      />
      <path d="M12 12h9v5a4 4 0 0 1-4 4h-5z" className="fill-primary" />
    </svg>
  )
}

export function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark className="size-7" />
      <span className="text-[1.0625rem] font-semibold tracking-tight">CipherSpan</span>
    </span>
  )
}
