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
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Icon className="size-7 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
