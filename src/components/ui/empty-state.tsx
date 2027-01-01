import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="rounded-2xl border border-border bg-surface-warm p-1.5 shadow-sheet">
        <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        </span>
      </div>
      <h3 className="mt-5 text-[1.0625rem] font-semibold tracking-[-0.015em]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  )
}
