import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description: string
  /** Browser tab title, when it should differ from the heading. */
  documentTitle?: string
  action?: ReactNode
}

export function PageHeader({ title, description, documentTitle, action }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <title>{`${documentTitle ?? title} | CipherSpan`}</title>
      <div>
        <h1 className="text-[1.625rem] leading-tight font-semibold tracking-[-0.02em] sm:text-[1.875rem]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-[0.9375rem] leading-relaxed text-pretty text-muted-foreground">
          {description}
        </p>
      </div>
      {action}
    </header>
  )
}
